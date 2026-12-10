import { randomUUID } from "node:crypto";
import { CALENDARS, CITIES, readSightings, resolveStoredHijriDate, storedHijriDaySchedule } from "./hijriCalendarStore.js";
import { hijriNotificationEvent, hijriPublicAnnouncementEvent, REMINDER } from "./hijriNotificationEvents.js";
import { ISLAMIC_OCCASIONS, islamicOccasionConfig } from "./islamicOccasions.js";
import { LOCATION_ID } from "./namazTimetable.js";
import { NOTIFICATION_EVENTS } from "./notificationEvents.js";
import { isGregorianDate } from "./regionalPrayer/gregorianDate.js";

const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const MONTH = /^[1-9]\d{0,3}-(0[1-9]|1[0-2])$/;
const BOUNDARY_INSTANT = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?Z$/;

export class HijriCalendarAdminError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function validId(value) {
  return typeof value === "string" && ID.test(value);
}

function requiredText(value, label, max = 500) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new HijriCalendarAdminError(`Enter a ${label} of up to ${max} characters.`);
  }
  return value.trim();
}

function calendarConfig(input) {
  const { anchor, rollover } = input;
  if (!Number.isInteger(anchor?.hijriYear) || anchor.hijriYear < 1 || anchor.hijriYear > 9999
    || !Number.isInteger(anchor.hijriMonth) || anchor.hijriMonth < 1 || anchor.hijriMonth > 12
    || !isGregorianDate(anchor.civilDate)) {
    throw new HijriCalendarAdminError("Enter a valid verified Hijri year, month and Gregorian day-1 date.");
  }
  if (rollover?.kind !== "fixed" && rollover?.kind !== "supplied") {
    throw new HijriCalendarAdminError("Select the verified rollover policy.");
  }
  const policy = { kind: rollover.kind };
  if (policy.kind === "fixed") {
    policy.time = requiredText(rollover.time, "local rollover time", 5);
  } else {
    policy.source = requiredText(rollover.source, "boundary source");
    const entries = rollover.boundaries && typeof rollover.boundaries === "object" && !Array.isArray(rollover.boundaries)
      ? Object.entries(rollover.boundaries) : [];
    if (!entries.length || entries.length > 1000 || entries.some(([date, instant]) =>
      !isGregorianDate(date) || typeof instant !== "string" || !BOUNDARY_INSTANT.test(instant)
      || !isGregorianDate(instant.slice(0, 10)))) {
      throw new HijriCalendarAdminError("Supply up to 1,000 civil dates with verified UTC rollover instants.");
    }
    policy.boundaries = Object.fromEntries(entries);
  }

  const timeZone = requiredText(input.timeZone, "IANA timezone", 100);
  if (policy.kind === "supplied") {
    let formatter;
    try {
      formatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    } catch {
      throw new HijriCalendarAdminError("Enter a valid IANA timezone.");
    }
    for (const [date, instant] of Object.entries(policy.boundaries)) {
      const parts = Object.fromEntries(formatter.formatToParts(Date.parse(instant)).map(({ type, value }) => [type, value]));
      if (`${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}` !== date) {
        throw new HijriCalendarAdminError(`The rollover instant for ${date} must fall on that date in ${timeZone}.`);
      }
    }
  }
  return {
    authorityName: requiredText(input.authorityName, "calendar authority name", 120),
    timeZone,
    anchor: {
      hijriYear: anchor.hijriYear,
      hijriMonth: anchor.hijriMonth,
      civilDate: anchor.civilDate,
      source: requiredText(anchor.source, "verification reference"),
    },
    rollover: policy,
  };
}

function resolveForWrite(calendar, sightings, now, status = 409) {
  try {
    return resolveStoredHijriDate(calendar, sightings, now);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw new HijriCalendarAdminError(error.message, status);
  }
}

function validateTimeline(calendar, sightings, now, status) {
  resolveForWrite(calendar, sightings, now, status);
  for (const sighting of sightings) {
    const atDecision = resolveForWrite(calendar, sightings, sighting.confirmedAt, status);
    const key = `${calendar.id}:${sighting.hijriYear}-${String(sighting.hijriMonth).padStart(2, "0")}:confirmed`;
    const sameMonth = atDecision.reminders.confirmed.key === key
      && atDecision.reminders.confirmed.confirmedAt === sighting.confirmedAt;
    if (!sameMonth && atDecision.month.startConfirmation?.key !== key) {
      throw new HijriCalendarAdminError(`The change conflicts with the recorded sighting for ${key}.`, status);
    }
  }
}

