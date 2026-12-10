import { NOTIFICATION_EVENTS, notificationEvent } from "./notificationEvents.js";

// Q&A events deliberately contain only workflow state and a stable subject. The
// processor resolves the current recipient and renders the bilingual safe copy.
export function qnaNotification({ id, type, questionId, audience, actorUid = null, variant, expectedStatus, expectedAssigneeUid, qnaId = null, recordedAt = Date.now() }) {
  return {
    id,
    ...notificationEvent({
      type,
      subject: { kind: "qna-submission", id: questionId },
      audience,
      actorUid,
      recordedAt,
      payload: {
        variant,
        ...(expectedStatus && { expectedStatus }),
        ...(expectedAssigneeUid && { expectedAssigneeUid }),
        ...(qnaId && { qnaId }),
      },
      channels: ["in-app", "fcm"],
    }),
  };
}

export function createQnaNotification(transaction, db, event) {
  const { id, ...data } = event;
  transaction.create(db.collection(NOTIFICATION_EVENTS).doc(id), data);
}
