import { assertActiveSession, AuthorizationError } from "./accountSession.js";
import { isContentId } from "./contentIdentifiers.js";
import { hasPublicContentVisibility } from "./contentVisibility.js";
import { CALENDARS, CITIES } from "./hijriCalendarStore.js";
import { STAFF_HIJRI_EVENTS } from "./notificationEvents.js";
import { PUBLIC_CONTENT_NOTIFICATION_EVENTS } from "./notificationEvents.js";
import { ROLE } from "./roles.js";
import { notificationDeliveryAllowed } from "./notificationPreferences.js";

export const CALENDAR_FOLLOWERS = "notification_devices";
export const ADMIN_NOTIFICATION_ROLES = Object.freeze([ROLE.ADMIN, ROLE.SUPERADMIN]);
export const MAX_NOTIFICATION_RECIPIENTS = 100;
const authDateSeconds = (value) => Math.floor(Date.parse(value) / 1000);
const qnaAudiences = new Map([
  ["qna.owner-update", "owner"], ["qna.answer-published", "owner"], ["qna.assignment", "assignment"], ["qna.review", "roles"],
]);
const contentCollections = Object.freeze({
  "content.article-published": "articles",
  "content.digipaper-published": "digipaper_issues",
});

function eligibleProfile(profile, time) {
  if (!profile) return false;
  try {
    assertActiveSession(profile, time);
    return true;
  } catch (error) {
    if (error instanceof AuthorizationError) return false;
    throw error;
  }
}

function eligibleAccount(profile, account, authTime = authDateSeconds(account?.metadata?.lastSignInTime)) {
  if (!account || account.disabled) return false;
  const revokedBefore = authDateSeconds(account.tokensValidAfterTime);
  return eligibleProfile(profile, authTime) && (!Number.isFinite(revokedBefore) || authTime >= revokedBefore);
}

export async function activeRoleRecipients(db, auth, roles = ADMIN_NOTIFICATION_ROLES, { limit } = {}) {
  const query = db.collection("users").where("role", "in", roles).where("status", "==", "active")
    .select("role", "status", "accountDeletionPending", "pendingSessionRevocation", "sessionsValidAfter");
  const { docs } = await (limit ? query.limit(limit + 1) : query).get();
  if (limit && docs.length > limit) return null;
  const profiles = new Map(docs.filter((doc) => eligibleProfile(doc.data(), Number.MAX_SAFE_INTEGER))
    .map((doc) => [doc.id, doc.data()]));
  const ids = [...profiles.keys()];
  const eligible = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { users } = await auth.getUsers(ids.slice(offset, offset + 100).map((uid) => ({ uid })));
    eligible.push(...users.filter((user) => eligibleAccount(profiles.get(user.uid), user)).map(({ uid }) => uid));
  }
  return eligible;
}

function matchesCalendarDevice(doc) {
  const path = doc.ref.path.split("/");
  return path.length === 4 && path[0] === "users" && path[2] === CALENDAR_FOLLOWERS;
}

function calendarDeviceQuery(db, calendarId, uid) {
  const collection = uid ? db.collection("users").doc(uid).collection(CALENDAR_FOLLOWERS) : db.collectionGroup(CALENDAR_FOLLOWERS);
  return collection.where("calendarId", "==", calendarId).where("calendarOptIn", "==", true).limit(MAX_NOTIFICATION_RECIPIENTS + 1);
}

async function calendarDevices(db, calendarId, uid, read = (ref) => ref.get()) {
  const { docs } = await read(calendarDeviceQuery(db, calendarId, uid));
  if (docs.length > MAX_NOTIFICATION_RECIPIENTS) return null;
  return docs.filter(matchesCalendarDevice);
}

export function notificationAudience(event) {
  const { audience, type, subject, payload } = event;
  if (audience?.excludeUids !== undefined
    && !(Array.isArray(audience.excludeUids) && audience.excludeUids.every(isContentId))) return null;
  if (STAFF_HIJRI_EVENTS.includes(type)) {
    if (!isContentId(payload?.calendarId) || !Array.isArray(audience?.roles)
      || !audience.roles.length || !audience.roles.every((role) => ADMIN_NOTIFICATION_ROLES.includes(role))) return null;
    return { ...audience, kind: "roles" };
  }
  if (type === "hijri.occasion") {
    return audience?.kind === "public-calendar" && isContentId(audience.calendarId)
      && audience.calendarId === payload?.calendarId ? audience : null;
  }
  if (type === "hijri.sighting.announcement") {
    return audience?.kind === "public-calendar" && isContentId(audience.calendarId)
      && audience.calendarId === payload?.calendarId ? audience : null;
  }
  if (PUBLIC_CONTENT_NOTIFICATION_EVENTS.includes(type)) {
    return audience?.kind === "public-content" && audience.category === (type === "content.article-published" ? "articles" : "digipaper")
      && subject?.kind === "public-content" && isContentId(subject.id) ? audience : null;
  }
  if (qnaAudiences.has(type) && audience?.kind === qnaAudiences.get(type)
    && subject?.kind === "qna-submission" && isContentId(subject.id)) {
    if (["owner", "assignment"].includes(audience.kind)) {
      return audience.uid === undefined || isContentId(audience.uid) ? audience : null;
    }
    if (audience?.kind === "roles" && audience.roles?.length
      && Array.isArray(audience.roles) && audience.roles.every((role) => ADMIN_NOTIFICATION_ROLES.includes(role))) return audience;
  }
  if (type === "qna.answer-published" && audience?.kind === "assignment"
    && subject?.kind === "qna-submission" && isContentId(subject.id)
    && (audience.uid === undefined || isContentId(audience.uid))) return audience;
  if (type === "account.update" && audience?.kind === "user" && isContentId(audience.uid)) return audience;
  return null;
}

