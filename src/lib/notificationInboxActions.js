import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { assertActiveSession, AuthorizationError } from "./accountSession.js";
import { isContentId } from "./contentIdentifiers.js";
import { CALENDARS } from "./hijriCalendarStore.js";
import { NOTIFICATION_EVENTS, NOTIFICATION_INBOX, STAFF_HIJRI_EVENTS } from "./notificationEvents.js";
import { canReadInboxNotice, notificationInboxQuery } from "./notificationInbox.js";
import { notificationDestination, notificationMessage } from "./notificationMessage.js";
import { notificationAudience, notificationSourceIsCurrent, recipientScopeIsCurrent } from "./notificationRecipients.js";
import { localizedNotificationContent } from "./notificationPresentation.js";
import { mobileNotificationTypes, notificationPreferencesFor } from "./notificationPreferences.js";
import { readPersonalPage } from "./personalPagination.js";
import { isAdminRole, ROLE } from "./roles.js";
import { readReleasedQna } from "./releasedQna.js";

const staffQuestion = new Set(["question_pending", "answer_submitted", "qna.review"]);
const assignedQuestion = new Set(["question_assigned", "revision_requested", "answer_rejected", "qna.assignment"]);
const ownerQuestion = new Set(["question_approved", "question_rejected", "qna.owner-update", "qna.answer-published", "answer_published"]);
const READ_BATCH = 250;

function inboxRows(snapshot, language) {
  return snapshot.map((doc) => {
    const { type, read, createdAt, content } = doc.data();
    const date = createdAt?.toDate?.() ?? new Date(createdAt ?? NaN);
    return { id: doc.id, type, ...localizedNotificationContent(content, type, language), read: read !== false,
      createdAt: Number.isFinite(date.getTime()) ? date.toISOString() : null };
  });
}

export async function readNotificationInbox(db, identity, { filter, cursor, language, countOnly = false }) {
  return db.runTransaction(async (tx) => {
    const profile = await recheckInboxSession(db, tx, identity);
    const all = mobileInboxQuery(db, identity, profile);
    const unread = all.where("read", "==", false);
    if (countOnly) return { unreadCount: (await tx.get(unread.count())).data().count };
    const list = (filter === "unread" ? unread : all).select("type", "read", "createdAt", "content");
    const [result, count] = await Promise.all([readPersonalPage(list, cursor, (ref) => tx.get(ref)), tx.get(unread.count())]);
    return { notifications: inboxRows(result.items, language), nextCursor: result.nextCursor, unreadCount: count.data().count };
  }, { readOnly: true });
}

async function recheckInboxSession(db, tx, identity) {
  const profile = (await tx.get(db.collection("users").doc(identity.uid))).data();
  assertActiveSession(profile, identity.authTime);
  if (!profile || profile.role !== identity.roles[0]) throw new AuthorizationError("Sign in again to continue", 403);
  return profile;
}

function mobileInboxQuery(db, identity, profile) {
  return notificationInboxQuery(db, identity,
    mobileNotificationTypes(notificationPreferencesFor(profile.role, profile.notificationPreferences)));
}

export function updateInboxPreferences(db, identity, update) {
  return db.runTransaction(async (tx) => {
    const profile = await recheckInboxSession(db, tx, identity);
    const preferences = notificationPreferencesFor(profile.role, profile.notificationPreferences);
    if (!update) return preferences;
    if (typeof update.category !== "string" || typeof update.enabled !== "boolean"
      || !Object.hasOwn(preferences, update.category)) return null;
    if (preferences[update.category] !== update.enabled) {
      tx.update(db.collection("users").doc(identity.uid), {
        [`notificationPreferences.${update.category}`]: update.enabled,
      });
      preferences[update.category] = update.enabled;
    }
    return preferences;
  }, update ? {} : { readOnly: true });
}

