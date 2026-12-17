import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, before, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { notificationEvent, STAFF_HIJRI_EVENTS } from "../src/lib/notificationEvents.js";
import { reminderFixture } from "./fixtures/notification-processor.mjs";
import { canReadInboxNotice, inAppNotificationAdapter, notificationInboxQuery } from "../src/lib/notificationInbox.js";
import { notificationDestination, notificationMessage } from "../src/lib/notificationMessage.js";
import { notificationAudience, notificationRecipientCandidates, notificationRecipient } from "../src/lib/notificationRecipients.js";
import { processNotificationEvents } from "../src/lib/notificationProcessor.js";
import { updatePushDevice, PUSH_DEVICES } from "../src/lib/nativePushDevices.js";
import { fcmNotificationAdapter } from "../src/lib/fcmNotificationAdapter.js";
import { nativePushDestination } from "../src/app/app/features/notifications/nativePushClient.js";
import { qnaNotification } from "../src/lib/qnaNotificationEvents.js";

const projectId = "demo-stage41";
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
for (const host of [authHost, firestoreHost]) {
  if (host && !/^127\.0\.0\.1:\d+$/.test(host)) throw new Error("Use loopback Firebase emulators.");
}
const emulator = Boolean(authHost && firestoreHost);
const options = { skip: !emulator };
const clock = { now: Date.now() };
const secret = "fixture-notification-processor-secret";
const password = "Fixture-notification-password1";
const tokens = {};
let app, auth, db;

const recipients = {
  owner: "user", other: "user", contributor: "ustaad", moderator: "admin", supervisor: "superadmin",
  inactive: "admin", pending: "admin", revoked: "admin", disabled: "admin", legacy: "user", deleting: "user",
};

async function signIn(uid) {
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: `${uid}@example.invalid`, password, returnSecureToken: true }),
  });
  assert.equal(response.status, 200);
  tokens[uid] = (await response.json()).idToken;
}

before(async () => {
  if (!emulator) return;
  assert.equal(process.env.GCLOUD_PROJECT, projectId);
  app = initializeApp({ projectId });
  auth = getAuth(app);
  db = getFirestore(app);
  for (const [uid, role] of Object.entries(recipients)) {
    await auth.createUser({ uid, email: `${uid}@example.invalid`, password });
    if (uid === "legacy") await auth.setCustomUserClaims(uid, { admin: true, superadmin: true });
    await signIn(uid);
    await profile(uid).set({ role, status: uid === "inactive" ? "inactive" : "active",
      ...(uid === "pending" && { pendingSessionRevocation: "fixture" }) });
  }
  await auth.updateUser("disabled", { disabled: true });
  // A revoked token must predate the whole-second Firebase revocation cutoff.
  await new Promise((resolve) => setTimeout(resolve, 1_100));
  await auth.revokeRefreshTokens("revoked");
  await db.collection("account_deletions").doc("deleting").set({ state: "cleanup" });
});

after(async () => {
  if (app) {
    await db.terminate();
    await deleteApp(app);
  }
});

const profile = (uid) => db.collection("users").doc(uid);
const eventDoc = (id) => db.collection("notification_events").doc(id);
const deliveryDocs = async (ref) => (await ref.collection("notification_deliveries").get()).docs.map((d) => d.data());
const accountEvent = (uid, at = clock.now, extra = {}) => notificationEvent({
  type: "account.update", subject: { kind: "account", id: uid }, audience: { kind: "user", uid },
  recordedAt: at, payload: {}, ...extra,
});

test("native taps accept only fixed internal destinations", () => {
  const deliveryId = "a".repeat(64);
  assert.equal(nativePushDestination({ deliveryId, kind: "inbox", url: "https://invalid.example" }), "/app/notifications");
  assert.equal(nativePushDestination({ deliveryId, kind: "calendar" }), "/app/calendar");
  assert.equal(nativePushDestination({ deliveryId, kind: "/app/staff" }), null);
  assert.equal(nativePushDestination({ deliveryId: "untrusted", kind: "inbox" }), null);
});

