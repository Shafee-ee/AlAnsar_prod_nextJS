import { ROLE } from "./roles.js";
import { notificationEvent } from "./notificationEvents.js";

export const REMINDER = Object.freeze({
  MORNING: "day-29-morning",
  MAGHRIB: "day-29-before-maghrib",
});

export function hijriNotificationEvent(calendar, current, trigger, scheduledAt, recordedAt, details = {}) {
  const { actorUid = null, expiresAt = null, ...timing } = details;
  return notificationEvent({
    type: trigger === "confirmed" ? "hijri.sighting.confirmed" : "hijri.sighting.reminder",
    subject: { kind: "hijri-month", id: current.month.id },
    audience: { roles: [ROLE.ADMIN, ROLE.SUPERADMIN], excludeUids: actorUid ? [actorUid] : [] },
    actorUid,
    scheduledAt,
    recordedAt,
    expiresAt,
    payload: {
      calendarId: calendar.id,
      ...(Number.isSafeInteger(calendar.revision) && { authorityRevision: calendar.revision }),
      authorityName: calendar.authorityName,
      timeZone: calendar.timeZone,
      hijriYear: current.hijriYear,
      hijriMonth: current.hijriMonth,
      day29CivilDate: current.civilDate,
      trigger,
      ...timing,
    },
  });
}

export function hijriPublicAnnouncementEvent(calendar, current, scheduledAt, recordedAt, actorUid) {
  return notificationEvent({
    type: "hijri.sighting.announcement",
    subject: { kind: "hijri-month", id: current.month.id },
    audience: { kind: "public-calendar", calendarId: calendar.id },
    actorUid,
    scheduledAt,
    recordedAt,
    payload: {
      calendarId: calendar.id,
      ...(Number.isSafeInteger(calendar.revision) && { authorityRevision: calendar.revision }),
      hijriYear: current.hijriYear,
      hijriMonth: current.hijriMonth,
      day29CivilDate: current.civilDate,
      timeZone: calendar.timeZone,
    },
    channels: ["fcm", "in-app"],
  });
}