function summary(doc, sightings, now) {
  const calendar = { id: doc.id, ...doc.data() };
  try {
    const current = resolveStoredHijriDate(calendar, sightings, now);
    const day29 = current.reminders.day29;
    if (calendar.rollover.kind === "fixed" || calendar.rollover.boundaries?.[day29.civilDate]) {
      day29.opensAt = storedHijriDaySchedule(calendar, day29.civilDate).start;
    }
    return { calendar, current };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return { calendar, current: null, setupIssue: error.message };
  }
}

export async function listHijriCalendars(db, now = Date.now()) {
  // The overview must use the same snapshot for authority revisions, sightings and city mappings.
  return db.runTransaction(async (transaction) => {
    const [calendars, cities] = await Promise.all([
      transaction.get(db.collection(CALENDARS)),
      transaction.get(db.collection(CITIES)),
    ]);
    const authorities = await Promise.all(calendars.docs.map(async (doc) => {
      const sightings = await transaction.get(doc.ref.collection("sightings"));
      return summary(doc, readSightings(sightings, doc.id), now);
    }));
    return { authorities, cities: cities.docs.map((doc) => ({ id: doc.id, ...doc.data() })) };
  }, { readOnly: true });
}

export async function listHijriHistory(db, calendarId, cursor) {
  if (!validId(calendarId) || (cursor !== null && !/^[A-Za-z0-9:_-]{1,160}$/.test(cursor))) {
    throw new HijriCalendarAdminError("Invalid calendar or history cursor.");
  }
  const calendar = db.collection(CALENDARS).doc(calendarId);
  return db.runTransaction(async (transaction) => {
    if (!(await transaction.get(calendar)).exists) throw new HijriCalendarAdminError("Calendar authority not found.", 404);
    const history = calendar.collection("history");
    let query = history.orderBy("at", "desc").limit(26);
    if (cursor) {
      const start = await transaction.get(history.doc(cursor));
      if (!start.exists) throw new HijriCalendarAdminError("History cursor not found.", 404);
      query = query.startAfter(start);
    }
    const snapshot = await transaction.get(query);
    const page = snapshot.docs.slice(0, 25);
    const events = await Promise.all(page.map(async (doc) => {
      const event = doc.data();
      const active = event.type === "confirmation"
        && (await transaction.get(calendar.collection("sightings").doc(event.month))).exists;
      return { id: doc.id, ...event, active };
    }));
    return { events, nextCursor: snapshot.size > 25 ? page.at(-1).id : null };
  }, { readOnly: true });
}