test("native FCM ledger validates installations, retries per device and removes invalid tokens", options, async () => {
  const ownerToken = await auth.verifyIdToken(tokens.owner);
  const otherToken = await auth.verifyIdToken(tokens.other);
  const identity = { uid: "owner", roles: ["user"], authTime: ownerToken.auth_time };
  const other = { uid: "other", roles: ["user"], authTime: otherToken.auth_time };
  const register = (secret, token, serial, user = identity) => updatePushDevice(db, secret.repeat(64), {
    action: "register", token, serial, language: "kn", publicOptIn: true,
  }, user, clock.now);
  const a = "fixture-fcm-device-a-token";
  const b = "fixture-fcm-device-b-token";
  const c = "fixture-fcm-device-c-token";
  assert.equal(await register("a", a, 1), true);
  assert.equal(await register("b", b, 1), true);
  assert.equal(await register("c", c, 1, null), true);
  assert.equal(await register("d", a, 1, other), false);
  assert.equal(await register("a", a, 1, other), false);

  const ref = eventDoc("native-fcm-account");
  await ref.create(accountEvent("owner", clock.now, { channels: ["fcm"] }));
  const sent = [];
  const messaging = { async send(message) {
    sent.push(message);
    if (message.token === b) throw Object.assign(new Error("fixture"), { code: "messaging/server-unavailable" });
  } };
  const runNative = () => processNotificationEvents(db, auth, {
    eventTypes: ["account.update"], clock: () => clock.now, fcmInstallations: true,
    adapters: { fcm: fcmNotificationAdapter(db, messaging) },
  });
  await runNative();
  assert.deepEqual(sent.map(({ token }) => token).sort(), [a, b]);
  assert.equal(sent[0].notification.title, "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆ");
  assert.deepEqual(Object.keys(sent[0].data).sort(), ["deliveryId", "kind"]);
  assert.equal(await register("b", b, 2, other), true);
  clock.now += 60_001;
  await runNative();
  assert.equal(sent.length, 2);
  assert.deepEqual((await deliveryDocs(ref)).map(({ status }) => status).sort(), ["delivered", "skipped"]);

  const rotated = "fixture-fcm-device-a-rotated";
  assert.equal(await register("a", rotated, 2), true);
  const invalid = eventDoc("native-fcm-invalid");
  await invalid.create(accountEvent("owner", clock.now, { channels: ["fcm"] }));
  messaging.send = async (message) => {
    assert.equal(message.token, rotated);
    throw Object.assign(new Error("fixture"), { code: "messaging/registration-token-not-registered" });
  };
  await runNative();
  assert.equal((await deliveryDocs(invalid))[0].status, "failed");
  assert.equal((await db.collection(PUSH_DEVICES).where("token", "==", rotated).get()).empty, true);
  assert.equal(await updatePushDevice(db, "b".repeat(64), { action: "remove", serial: 3 }, null, clock.now), true);
  assert.equal(await register("b", b, 2, other), false);
});
const run = (types, adapters, extra = {}) => processNotificationEvents(db, auth, {
  clock: () => clock.now, eventTypes: types, adapters, ...extra,
});
const currentState = async (ref) => (await ref.get()).get("status");
const authTime = (uid) => JSON.parse(Buffer.from(tokens[uid].split(".")[1], "base64url")).auth_time;

test("mixed in-app and FCM events keep in-app delivery when FCM is disabled", options, async () => {
  const ref = eventDoc("mixed-channel-fcm-disabled");
  await ref.create(accountEvent("owner", clock.now, { channels: ["in-app", "fcm"] }));
  const delivered = [];
  await run(["account.update"], {
    "in-app": async (request) => { delivered.push(request.recipientUid); return inAppNotificationAdapter(db)(request); },
  }, { allowedChannels: ["in-app"], suppressedChannels: ["fcm"] });
  assert.deepEqual(delivered, ["owner"]);
  assert.equal(await currentState(ref), "completed");
  assert.deepEqual((await deliveryDocs(ref)).map(({ channel, status }) => ({ channel, status })), [{ channel: "in-app", status: "delivered" }]);
});