export async function notificationSourceIsCurrent(db, event, read = (ref) => ref.get()) {
  if (STAFF_HIJRI_EVENTS.includes(event.type)) {
    const { calendarId, hijriYear, hijriMonth, authorityRevision } = event.payload;
    if (!Number.isInteger(hijriYear) || !Number.isInteger(hijriMonth) || hijriMonth < 1 || hijriMonth > 12) return false;
    const month = `${hijriYear}-${String(hijriMonth).padStart(2, "0")}`;
    if (event.subject?.id !== `${calendarId}:${month}`) return false;
    const ref = db.collection(CALENDARS).doc(calendarId);
    const [authority, sighting] = await Promise.all([read(ref), read(ref.collection("sightings").doc(month))]);
    if (!authority.exists) return false;
    if (event.type === "hijri.sighting.reminder") {
      return !sighting.exists && (authorityRevision === undefined || authorityRevision === authority.get("revision"));
    }
    return sighting.get("confirmedAt") === event.recordedAt && sighting.get("confirmedBy") === event.actorUid;
  }
  if (event.type === "hijri.occasion") {
    const doc = await read(db.collection(CALENDARS).doc(event.audience.calendarId));
    return doc.data()?.occasions?.[event.payload.occasionId]?.enabled === true
      && (event.payload.authorityRevision === undefined || event.payload.authorityRevision === doc.get("revision"));
  }
  if (event.type === "hijri.sighting.announcement") {
    const { calendarId, hijriYear, hijriMonth } = event.payload || {};
    if (!isContentId(calendarId) || !Number.isInteger(hijriYear) || !Number.isInteger(hijriMonth)
      || event.subject?.id !== `${calendarId}:${hijriYear}-${String(hijriMonth).padStart(2, "0")}`) return false;
    const authority = db.collection(CALENDARS).doc(calendarId);
    const sighting = authority.collection("sightings").doc(`${hijriYear}-${String(hijriMonth).padStart(2, "0")}`);
    const [calendar, confirmed] = await Promise.all([read(authority), read(sighting)]);
    return calendar.exists && confirmed.get("confirmedAt") === event.recordedAt
      && confirmed.get("confirmedBy") === event.actorUid;
  }
  if (PUBLIC_CONTENT_NOTIFICATION_EVENTS.includes(event.type)) {
    const collection = contentCollections[event.type];
    const content = await read(db.collection(collection).doc(event.subject?.id));
    return content.exists && hasPublicContentVisibility(content.data()) && content.get("status") === "published"
      && content.get("publicationNotificationId") === event.payload?.publicationNotificationId;
  }
  if (event.type.startsWith("qna.") && event.subject?.kind === "qna-submission") {
    const question = (await read(db.collection("qna_submissions").doc(event.subject.id))).data();
    if (!question) return false;
    const expected = event.payload?.expectedStatus;
    if (expected && question.status !== expected) return false;
    if (event.type === "qna.assignment" && event.payload?.expectedAssigneeUid
      && question.assigneeUid !== event.payload.expectedAssigneeUid) return false;
    return true;
  }
  return true;
}

async function audienceQuestion(db, event, read) {
  return (await read(db.collection("qna_submissions").doc(event.subject.id))).data();
}

function accountFor(auth, uid) {
  return auth.getUser(uid).catch((error) => {
    if (error.code === "auth/user-not-found") return null;
    throw error;
  });
}

async function followedCalendarAuthTime(db, calendarId, documents, profile, account) {
  const active = documents.filter((doc) => Number.isSafeInteger(doc.get("authTime")) && eligibleAccount(profile, account, doc.get("authTime")));
  const cityIds = [...new Set(active.map((doc) => doc.get("cityId")).filter(isContentId))];
  if (!cityIds.length) return null;
  const mappings = await db.getAll(...cityIds.map((cityId) => db.collection(CITIES).doc(cityId)));
  const matchingCities = new Set(mappings.filter((doc) => doc.get("calendarId") === calendarId).map((doc) => doc.id));
  const matching = active.filter((doc) => matchingCities.has(doc.get("cityId")));
  return matching.length ? Math.max(...matching.map((doc) => doc.get("authTime"))) : null;
}