export async function writeHijriCalendar(db, input, uid, clock = Date.now) {
  const { action, revision } = input;
  if (action === "map-city") return mapCity(db, input, uid, clock);
  if (action === "configure-occasion") return configureOccasion(db, input, uid, clock);
  const initialSetup = action === "configure" && input.calendarId === undefined && revision === 0;
  const calendarId = initialSetup ? randomUUID() : input.calendarId;
  const initialCity = initialSetup ? input.initialCity : null;
  if (initialSetup && !validId(initialCity?.id)) {
    throw new HijriCalendarAdminError("Select an associated city.");
  }
  const cityName = initialSetup ? requiredText(initialCity.name, "city name", 120) : null;
  const city = initialSetup ? db.collection(CITIES).doc(initialCity.id) : null;
  if (!validId(calendarId) || !Number.isSafeInteger(revision) || revision < 0) {
    throw new HijriCalendarAdminError("Invalid calendar authority or revision.");
  }

  const calendar = db.collection(CALENDARS).doc(calendarId);
  const sightings = calendar.collection("sightings");
  const history = calendar.collection("history");
  const config = action === "configure" ? calendarConfig(input) : null;
  const reason = initialSetup ? "Initial calendar setup from the recorded verification source."
    : action !== "confirm" ? requiredText(input.reason, "reason") : null;
  const month = input.month;
  if (!config && (typeof month !== "string" || !MONTH.test(month))) {
    throw new HijriCalendarAdminError("Invalid Hijri month.");
  }

  return db.runTransaction(async (transaction) => {
    const [record, snapshot] = await Promise.all([transaction.get(calendar), transaction.get(sightings)]);
    const previous = record.data() ?? null;
    if (!previous && !config) throw new HijriCalendarAdminError("Calendar authority not found.", 404);
    if ((previous?.revision ?? 0) !== revision) {
      throw new HijriCalendarAdminError("The calendar changed. Refresh it and review the latest state.", 409);
    }
    const at = clock();
    const audit = { at, uid, reason };
    const active = readSightings(snapshot, calendarId);

    if (config) {
      const referenceId = input.maghribReferenceCityId === undefined
        ? previous?.maghribReferenceCityId ?? null : input.maghribReferenceCityId;
      if (referenceId !== null && (typeof referenceId !== "string" || !LOCATION_ID.test(referenceId))) {
        throw new HijriCalendarAdminError("Select a valid Maghrib reference city.");
      }
      if (referenceId && !(initialSetup ? referenceId === initialCity.id
        : (await transaction.get(db.collection(CITIES).doc(referenceId))).data()?.calendarId === calendarId)) {
        throw new HijriCalendarAdminError("The Maghrib reference city must follow this authority.");
      }
      const next = {
        ...config, maghribReferenceCityId: referenceId, revision: revision + 1,
        ...(previous?.occasions && { occasions: previous.occasions }),
      };
      validateTimeline({ ...next, id: calendarId }, active, at, 422);
      if (initialSetup) {
        const previousMapping = (await transaction.get(city)).data() ?? null;
        if (previousMapping?.calendarId) {
          throw new HijriCalendarAdminError("This city already follows a calendar. Review its mapping before continuing.", 409);
        }
        const nextMapping = { name: cityName, calendarId, revision: (previousMapping?.revision ?? 0) + 1 };
        transaction.create(calendar, next);
        transaction.set(city, nextMapping);
        transaction.create(history.doc(), {
          ...audit, type: "city-mapping", cityId: initialCity.id, previous: previousMapping, next: nextMapping,
        });
      } else {
        transaction.set(calendar, next);
      }
      transaction.create(history.doc(), { ...audit, type: "configuration", previous, next });
      return { success: true, calendarId };
    }

    const authority = { ...previous, id: calendarId };
    const current = resolveForWrite(authority, active, at);
    const sightingRef = sightings.doc(month);
    const existing = snapshot.docs.find((doc) => doc.id === month)?.data();
    const expectedMonth = `${calendarId}:${month}`;
    if (action === "confirm") {
      // Day 29 includes its ending instant. Recheck the preceding instant only
      // when the clock is exactly at that boundary and the intended month changed.
      const window = current.month.id === expectedMonth && current.hijriDay === 29
        ? current : resolveForWrite(authority, active, at - 1);
      const withinWindow = window.month.id === expectedMonth && window.reminders.day29.due
        && at <= window.nextRolloverAt;
      if (!withinWindow || existing) {
        throw new HijriCalendarAdminError("The day-29 window is closed or this month already has a confirmation.", 409);
      }

      const eventId = window.reminders.confirmed.key;
      const event = history.doc(eventId);
      const notifications = db.collection(NOTIFICATION_EVENTS);
      const publicEvent = notifications.doc(`${eventId}:public`);
      const [auditEvent, ...remindersAndPublic] = await Promise.all([
        transaction.get(event),
        ...Object.values(REMINDER).map((trigger) => transaction.get(notifications.doc(`${window.month.id}:${trigger}`))),
        transaction.get(publicEvent),
      ]);
      const publicAnnouncement = remindersAndPublic.pop();
      const reminders = remindersAndPublic;
      if (auditEvent.exists) {
        throw new HijriCalendarAdminError("This month already has a confirmation in its audit history.", 409);
      }
      const next = { hijriYear: window.hijriYear, hijriMonth: window.hijriMonth, day29Date: window.civilDate, confirmedAt: at, confirmedBy: uid };
      transaction.create(sightingRef, next);
      transaction.create(event, { ...audit, type: "confirmation", month, eventId, previous: null, next });
      transaction.create(notifications.doc(eventId), hijriNotificationEvent(authority, window, "confirmed", at, at, { actorUid: uid }));
      if (!publicAnnouncement.exists) {
        transaction.create(publicEvent, hijriPublicAnnouncementEvent(authority, window, at, at, uid));
      }
      for (const reminder of reminders) {
        if (["pending", "processing"].includes(reminder.data()?.status)) {
          transaction.update(reminder.ref, { status: "cancelled", cancelledAt: at, cancelledByEventId: eventId });
        }
      }
      transaction.update(calendar, { revision: revision + 1 });
      return { success: true, eventId };
    }

    if (action !== "correct") throw new HijriCalendarAdminError("Invalid calendar action.");
    if (!existing || (current.month.id === expectedMonth && current.hijriDay === 29) || at <= existing.confirmedAt) {
      throw new HijriCalendarAdminError("Select a confirmed month whose day-29 window has ended.", 409);
    }

    // Revoking a sighting shifts the timeline. Refuse a correction that would
    // invalidate a later recorded sighting so an administrator can review it first.
    validateTimeline(authority, active.filter((sighting) =>
      sighting.hijriYear !== existing.hijriYear || sighting.hijriMonth !== existing.hijriMonth), at, 409);
    transaction.delete(sightingRef);
    transaction.create(history.doc(), { ...audit, type: "correction", month, previous: existing, next: null });
    transaction.update(calendar, { revision: revision + 1 });
    return { success: true };
  });
}