test("mixed in-app and FCM events deliver both channels only when FCM is enabled", options, async () => {
  const token = "fixture-mixed-channel-device-token";
  const identity = { uid: "owner", roles: ["user"], authTime: authTime("owner") };
  assert.equal(await updatePushDevice(db, "f".repeat(64), {
    action: "register", token, serial: 1, language: "en", publicOptIn: false,
  }, identity, clock.now), true);
  const ref = eventDoc("mixed-channel-fcm-enabled");
  await ref.create(accountEvent("owner", clock.now, { channels: ["in-app", "fcm"] }));
  const sent = [];
  await run(["account.update"], {
    "in-app": inAppNotificationAdapter(db),
    fcm: fcmNotificationAdapter(db, { async send(message) { sent.push(message); return "message-id"; } }),
  }, { allowedChannels: ["in-app", "fcm"], suppressedChannels: [], fcmInstallations: true });
  assert.deepEqual(sent.map(({ token: sentToken }) => sentToken), [token]);
  assert.equal(await currentState(ref), "completed");
  assert.deepEqual((await deliveryDocs(ref)).map(({ channel, status }) => ({ channel, status })).sort((a, b) => a.channel.localeCompare(b.channel)), [
    { channel: "fcm", status: "delivered" }, { channel: "in-app", status: "delivered" },
  ]);
});

test("destinations use an allowlist and sensitive messages ignore stored content and URLs", () => {
  for (const id of ["/app/profile", "//evil.invalid", "%2f", "..", "abc\\other"]) {
    assert.equal(notificationDestination({ kind: "owner-question", id }), null);
  }
  for (const kind of ["https://evil.invalid", "invented-route"]) {
    assert.equal(notificationDestination({ kind, id: "valid-id" }), null);
  }
  const message = notificationMessage({ type: "qna.assignment", subject: { kind: "qna-submission", id: "aw_fixture" },
    audience: { kind: "assignment" }, payload: { email: "private@example.invalid", answer: "unpublished" },
    destination: "https://evil.invalid", content: "sensitive question" });
  assert.equal(message.destination, "/app/staff/assignments/aw_fixture");
  assert.doesNotMatch(JSON.stringify(message), /private|unpublished|sensitive|evil/);
  assert.ok(message.content.en.body && message.content.kn.body);
});

test("legacy Hijri reminders resolve current staff and deliver once under concurrent processing", options, async () => {
  await db.collection("hijri_calendars").doc("coastal").set({ revision: 1 });
  const event = reminderFixture("coastal", clock.now);
  const ref = eventDoc("coastal:1448-12:day-29-morning");
  await ref.create(event);
  await assert.rejects(ref.create(event), { code: 6 });
  assert.deepEqual((await notificationRecipientCandidates(db, auth, event, notificationAudience(event))).sort(),
    ["moderator", "supervisor"]);
  const writes = [];
  const writeInbox = inAppNotificationAdapter(db);
  const adapter = (request) => {
    writes.push(request.recipientUid);
    return writeInbox(request);
  };
  await Promise.all([run(STAFF_HIJRI_EVENTS, { "in-app": adapter }), run(STAFF_HIJRI_EVENTS, { "in-app": adapter })]);
  assert.deepEqual(writes.sort(), ["moderator", "supervisor"]);
  assert.equal(await currentState(ref), "completed");
  assert.ok((await deliveryDocs(ref)).every(({ status, attempts }) => status === "delivered" && attempts === 1));
  const identity = { uid: "moderator", roles: ["admin"] };
  const inbox = await notificationInboxQuery(db, identity).get();
  assert.equal(inbox.size, 1);
  const notice = inbox.docs[0].data();
  assert.equal(canReadInboxNotice({ uid: "other", roles: ["admin"] }, notice), false);
  assert.equal(canReadInboxNotice({ uid: "moderator", roles: ["user"] }, notice), false);
  assert.equal((await notificationInboxQuery(db, { uid: "moderator", roles: ["user"] }).get()).size, 0);
  assert.equal(notice.destination, "/app/staff/moon-sighting");
  assert.ok(notice.content.kn.title);
});

