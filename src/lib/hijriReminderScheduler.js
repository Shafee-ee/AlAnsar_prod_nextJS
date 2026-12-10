import { CALENDARS, CITIES, readSightings, resolveStoredHijriDate, storedHijriDaySchedule } from "./hijriCalendarStore.js";
import { hijriNotificationEvent, REMINDER } from "./hijriNotificationEvents.js";
import { MANUAL_CITIES } from "./manualCities.js";
import { NOTIFICATION_EVENTS } from "./notificationEvents.js";
import { getPlace } from "./placeSearch.js";
import { gregorianClock } from "./regionalPrayer/gregorianClock.js";
import { createMaghribResolver } from "./resolveMaghrib.js";

const MAGHRIB_LEAD_MS = 30 * 60_000;

function day29Schedule(calendar, current) {
  const { start, firstLocalTime } = storedHijriDaySchedule(calendar, current.civilDate);
  return { start, morningAt: firstLocalTime("09:00"), end: current.nextRolloverAt };
}

async function processAuthority(db, ref, { clock, lookupPlace, resolveMaghrib }) {
  const events = db.collection(NOTIFICATION_EVENTS);
  const created = [];
  let stage = "calendar";
  try {
    const plan = await db.runTransaction(async (tx) => {
      const [record, sightings] = await Promise.all([tx.get(ref), tx.get(ref.collection("sightings"))]);
      if (!record.exists) return null;
      const calendar = { ...record.data(), id: ref.id };
      const now = clock();
      const current = resolveStoredHijriDate(calendar, readSightings(sightings, ref.id), now);
      if (!current.reminders.day29.due) return null;

      const schedule = day29Schedule(calendar, current);
      const morning = events.doc(`${current.month.id}:${REMINDER.MORNING}`);
      const evening = events.doc(`${current.month.id}:${REMINDER.MAGHRIB}`);
      const [morningEvent, eveningEvent] = await Promise.all([tx.get(morning), tx.get(evening)]);
      const writeMorning = !morningEvent.exists && now >= schedule.morningAt && now < schedule.end;
      if (writeMorning) {
        tx.create(morning, hijriNotificationEvent(calendar, current, REMINDER.MORNING, schedule.morningAt, now,
          { expiresAt: schedule.end }));
      }
      return { calendar, current, schedule, morningId: writeMorning ? morning.id : null, evening: eveningEvent.exists ? null : evening };
    });
    if (!plan) return { created };
    if (plan.morningId) created.push(plan.morningId);
    if (!plan.evening) return { created };

    stage = "maghrib";
    const { calendar, current, schedule, evening } = plan;
    const cityId = calendar.maghribReferenceCityId;
    if (!cityId) throw new Error("Designate a mapped Maghrib reference city.");
    const mapping = (await db.collection(CITIES).doc(cityId).get()).data();
    if (mapping?.calendarId !== ref.id) throw new Error("The Maghrib reference city must follow this authority.");
    const location = MANUAL_CITIES.find(({ id }) => id === cityId) ?? await lookupPlace(cityId);
    if (!location) throw new Error(`Unable to resolve Maghrib reference city ${cityId}.`);
    const prayerDate = gregorianClock(location.timeZone).dateAt(schedule.morningAt);
    const maghrib = await resolveMaghrib(location, prayerDate);
    if (!Number.isSafeInteger(maghrib?.maghribAt)) throw new Error(`Maghrib unavailable for ${cityId} on ${prayerDate}.`);
    const scheduledAt = maghrib.maghribAt - MAGHRIB_LEAD_MS;
    const expiresAt = Math.min(maghrib.maghribAt, schedule.end);
    if (scheduledAt < schedule.start || scheduledAt >= expiresAt) {
      throw new Error(`The pre-Maghrib time for ${cityId} on ${prayerDate} falls outside Hijri day 29.`);
    }
    if (clock() < scheduledAt || clock() >= expiresAt) return { created };

    const written = await db.runTransaction(async (tx) => {
      const [record, existing] = await Promise.all([tx.get(ref), tx.get(evening)]);
      const now = clock();
      // Confirmations, corrections and policy changes increment the authority revision.
      if (!record.exists || record.data().revision !== calendar.revision
        || existing.exists || now < scheduledAt || now >= expiresAt) return false;
      tx.create(evening, hijriNotificationEvent(calendar, current, REMINDER.MAGHRIB, scheduledAt, now, {
        expiresAt, referenceCityId: cityId, prayerDate, ...maghrib,
      }));
      return true;
    });
    if (written) created.push(evening.id);
    return { created };
  } catch (error) {
    return { created, failure: { calendarId: ref.id, stage, message: error.message } };
  }
}

export async function runHijriReminderScheduler(db, {
  clock = Date.now, lookupPlace = getPlace, resolveMaghrib = createMaghribResolver(db),
} = {}) {
  const snapshot = await db.collection(CALENDARS).get();
  const created = [];
  const failures = [];
  for (const doc of snapshot.docs) {
    const result = await processAuthority(db, doc.ref, { clock, lookupPlace, resolveMaghrib });
    created.push(...result.created);
    if (result.failure) failures.push(result.failure);
  }
  return { created, failures };
}
