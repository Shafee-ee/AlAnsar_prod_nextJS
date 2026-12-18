import { createHash, randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { NOTIFICATION_CHANNELS, NOTIFICATION_DELIVERIES, NOTIFICATION_EVENTS } from "./notificationEvents.js";
import { notificationMessage } from "./notificationMessage.js";
import { currentPushDevice, pushDeviceCandidates } from "./nativePushDevices.js";
import { notificationAudience, notificationRecipient, notificationRecipientCandidates, notificationSourceIsCurrent } from "./notificationRecipients.js";

const LEASE_MS = 90_000;
const ATTEMPT_TIMEOUT_MS = 5_000;
const MAX_DELIVERY_ATTEMPTS = 4;
const MAX_PREPARATION_ATTEMPTS = 4;
const MAX_EVENTS_PER_RUN = 5;
const MAX_DELIVERIES_PER_CLAIM = 10;
const delayUntil = (clock, attempts) => clock() + Math.min(60_000 * 2 ** (attempts - 1), 15 * 60_000);

export function resolveNotificationChannels(requestedChannels, allowedChannels, suppressedChannels = []) {
  const requested = [...new Set(requestedChannels)];
  return {
    channels: requested.filter((channel) => allowedChannels.includes(channel)),
    unsupportedChannels: requested.filter((channel) => !NOTIFICATION_CHANNELS.includes(channel)),
    disallowedChannels: requested.filter((channel) => !allowedChannels.includes(channel)
      && !suppressedChannels.includes(channel)),
  };
}

function sanitizedFailure(error) {
  const clean = (value) => String(value || "unknown")
    .replace(/(private[_ -]?key|access[_ -]?token|authorization|bearer|secret|credential|token)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
    .replace(/\s+/g, " ")
    .slice(0, 240);
  return { name: clean(error?.name), code: clean(error?.code), message: clean(error?.message) };
}

function deliveryKey(eventId, uid, channel) {
  return createHash("sha256").update(JSON.stringify([eventId, uid, channel])).digest("hex");
}

const ownsClaim = (event, token, now) =>
  event?.status === "processing" && event.leaseToken === token && event.nextAttemptAt > now;
const expired = (event, now) => event.expiresAt != null && event.expiresAt <= now;
const statusOnly = (status, reason) => ({
  status, reason, leaseToken: FieldValue.delete(), nextAttemptAt: FieldValue.delete(),
});

async function claimEvent(db, ref, { clock, eventTypes, from }) {
  const token = randomUUID();
  return db.runTransaction(async (tx) => {
    const event = (await tx.get(ref)).data();
    const now = clock();
    if (!event || !eventTypes.includes(event.type) || event.scheduledAt > now
      || !(event.status === "pending" || (event.status === "processing" && event.nextAttemptAt <= now))) return null;
    if (event.scheduledAt < from) {
      tx.update(ref, statusOnly("cancelled", "outside-cutover"));
      return null;
    }
    if (expired(event, now) || (!event.materialized && (event.preparationAttempts || 0) >= MAX_PREPARATION_ATTEMPTS)) {
      tx.update(ref, expired(event, now) ? statusOnly("expired", "expired") : statusOnly("failed", "preparation-exhausted"));
      return null;
    }
    const preparationAttempts = (event.preparationAttempts || 0) + (event.materialized ? 0 : 1);
    const nextAttemptAt = now + LEASE_MS;
    tx.update(ref, { status: "processing", leaseToken: token, nextAttemptAt, preparationAttempts });
    return { event, token, preparationAttempts };
  });
}

async function materialize(db, ref, claim, recipients, channels, devices, clock) {
  return db.runTransaction(async (tx) => {
    const event = (await tx.get(ref)).data();
    if (!ownsClaim(event, claim.token, clock()) || expired(event, clock())) return false;
    const deletions = recipients.length ? await tx.getAll(...recipients.map((uid) => db.collection("account_deletions").doc(uid))) : [];
    const deliveries = ref.collection(NOTIFICATION_DELIVERIES);
    for (const deletion of deletions) {
      if (deletion.exists) continue;
      for (const channel of channels) {
        const recipientUid = deletion.id;
        tx.create(deliveries.doc(deliveryKey(ref.id, recipientUid, channel)), {
          recipientUid, channel, status: "pending", attempts: 0, dueAt: event.scheduledAt,
        });
      }
    }
    for (const device of devices) {
      tx.create(deliveries.doc(deliveryKey(ref.id, device.installationId, "fcm")), {
        ...device, channel: "fcm", status: "pending", attempts: 0, dueAt: event.scheduledAt,
      });
    }
    tx.update(ref, { materialized: true });
    return true;
  });
}

async function claimDelivery(db, eventRef, ref, claim, clock) {
  return db.runTransaction(async (tx) => {
    const [eventSnap, deliverySnap] = await tx.getAll(eventRef, ref);
    const event = eventSnap.data();
    const delivery = deliverySnap.data();
    const now = clock();
    if (!ownsClaim(event, claim.token, now) || event.nextAttemptAt - now < ATTEMPT_TIMEOUT_MS
      || expired(event, now) || !delivery || !(delivery.dueAt <= now)) return null;
    if (delivery.attempts >= MAX_DELIVERY_ATTEMPTS) {
      tx.update(ref, { status: "failed", reason: "attempts-exhausted", dueAt: FieldValue.delete(), finishedAt: now });
      return null;
    }
    const attempts = delivery.attempts + 1;
    tx.update(ref, { status: "processing", attempts, dueAt: event.nextAttemptAt });
    return { ...delivery, attempts };
  });
}

// Adapters acknowledge success explicitly. A timeout leaves the upstream outcome unknown.
async function runAdapter(adapter, request) {
  const { signal } = request;
  let onAbort;
  const timeout = new Promise((resolve) => {
    onAbort = () => resolve("retry");
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try { return await Promise.race([adapter(request), timeout]); }
  finally { signal.removeEventListener("abort", onAbort); }
}

async function recordDelivery(db, eventRef, ref, claim, delivery, result, clock) {
  return db.runTransaction(async (tx) => {
    const [eventSnap, deliverySnap] = await tx.getAll(eventRef, ref);
    const event = eventSnap.data();
    // Record a known result after cancellation if no other lease has taken over.
    const sameAttempt = deliverySnap.get("status") === "processing" && deliverySnap.get("attempts") === delivery.attempts;
    if (!sameAttempt || (event?.leaseToken !== claim.token && event?.status !== "cancelled")) return;
    if (result === "retry" && delivery.attempts < MAX_DELIVERY_ATTEMPTS && event.status === "processing") {
      tx.update(ref, { status: "retry", dueAt: delayUntil(clock, delivery.attempts) });
    } else {
      const status = result === "delivered" ? "delivered" : result === "skipped" ? "skipped" : "failed";
      tx.update(ref, { status, dueAt: FieldValue.delete(), finishedAt: clock(),
        ...(status === "failed" && { reason: result === "permanent" ? "permanent" : "attempts-exhausted" }) });
    }
  });
}

async function deliver(db, auth, eventRef, ref, claim, audience, message, adapters, clock) {
  const delivery = await claimDelivery(db, eventRef, ref, claim, clock);
  if (!delivery) return;
  const { event, token } = claim;
  let result = "retry";
  try {
    const adapter = adapters[delivery.channel];
    if (typeof adapter === "function" && delivery.installationId) {
      const device = await currentPushDevice(db, auth, delivery, event, audience, clock);
      const current = (await eventRef.get()).data();
      if (!device || !ownsClaim(current, token, clock()) || expired(current, clock())) result = "skipped";
      else {
          result = await runAdapter(adapter, {
            device: { ...device, installationId: delivery.installationId, message }, idempotencyKey: ref.id,
          publicCalendar: audience.kind === "public-calendar", signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
        });
      }
    } else if (typeof adapter === "function") {
      const recipient = await notificationRecipient(db, auth, event, audience, delivery.recipientUid);
      const current = (await eventRef.get()).data();
      if (!recipient || !current || !(await notificationSourceIsCurrent(db, current))
        || !ownsClaim(current, token, clock()) || expired(current, clock())) result = "skipped";
      else {
        const signal = AbortSignal.timeout(ATTEMPT_TIMEOUT_MS);
        // Only the in-app adapter needs private authorization context. External channels receive a safe projection.
        const request = { idempotencyKey: ref.id, recipientUid: delivery.recipientUid, message, signal };
        const outcome = await runAdapter(adapter, delivery.channel === "in-app"
          ? { ...request, authorization: { eventRef, eventLease: token, audience, authTime: recipient.authTime, clock } } : request);
        if (["delivered", "skipped", "permanent"].includes(outcome)) result = outcome;
      }
    }
  } catch {
    // Provider messages may contain credentials, full payloads or recipient details.
  }
  await recordDelivery(db, eventRef, ref, claim, delivery, result, clock);
}

async function finishEvent(db, ref, claim, clock, update) {
  return db.runTransaction(async (tx) => {
    const event = (await tx.get(ref)).data();
    if (!ownsClaim(event, claim.token, clock())) return;
    if (update || expired(event, clock())) {
      tx.update(ref, update ?? statusOnly("expired", "expired"));
      return;
    }
    const deliveries = ref.collection(NOTIFICATION_DELIVERIES);
    const remaining = await tx.get(deliveries.orderBy("dueAt").limit(1));
    if (!remaining.empty) {
      tx.update(ref, { leaseToken: FieldValue.delete(), nextAttemptAt: remaining.docs[0].get("dueAt") });
    } else {
      const failures = await tx.get(deliveries.where("status", "==", "failed").limit(1));
      tx.update(ref, statusOnly(failures.empty ? "completed" : "completed-with-failures", failures.empty ? "finished" : "delivery-failed"));
    }
  });
}

async function processEvent(db, auth, ref, options) {
  const { clock, adapters, allowedChannels, suppressedChannels, fcmInstallations, defaultChannels } = options;
  const claim = await claimEvent(db, ref, options);
  if (!claim) return false;
  const { event } = claim;
  try {
    const audience = notificationAudience(event);
    const message = notificationMessage(event);
    const requestedChannels = Array.isArray(event.channels) ? event.channels
      : event.channels === undefined ? defaultChannels : [];
    const { channels, unsupportedChannels, disallowedChannels } = resolveNotificationChannels(
      requestedChannels, allowedChannels, suppressedChannels,
    );
    if (event.schemaVersion !== 1 || !Number.isSafeInteger(event.recordedAt) || !Number.isSafeInteger(event.scheduledAt)
      || (event.expiresAt != null && !Number.isSafeInteger(event.expiresAt)) || !audience || !message || !channels.length
      || unsupportedChannels.length || disallowedChannels.length) {
      await finishEvent(db, ref, claim, clock, statusOnly("failed", "unsupported-event"));
      return true;
    }
    if (!(await notificationSourceIsCurrent(db, event))) {
      await finishEvent(db, ref, claim, clock, statusOnly("cancelled", "source-ineligible"));
      return true;
    }
    if (!event.materialized) {
      const perInstallation = fcmInstallations && channels.includes("fcm");
      const accountChannels = perInstallation ? channels.filter((channel) => channel !== "fcm") : channels;
      const recipients = perInstallation && !accountChannels.length && audience.kind === "public-calendar"
        ? [] : await notificationRecipientCandidates(db, auth, event, audience);
      if (!recipients) {
        await finishEvent(db, ref, claim, clock, statusOnly("failed", "audience-limit"));
        return true;
      }
      const devices = perInstallation ? await pushDeviceCandidates(db, audience, recipients, clock) : [];
      if (!devices) {
        await finishEvent(db, ref, claim, clock, statusOnly("failed", "installation-limit"));
        return true;
      }
      if (!(await materialize(db, ref, claim, accountChannels.length ? recipients : [], accountChannels, devices, clock))) return true;
    }
    const due = await ref.collection(NOTIFICATION_DELIVERIES).where("dueAt", "<=", clock()).orderBy("dueAt").limit(MAX_DELIVERIES_PER_CLAIM).get();
    for (const doc of due.docs) await deliver(db, auth, ref, doc.ref, claim, audience, message, adapters, clock);
    await finishEvent(db, ref, claim, clock);
    return true;
  } catch (error) {
    if (!event.materialized) {
      // If materialization succeeded but a later operation failed, this retry simply resumes its ledger.
      await finishEvent(db, ref, claim, clock, {
        leaseToken: FieldValue.delete(), nextAttemptAt: delayUntil(clock, claim.preparationAttempts),
      });
    }
    throw error;
  }
}

export async function processNotificationEvents(db, auth, {
  clock = Date.now, eventTypes, from = 0, adapters = {}, allowedChannels = NOTIFICATION_CHANNELS,
  fcmInstallations = false, defaultChannels = ["in-app"], suppressedChannels = [],
}) {
  const queue = db.collection(NOTIFICATION_EVENTS).where("type", "in", eventTypes);
  const now = clock();
  const [pending, processing] = await Promise.all([
    queue.where("status", "==", "pending").where("scheduledAt", ">=", from).where("scheduledAt", "<=", now).orderBy("scheduledAt").limit(MAX_EVENTS_PER_RUN).get(),
    queue.where("status", "==", "processing").where("nextAttemptAt", "<=", now).orderBy("nextAttemptAt").limit(MAX_EVENTS_PER_RUN).get(),
  ]);
  const dueAt = (doc) => doc.get(doc.get("status") === "pending" ? "scheduledAt" : "nextAttemptAt");
  const docs = [...processing.docs, ...pending.docs].sort((a, b) => dueAt(a) - dueAt(b)).slice(0, MAX_EVENTS_PER_RUN);
  const results = await Promise.allSettled(docs.map(({ ref }) => processEvent(db, auth, ref, {
    clock, eventTypes, from, adapters, allowedChannels, suppressedChannels, fcmInstallations, defaultChannels,
  })));
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error("Notification event processing failure", {
        eventId: docs[index].ref.id,
        error: sanitizedFailure(result.reason),
      });
    }
  });
  return {
    processed: results.filter((result) => result.status === "fulfilled" && result.value).length,
    failures: results.filter((result) => result.status === "rejected").map(() => ({ code: "event-processing-retry" })),
  };
}