test("scheduled eligibility and partial failures use independent keys and bounded retries", options, async () => {
  const ref = eventDoc("account-partial");
  const scheduledAt = clock.now + 10_000;
  await ref.create(accountEvent("owner", clock.now, { scheduledAt, channels: ["fcm", "email", "whatsapp"] }));
  const calls = [];
  const capture = (channel, status) => (request) => {
    calls.push({ channel, key: request.idempotencyKey });
    assert.equal(request.authorization, undefined);
    assert.equal(request.message.destination, "/app/profile");
    return status;
  };
  const adapters = { fcm: capture("fcm", "delivered"), email: capture("email", "retry"), whatsapp: capture("whatsapp", "permanent") };
  await run(["account.update"], adapters);
  assert.equal(calls.length, 0);
  clock.now = scheduledAt;
  await run(["account.update"], adapters);
  assert.equal((await deliveryDocs(ref)).length, 3);
  assert.equal(await currentState(ref), "processing");
  await run(["account.update"], adapters);
  assert.equal(calls.length, 3);
  for (const ms of [60_000, 120_000, 240_000]) {
    clock.now += ms;
    await run(["account.update"], adapters);
  }
  assert.equal(calls.filter(({ channel }) => channel === "fcm").length, 1);
  assert.equal(calls.filter(({ channel }) => channel === "whatsapp").length, 1);
  assert.equal(calls.filter(({ channel }) => channel === "email").length, 4);
  assert.equal(new Set(calls.filter(({ channel }) => channel === "email").map(({ key }) => key)).size, 1);
  assert.equal(await currentState(ref), "completed-with-failures");
  const statuses = Object.fromEntries((await deliveryDocs(ref)).map((doc) => [doc.channel, doc.status]));
  assert.deepEqual(statuses, { fcm: "delivered", email: "failed", whatsapp: "failed" });
});

test("interrupted processing recovers an expired claim and reuses the delivery key", options, async () => {
  const ref = eventDoc("account-interrupted");
  await ref.create(accountEvent("owner", clock.now, { channels: ["email"] }));
  const keys = [];
  let entered;
  const firstCall = new Promise((resolve) => { entered = resolve; });
  let release;
  const strandedCall = new Promise((resolve) => { release = resolve; });
  const first = run(["account.update"], { email: ({ idempotencyKey }) => {
    keys.push(idempotencyKey);
    entered();
    return strandedCall;
  } });
  try {
    await firstCall;
    assert.equal((await deliveryDocs(ref))[0].status, "processing");
    assert.equal((await run(["account.update"], { email: () => assert.fail("Lease not expired") })).processed, 0);
    clock.now += 90_001;
    await run(["account.update"], { email: ({ idempotencyKey }) => { keys.push(idempotencyKey); return "delivered"; } });
  } finally {
    release("permanent");
    await first;
  }
  assert.deepEqual(keys, [keys[0], keys[0]]);
  const [delivery] = await deliveryDocs(ref);
  assert.equal(delivery.attempts, 2);
  assert.equal(delivery.status, "delivered");
  assert.equal(await currentState(ref), "completed");
});

test("recipient and source permissions are checked again before a deferred delivery", options, async () => {
  const q = db.collection("qna_submissions").doc("assignment-fixture");
  await q.set({ assigneeUid: "contributor", userId: "owner", status: "assigned" });
  const assignment = notificationEvent({
    type: "qna.assignment", subject: { kind: "qna-submission", id: q.id }, audience: { kind: "assignment", uid: "contributor" },
    recordedAt: clock.now, channels: ["fcm"], payload: {},
  });
  const ref = eventDoc("reassignment");
  await ref.create(assignment);
  await run([assignment.type], { fcm: () => "retry" });
  await q.update({ assigneeUid: "other" });
  clock.now += 60_000;
  await run([assignment.type], { fcm: () => assert.fail("Previous contributor is ineligible") });
  assert.equal((await deliveryDocs(ref))[0].status, "skipped");
  const owner = { ...assignment, type: "qna.answer-published", audience: { kind: "owner" } };
  assert.equal(await notificationRecipient(db, auth, owner, notificationAudience(owner), "owner"), null);
  const item = db.collection("qna_items").doc("wq_fixture");
  await q.update({ status: "published", promoted_qna_id: item.id });
  await item.set({ submissionId: q.id });
  assert.ok(await notificationRecipient(db, auth, owner, notificationAudience(owner), "owner"));
  await item.update({ visibility: "private" });
  assert.equal(await notificationRecipient(db, auth, owner, notificationAudience(owner), "owner"), null);
});

