export const NOTIFICATION_EVENTS = "notification_events";

export function notificationEvent({ type, subject, audience, actorUid = null, recordedAt, scheduledAt = recordedAt, expiresAt = null, payload, channels }) {
  return {
    schemaVersion: 1,
    type,
    subject,
    audience,
    actorUid,
    scheduledAt,
    recordedAt,
    expiresAt,
    payload,
    ...(channels && { channels }),
    status: "pending",
  };
}

export const NOTIFICATION_INBOX = "notifications";
export const NOTIFICATION_DELIVERIES = "notification_deliveries";
export const NOTIFICATION_CHANNELS = Object.freeze(["in-app", "fcm", "email", "whatsapp"]);
export const STAFF_HIJRI_EVENTS = Object.freeze(["hijri.sighting.reminder", "hijri.sighting.confirmed"]);
export const PUBLIC_HIJRI_EVENTS = Object.freeze(["hijri.sighting.announcement", "hijri.occasion"]);
export const QNA_NOTIFICATION_EVENTS = Object.freeze([
  "qna.review", "qna.assignment", "qna.owner-update", "qna.answer-published",
]);
export const PUBLIC_CONTENT_NOTIFICATION_EVENTS = Object.freeze([
  "content.article-published", "content.digipaper-published",
]);
