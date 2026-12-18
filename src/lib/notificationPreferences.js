import { STAFF_HIJRI_EVENTS } from "./notificationEvents.js";
import { isAdminRole, ROLE } from "./roles.js";

const categories = {
  qna: [
    "question_approved", "question_rejected", "answer_published", "qna.owner-update", "qna.answer-published",
    "question_assigned", "question_reassigned", "revision_requested", "answer_rejected", "qna.assignment",
    "question_pending", "answer_submitted", "qna.review",
  ],
  occasions: ["hijri.occasion"],
  moonSightings: ["hijri.sighting.announcement"],
  staffCalendar: STAFF_HIJRI_EVENTS,
  digipaper: ["content.digipaper-published"],
  articles: ["content.article-published"],
};

// Missing fields are the new-user/default state. Stored false values remain
// explicit opt-outs and must never be overwritten by this migration.
const defaultEnabled = new Set(Object.keys(categories));

export function notificationPreferencesFor(role, stored = {}) {
  const keys = isAdminRole(role) ? Object.keys(categories) : ["qna", "moonSightings", "occasions", "digipaper", "articles"];
  return Object.fromEntries(keys.map((key) => [key, Object.hasOwn(stored || {}, key)
    ? stored[key] !== false : defaultEnabled.has(key)]));
}

export function mobileNotificationTypes(preferences) {
  return ["account.update", ...Object.values(categories).flat()];
}

// Preferences affect future optional delivery. Existing inbox records remain readable.
export function notificationDeliveryAllowed(profile, type) {
  const preferences = notificationPreferencesFor(profile?.role, profile?.notificationPreferences);
  const category = Object.entries(categories).find(([, types]) => types.includes(type))?.[0];
  if (!category || ["qna", "staffCalendar"].includes(category)
    && profile?.role !== ROLE.USER) return true;
  return category ? preferences[category] !== false : true;
}