test("in-app delivery checks the account cutoff inside the inbox transaction", options, async () => {
  const ref = eventDoc("account-fence");
  await ref.create(accountEvent("owner"));
  const writeInbox = inAppNotificationAdapter(db);
  try {
    await run(["account.update"], { "in-app": async (request) => {
      await profile("owner").update({ sessionsValidAfter: authTime("owner") + 1 });
      return writeInbox(request);
    } });
    assert.equal((await deliveryDocs(ref))[0].status, "skipped");
    assert.equal((await db.collection("notifications").where("recipientUid", "==", "owner").get()).size, 0);
  } finally {
    await profile("owner").update({ sessionsValidAfter: 0 });
  }
});

test("confirmation remains compatible and withdrawn or expired calendar events stay silent", options, async () => {
  const time = clock.now;
  const calendar = db.collection("hijri_calendars").doc("confirmed-authority");
  await calendar.set({ revision: 2 });
  const sighting = calendar.collection("sightings").doc("1448-12");
  await sighting.set({ confirmedAt: time, confirmedBy: "supervisor" });
  const ref = eventDoc("confirmed-authority:1448-12:confirmed");
  const event = {
    ...reminderFixture(calendar.id, time),
    type: "hijri.sighting.confirmed", actorUid: "supervisor", expiresAt: null,
    audience: { roles: ["admin", "superadmin"], excludeUids: ["supervisor"] },
  };
  await ref.create(event);
  const expired = eventDoc("expired-reminder");
  await expired.create({ ...reminderFixture(calendar.id, time - 1000), expiresAt: time });
  const calls = [];
  await run(STAFF_HIJRI_EVENTS, { "in-app": ({ recipientUid }) => {
    calls.push(recipientUid);
    return "retry";
  } });
  assert.equal(await currentState(expired), "expired");
  assert.deepEqual(calls, ["moderator"]);
  await sighting.delete();
  clock.now += 60_000;
  await run(STAFF_HIJRI_EVENTS, { "in-app": () => assert.fail("Withdrawn confirmation is ineligible") });
  assert.equal(await currentState(ref), "cancelled");
});

