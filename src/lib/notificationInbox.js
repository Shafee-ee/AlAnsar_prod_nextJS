import { FieldValue } from "firebase-admin/firestore";
import { NOTIFICATION_INBOX } from "./notificationEvents.js";
import { notificationSourceIsCurrent, recipientScopeIsCurrent } from "./notificationRecipients.js";
import { isAdminRole, ROLE } from "./roles.js";

const ownerTypes = ["question_approved", "question_rejected", "answer_published", "hijri.occasion", "hijri.sighting.announcement",
  "account.update", "qna.owner-update", "qna.answer-published", "content.article-published", "content.digipaper-published"];
const contributorTypes = ["question_assigned", "question_reassigned", "revision_requested", "answer_rejected", "qna.assignment"];

function visibleTypes(role) {
  return role === ROLE.USTAAD ? [...ownerTypes, ...contributorTypes] : ownerTypes;
}

export function canReadInboxNotice(identity, notice) {
  if (notice?.recipientUid !== identity.uid) return false;
  const role = identity.roles[0];
  return isAdminRole(role) || visibleTypes(role).includes(notice.type);
}

export function notificationInboxQuery(db, identity, types) {
  const query = db.collection(NOTIFICATION_INBOX).where("recipientUid", "==", identity.uid);
  const role = identity.roles[0];
  if (!types && isAdminRole(role)) return query;
  const visible = isAdminRole(role) ? types
    : visibleTypes(role).filter((type) => !types || types.includes(type));
  return query.where("type", "in", visible);
}

export function inboxNotice(recipientUid, { type, title, body, ...details }) {
  return { recipientUid, type, title, body, ...details, read: false, createdAt: FieldValue.serverTimestamp() };
}

export function inAppNotificationAdapter(db) {
  return ({ idempotencyKey, recipientUid, message, authorization }) => db.runTransaction(async (tx) => {
    const { eventRef, eventLease, audience, authTime, clock } = authorization;
    const notice = db.collection(NOTIFICATION_INBOX).doc(idempotencyKey);
    const [existing, deletion, profile, snapshot] = await tx.getAll(
      notice,
      db.collection("account_deletions").doc(recipientUid),
      db.collection("users").doc(recipientUid),
      eventRef,
    );
    const event = snapshot.data();
    const at = clock();
    if (!event || event.status !== "processing" || event.leaseToken !== eventLease || event.nextAttemptAt <= at) return "retry";
    if (deletion.exists || (event.expiresAt != null && event.expiresAt <= at)) return "skipped";
    const read = (ref) => tx.get(ref);
    if (!(await notificationSourceIsCurrent(db, event, read))
      || !(await recipientScopeIsCurrent(db, event, audience, recipientUid, profile.data(), authTime, read))) return "skipped";
    if (!existing.exists) {
      tx.create(notice, inboxNotice(recipientUid, {
        type: event.type, title: message.content.en.title, body: message.content.en.body,
        content: message.content, destination: message.destination, eventId: eventRef.id,
      }));
    }
    return "delivered";
  });
}