async function resolveDestination(db, tx, identity, notice) {
  const role = identity.roles[0];
  const { type } = notice;
  const event = isContentId(notice.eventId) ? (await tx.get(db.collection(NOTIFICATION_EVENTS).doc(notice.eventId))).data() : null;
  if (STAFF_HIJRI_EVENTS.includes(type)) {
    if (!isAdminRole(role)) return null;
    const base = notificationDestination({ kind: "moon-sighting" });
    const authority = event?.type === type ? event.payload?.calendarId : null;
    if (!isContentId(authority)) return base;
    if (!(await tx.get(db.collection(CALENDARS).doc(authority))).exists) return null;
    return `${base}?authority=${encodeURIComponent(authority)}`;
  }
  if (["hijri.occasion", "hijri.sighting.announcement"].includes(type)) return notificationDestination({ kind: "calendar" });
  if (["content.article-published", "content.digipaper-published"].includes(type)) {
    if (!event || !(await notificationSourceIsCurrent(db, event, (ref) => tx.get(ref)))) return null;
    const audience = notificationAudience(event);
    const profile = (await tx.get(db.collection("users").doc(identity.uid))).data();
    if (!audience || !(await recipientScopeIsCurrent(db, event, audience, identity.uid, profile, identity.authTime, (ref) => tx.get(ref)))) return null;
    return notificationMessage(event)?.destination || null;
  }
  if (type === "account.update") return "/app/profile";
  if (type === "question_reassigned") return role === ROLE.USTAAD ? "/app/staff/assignments" : null;
  if (!staffQuestion.has(type) && !assignedQuestion.has(type) && !ownerQuestion.has(type)) return null;
  const id = notice.questionId ?? (event?.subject?.kind === "qna-submission" ? event.subject.id : null);
  if (!isContentId(id)) return null;
  const question = (await tx.get(db.collection("qna_submissions").doc(id))).data();
  if (!question) return null;
  let kind;
  if (ownerQuestion.has(type) && question.userId === identity.uid) kind = "owner-question";
  else if (role === ROLE.USTAAD && question.assigneeUid === identity.uid
    && (assignedQuestion.has(type) || type === "answer_published")) kind = "assigned-question";
  else if (isAdminRole(role) && (staffQuestion.has(type) || assignedQuestion.has(type) || type === "answer_published")) kind = "staff-question";
  if (kind && ["answer_published", "qna.answer-published"].includes(type)
    && (question.status !== "published" || !(await readReleasedQna(question.promoted_qna_id, {
      read: (ref) => tx.get(ref), submission: { id, data: question },
    })))) return null;
  return notificationDestination({ kind, id });
}

export async function updateInboxNotice(db, identity, id, { open = false } = {}) {
  const ref = db.collection(NOTIFICATION_INBOX).doc(id);
  return db.runTransaction(async (tx) => {
    await recheckInboxSession(db, tx, identity);
    const notice = (await tx.get(ref)).data();
    if (!canReadInboxNotice(identity, notice)) return null;
    const destination = open ? await resolveDestination(db, tx, identity, notice) : undefined;
    if (notice.read !== true) tx.update(ref, { read: true, readAt: FieldValue.serverTimestamp() });
    return { success: true, ...(open && { destination }) };
  });
}

export async function markNotificationInboxRead(db, identity) {
  const cutoff = Timestamp.now();
  let total = 0;
  for (;;) {
    const marked = await db.runTransaction(async (tx) => {
      const profile = await recheckInboxSession(db, tx, identity);
      const unread = mobileInboxQuery(db, identity, profile).where("read", "==", false)
        .where("createdAt", "<=", cutoff).orderBy("createdAt", "desc").limit(READ_BATCH);
      const { docs } = await tx.get(unread);
      for (const { ref } of docs) tx.update(ref, { read: true, readAt: FieldValue.serverTimestamp() });
      return docs.length;
    });
    total += marked;
    if (marked < READ_BATCH) return { success: true, marked: total };
  }
}