test("calendar followers remain isolated by verified installation session and current city mapping", options, async () => {
  await db.collection("hijri_calendars").doc("coastal").set({ revision: 1, occasions: { newyear: { enabled: true } } });
  await db.collection("hijri_city_calendars").doc("coastal-city").set({ calendarId: "coastal" });
  await db.collection("hijri_city_calendars").doc("inland-city").set({ calendarId: "inland" });
  for (const [uid, cityId, optedIn] of [
    ["owner", "coastal-city", true], ["other", "inland-city", true], ["contributor", "coastal-city", false],
    ["revoked", "coastal-city", true], ["deleting", "coastal-city", true],
  ]) {
    await profile(uid).collection("notification_devices").doc("installation").set({
      calendarId: "coastal", cityId, calendarOptIn: optedIn, authTime: authTime(uid),
    });
  }
  const event = notificationEvent({
    type: "hijri.occasion", subject: { kind: "hijri-occasion", id: "occasion-fixture" },
    audience: { kind: "public-calendar", calendarId: "coastal" }, recordedAt: clock.now,
    expiresAt: clock.now + 600_000, channels: ["fcm"],
    payload: { calendarId: "coastal", occasionId: "newyear", content: {
      en: { title: "New year", message: "Public copy" }, kn: { title: "ಹೊಸ ವರ್ಷ", message: "ಸಾರ್ವಜನಿಕ ಮಾಹಿತಿ" },
    } },
  });
  const ref = eventDoc("occasion-fixture");
  await ref.create(event);
  const sent = [];
  await run([event.type], { fcm: ({ recipientUid }) => { sent.push(recipientUid); return "retry"; } });
  assert.deepEqual(sent, ["owner"]);
  assert.equal(await notificationRecipient(db, auth, event, notificationAudience(event), "revoked"), null);
  await db.collection("hijri_city_calendars").doc("coastal-city").update({ calendarId: "inland" });
  clock.now += 60_000;
  await run([event.type], { fcm: () => assert.fail("Remapped city is ineligible") });
  assert.equal(await currentState(ref), "completed");
  await db.collection("hijri_city_calendars").doc("native-coastal").set({ calendarId: "coastal" });
  const anonymous = "fixture-fcm-anonymous-public";
  assert.equal(await updatePushDevice(db, "e".repeat(64), {
    action: "register", token: anonymous, serial: 1, language: "en", cityId: "native-coastal", publicOptIn: true,
  }, null, clock.now), true);
  const native = eventDoc("occasion-native-public");
  await native.create({ ...event, scheduledAt: clock.now });
  const nativeSends = [];
  const nativeRun = () => processNotificationEvents(db, auth, {
    eventTypes: [event.type], clock: () => clock.now, fcmInstallations: true,
    adapters: { fcm: fcmNotificationAdapter(db, { async send(message) {
      nativeSends.push(message);
      throw Object.assign(new Error("mock transient error"), { code: "messaging/server-unavailable" });
    } }) },
  });
  await nativeRun();
  assert.deepEqual(nativeSends.map(({ token, data }) => [token, data.kind]), [[anonymous, "calendar"]]);
  await db.collection("hijri_city_calendars").doc("native-coastal").update({ calendarId: "inland" });
  clock.now += 60_001;
  await nativeRun();
  assert.equal(nativeSends.length, 1);
  assert.equal((await deliveryDocs(native))[0].status, "skipped");
  assert.ok((await deliveryDocs(ref)).every(({ status }) => status === "skipped"));
});

test("confirmed public moon announcements fan out to opted-in anonymous FCM devices once and stop after remapping", options, async () => {
  const calendarId = "announcement-authority";
  const cityId = "announcement-city";
  const at = clock.now;
  await db.collection("hijri_calendars").doc(calendarId).set({ revision: 1 });
  await db.collection("hijri_calendars").doc(calendarId).collection("sightings").doc("1448-09").set({
    confirmedAt: at, confirmedBy: "supervisor", hijriYear: 1448, hijriMonth: 9,
  });
  await db.collection("hijri_city_calendars").doc(cityId).set({ calendarId });
  const token = "announcement-anonymous-device-token";
  assert.equal(await updatePushDevice(db, "f".repeat(64), {
    action: "register", token, serial: 1, language: "kn", cityId, publicOptIn: true,
  }, null, at), true);
  const event = notificationEvent({
    type: "hijri.sighting.announcement", subject: { kind: "hijri-month", id: `${calendarId}:1448-09` },
    audience: { kind: "public-calendar", calendarId }, actorUid: "supervisor", recordedAt: at,
    scheduledAt: at, channels: ["fcm"], payload: { calendarId, hijriYear: 1448, hijriMonth: 9 },
  });
  const ref = eventDoc("announcement-authority:1448-09:public");
  await ref.create(event);
  const sent = [];
  const messaging = { async send(message) { sent.push(message); return "message-id"; } };
  await processNotificationEvents(db, auth, {
    eventTypes: [event.type], clock: () => clock.now, fcmInstallations: true,
    adapters: { fcm: fcmNotificationAdapter(db, messaging) },
  });
  assert.deepEqual(sent.map(({ token: sentToken, data }) => [sentToken, data.kind]), [[token, "calendar"]]);
  assert.equal((await deliveryDocs(ref)).length, 1);
  assert.equal((await deliveryDocs(ref))[0].status, "delivered");
  assert.equal(await currentState(ref), "completed");
  await db.collection("hijri_city_calendars").doc(cityId).update({ calendarId: "other-authority" });
  const remapped = eventDoc("announcement-authority:1448-09:public-remapped");
  await remapped.create({ ...event, scheduledAt: clock.now });
  await processNotificationEvents(db, auth, {
    eventTypes: [event.type], clock: () => clock.now, fcmInstallations: true,
    adapters: { fcm: fcmNotificationAdapter(db, messaging) },
  });
  assert.equal(sent.length, 1);
  assert.equal((await deliveryDocs(remapped))[0].status, "skipped");
});

