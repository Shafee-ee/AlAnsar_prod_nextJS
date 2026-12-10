import { CALENDARS, readHijriAuthority, resolveStoredHijriDate, storedHijriDaySchedule } from "./hijriCalendarStore.js";
import { ISLAMIC_OCCASIONS, islamicOccasionConfig } from "./islamicOccasions.js";
import { NOTIFICATION_EVENTS, notificationEvent } from "./notificationEvents.js";

export async function runHijriOccasionScheduler(db, { clock = Date.now } = {}) {
  const calendars = await db.collection(CALENDARS).get();
  const events = db.collection(NOTIFICATION_EVENTS);
  const created = [];
  const failures = [];
  for (const doc of calendars.docs) {
    if (!ISLAMIC_OCCASIONS.some(({ id }) => doc.data().occasions?.[id]?.enabled === true)) continue;
    try {
      const eventId = await db.runTransaction(async (transaction) => {
        const authority = await readHijriAuthority(transaction, doc.ref);
        if (!authority) return null;
        const { calendar, sightings } = authority;
        const now = clock();
        const date = resolveStoredHijriDate(calendar, sightings, now);
        const occasion = ISLAMIC_OCCASIONS.find(({ hijriMonth, hijriDay }) =>
          hijriMonth === date.hijriMonth && hijriDay === date.hijriDay);
        const settings = occasion && calendar.occasions?.[occasion.id];
        if (settings?.enabled !== true) return null;

        const config = islamicOccasionConfig(occasion, settings);
        const { start, firstLocalTime } = storedHijriDaySchedule(calendar, date.civilDate);
        const scheduledAt = config.schedule.kind === "rollover" ? start : firstLocalTime(config.schedule.time);
        if (!Number.isSafeInteger(scheduledAt) || scheduledAt >= date.nextRolloverAt) {
          throw new RangeError(`The approved time for ${occasion.id} falls outside its Hijri date.`);
        }
        if (now < scheduledAt) return null;

        const id = `hijri-occasion:${calendar.id}:${date.hijriYear}:${occasion.id}`;
        const ref = events.doc(id);
        if ((await transaction.get(ref)).exists) return null;
        const recordedAt = clock();
        if (recordedAt < scheduledAt || recordedAt >= date.nextRolloverAt) return null;
        transaction.create(ref, notificationEvent({
          type: "hijri.occasion",
          subject: { kind: "hijri-occasion", id },
          audience: { kind: "public-calendar", calendarId: calendar.id },
          scheduledAt,
          recordedAt,
          expiresAt: date.nextRolloverAt,
          payload: {
            occasionId: occasion.id,
            calendarId: calendar.id,
            ...(Number.isSafeInteger(calendar.revision) && { authorityRevision: calendar.revision }),
            hijriYear: date.hijriYear,
            hijriMonth: date.hijriMonth,
            hijriDay: date.hijriDay,
            civilDate: date.civilDate,
            timeZone: calendar.timeZone,
            content: config.content,
            ...(config.datePolicy && { datePolicy: config.datePolicy }),
          },
        }));
        return id;
      });
      if (eventId) created.push(eventId);
    } catch (error) {
      failures.push({ calendarId: doc.id, message: error.message });
    }
  }
  return { created, failures };
}
