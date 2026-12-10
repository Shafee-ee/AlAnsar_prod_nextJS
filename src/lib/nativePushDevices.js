import { createHash, randomUUID } from "node:crypto";
import { CITIES } from "./hijriCalendarStore.js";
import { assertActiveSession, AuthorizationError } from "./accountSession.js";
import { isContentId } from "./contentIdentifiers.js";
import { notificationDeliveryAllowed } from "./notificationPreferences.js";
import { recipientScopeIsCurrent, notificationSourceIsCurrent } from "./notificationRecipients.js";

export const PUSH_DEVICES = "native_push_devices";
const TOKEN_BINDINGS = "native_push_token_bindings";
const TTL = 7 * 86400000;
const LIMIT = 100;
const hash = (value) => createHash("sha256").update(value).digest("hex");

export async function updatePushDevice(db, secret, input, identity, now = Date.now()) {
  if (typeof secret !== "string" || !/^[a-f0-9]{64}$/.test(secret)
    || !Number.isSafeInteger(input?.serial) || input.serial < 1) return false;
  const remove = input.action === "remove";
  if (!remove && (input.action !== "register" || typeof input.token !== "string"
    || !/^[\w:.-]{20,4096}$/.test(input.token) || !["en", "kn"].includes(input.language)
    || (input.cityId != null && !isContentId(input.cityId)) || typeof input.publicOptIn !== "boolean")) return false;
  const ref = db.collection(PUSH_DEVICES).doc(hash(secret));
  return db.runTransaction(async (tx) => {
    const previous = (await tx.get(ref)).data();
    if (previous?.serial >= input.serial) return false;
    const bindings = db.collection(TOKEN_BINDINGS);
    const oldToken = previous?.token && bindings.doc(hash(previous.token));
    if (remove) {
      if (oldToken) tx.delete(oldToken);
      tx.set(ref, { serial: input.serial, expiresAt: now + TTL });
      return true;
    }
    const tokenRef = bindings.doc(hash(input.token));
    const tokenOwner = (await tx.get(tokenRef)).get("installation");
    if (tokenOwner && tokenOwner !== ref.id) return false;
    const uid = identity?.uid ?? null;
    const role = identity?.roles[0] ?? null;
    if (uid) {
      const [profile, deletion] = await tx.getAll(db.collection("users").doc(uid), db.collection("account_deletions").doc(uid));
      assertActiveSession(profile.data(), identity.authTime);
      if (profile.get("role") !== role || deletion.exists) throw new AuthorizationError("Account unavailable", 403);
    }
    const cityId = input.cityId ?? null;
    const calendar = cityId && (await tx.get(db.collection(CITIES).doc(cityId))).get("calendarId");
    const calendarId = isContentId(calendar) ? calendar : null;
    const publicOptIn = input.publicOptIn;
    const sameScope = previous?.uid === uid && previous.role === role && previous.authTime === (identity?.authTime ?? null)
      && previous.cityId === cityId && previous.calendarId === calendarId && previous.publicOptIn === publicOptIn;
    if (oldToken && oldToken.id !== tokenRef.id) tx.delete(oldToken);
    tx.set(tokenRef, { installation: ref.id });
    tx.set(ref, {
      uid, role, cityId, calendarId, publicOptIn, serial: input.serial, language: input.language,
      token: input.token, authTime: identity?.authTime ?? null, expiresAt: now + TTL,
      binding: sameScope ? previous.binding : randomUUID(),
    });
    return true;
  });
}

export async function pushDeviceCandidates(db, audience, uids, clock) {
  if (audience.kind !== "public-calendar" && !uids.length) return [];
  const base = db.collection(PUSH_DEVICES);
  const groups = audience.kind === "public-calendar"
    ? [base.where("calendarId", "==", audience.calendarId).where("publicOptIn", "==", true)]
    : Array.from({ length: Math.ceil(uids.length / 30) }, (_, index) =>
      base.where("uid", "in", uids.slice(index * 30, index * 30 + 30)));
  const results = await Promise.all(groups.map((query) => query.where("expiresAt", ">", clock()).limit(LIMIT + 1).get()));
  const docs = results.flatMap(({ docs }) => docs);
  if (docs.length > LIMIT) return null;
  return docs.map((doc) => ({ installationId: doc.id, recipientUid: doc.get("uid"), binding: doc.get("binding") }));
}

export async function currentPushDevice(db, auth, delivery, event, audience, clock) {
  const ref = db.collection(PUSH_DEVICES).doc(delivery.installationId);
  const candidate = (await ref.get()).data();
  if (!validBinding(candidate, delivery, clock())) return null;
  const account = candidate.uid && await auth.getUser(candidate.uid).catch((error) => {
    if (error.code === "auth/user-not-found") return null;
    throw error;
  });
  if (candidate.uid && (!account || account.disabled || candidate.authTime < Date.parse(account.tokensValidAfterTime) / 1000)) return null;
  return db.runTransaction(async (tx) => {
    const device = (await tx.get(ref)).data();
    if (!validBinding(device, delivery, clock()) || !(await notificationSourceIsCurrent(db, event, (doc) => tx.get(doc)))) return null;
    let profile;
    if (device.uid) {
      const [user, deletion] = await tx.getAll(db.collection("users").doc(device.uid), db.collection("account_deletions").doc(device.uid));
      profile = user.data();
      if (deletion.exists || !profile || profile.role !== device.role || audience.excludeUids?.includes(device.uid)) return null;
      try { assertActiveSession(profile, device.authTime); }
      catch (error) { if (error instanceof AuthorizationError) return null; throw error; }
    }
    if (audience.kind === "public-calendar") {
      if (!device.publicOptIn || device.calendarId !== audience.calendarId
        || !notificationDeliveryAllowed(profile, event.type)) return null;
      const mapping = await tx.get(db.collection(CITIES).doc(device.cityId));
      if (mapping.get("calendarId") !== audience.calendarId) return null;
    } else if (!device.uid || !(await recipientScopeIsCurrent(db, event, audience, device.uid, profile, device.authTime, (doc) => tx.get(doc)))) return null;
    return device;
  }, { readOnly: true });
}

function validBinding(device, delivery, now) {
  return device?.token && device.binding === delivery.binding && device.uid === delivery.recipientUid && device.expiresAt > now;
}

export async function removeInvalidPushToken(db, installationId, token) {
  const ref = db.collection(PUSH_DEVICES).doc(installationId);
  await db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data();
    if (current?.token !== token) return;
    tx.delete(db.collection(TOKEN_BINDINGS).doc(hash(token)));
    tx.set(ref, { serial: current.serial, expiresAt: current.expiresAt });
  });
}

export async function removeAccountPushDevices(db, uid) {
  const snapshot = await db.collection(PUSH_DEVICES).where("uid", "==", uid).get();
  for (const doc of snapshot.docs) {
    await db.runTransaction(async (tx) => {
      const current = (await tx.get(doc.ref)).data();
      if (current?.uid !== uid) return;
      tx.delete(db.collection(TOKEN_BINDINGS).doc(hash(current.token)));
      tx.set(doc.ref, { serial: current.serial, expiresAt: current.expiresAt });
    });
  }
}