test("the internal endpoint rejects unauthorized access and selects only supported channels", options, async (t) => {
  const key = Symbol.for("stage41-notification-db");
  globalThis[key] = db;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/firebaseAdmin") return {
        url: 'data:text/javascript,export const adminDB=globalThis[Symbol.for("stage41-notification-db")]', shortCircuit: true,
      };
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      return next(specifier, context);
    },
  });
  const envKeys = ["NOTIFICATION_PROCESSOR_ENABLED", "NOTIFICATION_PROCESSOR_SECRET", "NOTIFICATION_PROCESSOR_FROM"];
  const saved = Object.fromEntries(envKeys.map((name) => [name, process.env[name]]));
  t.after(() => {
    hooks.deregister();
    delete globalThis[key];
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  const { POST } = await import("../src/app/api/internal/notifications/route.js");
  const request = (bearer) => new Request("http://fixture.invalid/api/internal/notifications", {
    method: "POST", headers: bearer ? { Authorization: `Bearer ${bearer}` } : undefined,
  });
  process.env.NOTIFICATION_PROCESSOR_SECRET = secret;
  process.env.NOTIFICATION_PROCESSOR_FROM = new Date(clock.now - 1_000).toISOString();
  process.env.NOTIFICATION_PROCESSOR_ENABLED = "false";
  assert.equal((await POST(request(secret))).status, 503);
  process.env.NOTIFICATION_PROCESSOR_ENABLED = "true";
  for (const credential of [null, "wrong", tokens.supervisor]) {
    const response = await POST(request(credential));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  const external = eventDoc("unsupported-external");
  const at = Date.now();
  process.env.NOTIFICATION_PROCESSOR_FROM = new Date(at - 1_000).toISOString();
  await external.create({ ...reminderFixture("coastal", at), channels: ["email"] });
  const qna = db.collection("qna_submissions").doc("processor-qna");
  await qna.set({ userId: "owner", status: "approved", promoted_qna_id: null });
  const qnaEvent = eventDoc("processor-qna-event");
  await qnaEvent.create({ ...qnaNotification({
    id: qnaEvent.id, type: "qna.owner-update", questionId: qna.id,
    audience: { kind: "owner", uid: "owner" }, actorUid: "moderator", variant: "approved", expectedStatus: "approved", recordedAt: at,
  }), channels: ["in-app"] });
  const publicEvent = eventDoc("held-occasion");
  await publicEvent.create({ type: "hijri.occasion", status: "pending", scheduledAt: at });
  const response = await POST(request(secret));
  assert.equal(response.status, 200);
  assert.equal(await currentState(external), "failed");
  assert.equal(await currentState(publicEvent), "failed");
  assert.equal(await currentState(qnaEvent), "completed");
  assert.equal((await db.collection("notifications").where("eventId", "==", qnaEvent.id).get()).size, 1);
});

test("clients cannot read or forge an event, delivery, private inbox or device registration", options, async () => {
  const paths = [
    "notification_events/coastal:1448-12:day-29-morning",
    "notification_events/coastal:1448-12:day-29-morning/notification_deliveries/fixture",
    "notifications/fixture",
    "qna_email_deliveries/fixture",
    "users/owner/notification_devices/installation",
  ];
  for (const path of paths) {
    for (const uid of ["owner", "supervisor"]) {
      const url = `http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents/${path}`;
      const headers = { Authorization: `Bearer ${tokens[uid]}` };
      assert.equal((await fetch(url, { headers })).status, 403, path);
      assert.equal((await fetch(url, { method: "PATCH", headers: { ...headers, "Content-Type": "application/json" },
        body: "{}" })).status, 403, path);
    }
  }
});