async function configureOccasion(db, { calendarId, revision, occasionId, settings, reason }, uid, clock) {
  if (!validId(calendarId) || !Number.isSafeInteger(revision) || revision < 1) {
    throw new HijriCalendarAdminError("Invalid calendar authority or revision.");
  }
  let next;
  try {
    next = islamicOccasionConfig(ISLAMIC_OCCASIONS.find(({ id }) => id === occasionId), settings);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw new HijriCalendarAdminError(error.message);
  }
  const explanation = requiredText(reason, "reason");
  const ref = db.collection(CALENDARS).doc(calendarId);
  return db.runTransaction(async (transaction) => {
    const calendar = (await transaction.get(ref)).data();
    if (!calendar) throw new HijriCalendarAdminError("Calendar authority not found.", 404);
    if (calendar.revision !== revision) {
      throw new HijriCalendarAdminError("The calendar changed. Refresh it and review the latest state.", 409);
    }
    const previous = calendar.occasions?.[occasionId] ?? null;
    transaction.update(ref, { occasions: { ...calendar.occasions, [occasionId]: next }, revision: revision + 1 });
    transaction.create(ref.collection("history").doc(), {
      type: "occasion-configuration", at: clock(), uid, reason: explanation, occasionId, previous, next,
    });
    return { success: true };
  });
}

async function mapCity(db, { cityId, cityName, calendarId, revision, reason }, uid, clock) {
  if (!validId(cityId) || (calendarId !== null && !validId(calendarId))
    || !Number.isSafeInteger(revision) || revision < 0) {
    throw new HijriCalendarAdminError("Select a valid city and calendar authority.");
  }
  const name = requiredText(cityName, "city name", 120);
  const explanation = requiredText(reason, "reason");
  const city = db.collection(CITIES).doc(cityId);
  const calendars = db.collection(CALENDARS);

  return db.runTransaction(async (transaction) => {
    const previous = (await transaction.get(city)).data() ?? null;
    if ((previous?.revision ?? 0) !== revision || (previous?.calendarId ?? null) === calendarId) {
      throw new HijriCalendarAdminError("The mapping is unchanged or has been updated. Review the latest mapping.", 409);
    }
    if (calendarId && !(await transaction.get(calendars.doc(calendarId))).exists) {
      throw new HijriCalendarAdminError("Calendar authority not found.", 404);
    }
    if (previous?.calendarId) {
      const previousAuthority = (await transaction.get(calendars.doc(previous.calendarId))).data();
      if (previousAuthority?.maghribReferenceCityId === cityId) {
        throw new HijriCalendarAdminError("Change or clear this authority's Maghrib reference city before remapping it.", 409);
      }
    }
    const next = { name, calendarId, revision: revision + 1 };
    const event = { at: clock(), uid, reason: explanation, type: "city-mapping", cityId, previous, next };
    transaction.set(city, next);
    for (const id of [previous?.calendarId, calendarId].filter(Boolean)) {
      transaction.create(calendars.doc(id).collection("history").doc(), event);
    }
    return { success: true };
  });
}