export async function notificationRecipient(db, auth, event, audience, uid) {
  if (!isContentId(uid) || audience.excludeUids?.includes(uid)) return null;
  const account = await accountFor(auth, uid);
  if (!account || account.disabled) return null;
  const [profile, deletion] = await db.getAll(db.collection("users").doc(uid), db.collection("account_deletions").doc(uid));
  if (deletion.exists) return null;
  if (audience.kind === "public-calendar") {
    const devices = await calendarDevices(db, audience.calendarId, uid);
    const authTime = devices && await followedCalendarAuthTime(db, audience.calendarId, devices, profile.data(), account);
    return authTime === null ? null : { authTime };
  }
  const authTime = authDateSeconds(account.metadata?.lastSignInTime);
  if (!eligibleAccount(profile.data(), account, authTime)
    || !(await recipientScopeIsCurrent(db, event, audience, uid, profile.data(), authTime))) return null;
  return { authTime };
}

// Recheck the Firestore fence and Q&A assignment in the in-app write transaction.
export async function recipientScopeIsCurrent(db, event, audience, uid, profile, authTime, read = (ref) => ref.get()) {
  if (!eligibleProfile(profile, authTime) || audience.excludeUids?.includes(uid)) return false;
  if (!notificationDeliveryAllowed(profile, event.type)) return false;
  if (audience.kind === "roles") return audience.roles.includes(profile.role)
    && (!event.type.startsWith("qna.") || Boolean(await audienceQuestion(db, event, read)));
  if (audience.kind === "user") return audience.uid === uid;
  if (audience.kind === "public-calendar") {
    const devices = await calendarDevices(db, audience.calendarId, uid, read);
    if (!devices) return false;
    const cityIds = [...new Set(devices.filter((doc) => Number.isSafeInteger(doc.get("authTime"))
      && eligibleProfile(profile, doc.get("authTime"))).map((doc) => doc.get("cityId")).filter(isContentId))];
    const mappings = await Promise.all(cityIds.map((id) => read(db.collection(CITIES).doc(id))));
    return mappings.some((doc) => doc.get("calendarId") === audience.calendarId);
  }
  if (audience.kind === "public-content") {
    return profile.notificationPreferences?.[audience.category] === true
      && PUBLIC_CONTENT_NOTIFICATION_EVENTS.includes(event.type);
  }
  if (audience.uid && audience.uid !== uid) return false;
  const question = await audienceQuestion(db, event, read);
  if (audience.kind === "owner") {
    if (question?.userId !== uid) return false;
    if (event.type !== "qna.answer-published") return true;
    if (question.status !== "published" || !isContentId(question.promoted_qna_id)) return false;
    const item = (await read(db.collection("qna_items").doc(question.promoted_qna_id))).data();
    return item?.submissionId === event.subject.id && hasPublicContentVisibility(item)
      && [null, undefined, "active", "published"].includes(item.status);
  }
  if (audience.kind === "assignment" && event.type === "qna.answer-published") {
    return profile.role === ROLE.USTAAD && question?.assigneeUid === uid
      && question.status === "published" && isContentId(question.promoted_qna_id);
  }
  return audience.kind === "assignment" && profile.role === ROLE.USTAAD && question?.assigneeUid === uid;
}

async function publicContentRecipients(db, auth, category) {
  const snapshot = await db.collection("users")
    .where(`notificationPreferences.${category}`, "==", true)
    .select("role", "status", "accountDeletionPending", "pendingSessionRevocation", "sessionsValidAfter")
    .get();
  const ids = snapshot.docs.filter((doc) => doc.get("status") === "active")
    .map((doc) => doc.id);
  const eligible = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { users } = await auth.getUsers(ids.slice(offset, offset + 100).map((uid) => ({ uid })));
    eligible.push(...users.filter((user) => eligibleAccount(snapshot.docs.find((doc) => doc.id === user.uid)?.data(), user))
      .map(({ uid }) => uid));
  }
  return eligible.length > MAX_NOTIFICATION_RECIPIENTS ? null : eligible;
}

export async function notificationRecipientCandidates(db, auth, event, audience) {
  if (audience.kind === "roles") {
    const uids = await activeRoleRecipients(db, auth, audience.roles, { limit: MAX_NOTIFICATION_RECIPIENTS });
    return uids?.filter((uid) => !audience.excludeUids?.includes(uid)) ?? null;
  }
  if (audience.kind === "user") return [audience.uid];
  if (audience.kind === "public-calendar") {
    const devices = await calendarDevices(db, audience.calendarId);
    return devices && [...new Set(devices.map((doc) => doc.ref.parent.parent.id))];
  }
  if (audience.kind === "public-content") return publicContentRecipients(db, auth, audience.category);
  const question = await audienceQuestion(db, event, (ref) => ref.get());
  const uid = audience.kind === "owner" ? question?.userId : question?.assigneeUid;
  return isContentId(uid) ? [uid] : [];
}
