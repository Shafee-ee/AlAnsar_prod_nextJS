import { shiftDate, zonedDateTimeToEpoch } from "../prayer/prayerLogic.js";

export const DEVOTIONAL_REMINDER_STORAGE_KEY = "alansar-devotional-reminders-v1";
export const DEVOTIONAL_REMINDER_ID_BASE = 1_400_000_000;
export const DEVOTIONAL_REMINDER_ID_RANGE = 80_000_000;
export const DEVOTIONAL_REMINDER_HORIZON_DAYS = 30;
export const DEVOTIONAL_PRAYERS = Object.freeze(["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]);

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function cleanText(value, max = 180) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }

export function normalizeDevotionalReminder(value) {
  if (!value || typeof value !== "object" || typeof value.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(value.id)
    || typeof value.contentId !== "string" || !value.contentId || !["once", "daily", "weekly"].includes(value.frequency)
    || !["clock", "prayer"].includes(value.kind)) return null;
  const base = { id: value.id, contentId: value.contentId, headingEn: cleanText(value.headingEn) || "Devotional", headingKn: cleanText(value.headingKn) || cleanText(value.headingEn) || "ಪ್ರಾರ್ಥನೆ", frequency: value.frequency, kind: value.kind, enabled: value.enabled !== false, createdAt: Number(value.createdAt) || 0 };
  if (value.frequency === "once" && !validDate(value.date)) return null;
  if (value.frequency === "weekly" && (!Number.isInteger(value.weekday) || value.weekday < 0 || value.weekday > 6)) return null;
  if (value.kind === "clock") {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time || "")) return null;
    return { ...base, time: value.time, ...(value.frequency === "once" ? { date: value.date } : {}), ...(value.frequency === "weekly" ? { weekday: value.weekday } : {}) };
  }
  if (!DEVOTIONAL_PRAYERS.includes(value.prayer) || !Number.isInteger(value.offsetMinutes) || value.offsetMinutes < -120 || value.offsetMinutes > 120) return null;
  return { ...base, prayer: value.prayer, offsetMinutes: value.offsetMinutes, ...(value.frequency === "once" ? { date: value.date } : {}), ...(value.frequency === "weekly" ? { weekday: value.weekday } : {}) };
}

export function normalizeDevotionalReminderState(value) {
  const reminders = Array.isArray(value?.reminders) ? value.reminders.map(normalizeDevotionalReminder).filter(Boolean) : [];
  return { version: 1, reminders: [...new Map(reminders.map((reminder) => [reminder.id, reminder])).values()] };
}

export function readDevotionalReminders(storage = globalThis.localStorage) {
  try { return normalizeDevotionalReminderState(JSON.parse(storage?.getItem(DEVOTIONAL_REMINDER_STORAGE_KEY) || "null")); }
  catch { return { version: 1, reminders: [] }; }
}

export function writeDevotionalReminders(state, storage = globalThis.localStorage) {
  const normalized = normalizeDevotionalReminderState(state);
  try { storage?.setItem(DEVOTIONAL_REMINDER_STORAGE_KEY, JSON.stringify(normalized)); return normalized; }
  catch { return null; }
}

export function upsertDevotionalReminder(state, reminder) {
  const normalized = normalizeDevotionalReminder(reminder);
  if (!normalized) throw new Error("Reminder details are invalid.");
  const current = normalizeDevotionalReminderState(state);
  return { ...current, reminders: current.reminders.some((item) => item.id === normalized.id)
    ? current.reminders.map((item) => item.id === normalized.id ? normalized : item)
    : [...current.reminders, normalized] };
}

export function deleteDevotionalReminder(state, id) {
  const current = normalizeDevotionalReminderState(state);
  return { ...current, reminders: current.reminders.filter((reminder) => reminder.id !== id) };
}

export function setDevotionalReminderEnabled(state, id, enabled) {
  if (typeof enabled !== "boolean") return normalizeDevotionalReminderState(state);
  const current = normalizeDevotionalReminderState(state);
  return { ...current, reminders: current.reminders.map((reminder) => reminder.id === id ? { ...reminder, enabled } : reminder) };
}

export function localDevotionalDateKey(date = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function hashReminderKey(value) {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) hash = Math.imul(hash ^ value.charCodeAt(index), 16_777_619) >>> 0;
  return hash;
}

export function devotionalReminderNotificationId(reminderId, occurrenceDate) {
  return DEVOTIONAL_REMINDER_ID_BASE + (hashReminderKey(`${reminderId}:${occurrenceDate}`) % DEVOTIONAL_REMINDER_ID_RANGE);
}

function weekdayFor(date) { return new Date(`${date}T12:00:00.000Z`).getUTCDay(); }

export function reminderOccurrenceDates(reminderValue, startDate, days = DEVOTIONAL_REMINDER_HORIZON_DAYS) {
  const reminder = normalizeDevotionalReminder(reminderValue);
  if (!reminder || !validDate(startDate) || !Number.isInteger(days) || days < 1) return [];
  if (reminder.frequency === "once") return reminder.date >= startDate ? [reminder.date] : [];
  const result = [];
  for (let offset = 0; offset < days; offset += 1) {
    const date = shiftDate(startDate, offset);
    if (reminder.frequency === "daily" || weekdayFor(date) === reminder.weekday) result.push(date);
  }
  return result;
}

export function buildDevotionalReminderRequests({ reminders, now = Date.now(), timeZone, prayerTimeZone = timeZone, language = "en", prayerRecords = {}, horizonDays = DEVOTIONAL_REMINDER_HORIZON_DAYS }) {
  if (!timeZone) return [];
  const requests = [];
  for (const reminder of normalizeDevotionalReminderState({ reminders }).reminders) {
    if (!reminder.enabled) continue;
    const reminderZone = reminder.kind === "prayer" ? prayerTimeZone : timeZone;
    if (reminder.kind === "clock" && reminder.frequency !== "once") {
      const [hour, minute] = reminder.time.split(":").map(Number);
      const interval = reminder.frequency === "daily"
        ? { hour, minute }
        : { hour, minute, weekday: reminder.weekday + 1 };
      requests.push({
        id: devotionalReminderNotificationId(reminder.id, `repeating:${reminder.frequency}:${reminder.weekday ?? ""}`),
        title: language === "kn" ? reminder.headingKn : reminder.headingEn,
        body: language === "kn" ? "ಸ್ಮರಿಸುವ ಸಮಯ" : "Time for remembrance",
        schedule: { on: interval, allowWhileIdle: true },
        extra: { alansarKind: "devotional-reminder", reminderId: reminder.id, contentId: reminder.contentId, frequency: reminder.frequency, timeZone: reminderZone },
        isExactNotification: true,
      });
      continue;
    }
    const reminderStartDate = localDevotionalDateKey(new Date(now), reminderZone);
    const dates = reminderOccurrenceDates(reminder, reminderStartDate, horizonDays);
    for (const date of dates) {
      let at;
      let scheduledDate = date;
      if (reminder.kind === "clock") at = zonedDateTimeToEpoch(date, reminder.time, timeZone);
      else {
        const record = prayerRecords[date];
        at = Number(record?.occurrenceEpochs?.[reminder.prayer]) + reminder.offsetMinutes * 60_000;
        scheduledDate = record?.occurrenceDates?.[reminder.prayer] || date;
        if (!Number.isFinite(at)) continue;
      }
      if (!Number.isSafeInteger(at) || at <= now) continue;
      const title = language === "kn" ? reminder.headingKn : reminder.headingEn;
      requests.push({
        id: devotionalReminderNotificationId(reminder.id, date),
        title,
        body: language === "kn" ? "ಸ್ಮರಿಸುವ ಸಮಯ" : "Time for remembrance",
        schedule: { at: new Date(at), allowWhileIdle: true },
        extra: { alansarKind: "devotional-reminder", reminderId: reminder.id, contentId: reminder.contentId, occurrenceDate: scheduledDate, timeZone: reminderZone },
        isExactNotification: true,
      });
    }
  }
  return requests.sort((left, right) => left.schedule.at.getTime() - right.schedule.at.getTime());
}

function isOwnedNotification(item) {
  return item?.extra?.alansarKind === "devotional-reminder"
    && Number.isSafeInteger(Number(item.id))
    && Number(item.id) >= DEVOTIONAL_REMINDER_ID_BASE
    && Number(item.id) < DEVOTIONAL_REMINDER_ID_BASE + DEVOTIONAL_REMINDER_ID_RANGE;
}

function notificationAt(item) {
  const value = item?.schedule?.at;
  return value instanceof Date ? value.getTime() : typeof value === "number" ? value : Date.parse(value);
}

function scheduleSignature(schedule) {
  return JSON.stringify({
    at: schedule?.at ? notificationAt({ schedule }) : null,
    on: schedule?.on || null,
    every: schedule?.every || null,
    count: schedule?.count || null,
    repeats: schedule?.repeats || false,
    allowWhileIdle: schedule?.allowWhileIdle || false,
  });
}

function sameNotification(existing, desired) {
  return isOwnedNotification(existing)
    && Number(existing.id) === Number(desired.id)
    && scheduleSignature(existing.schedule) === scheduleSignature(desired.schedule)
    && existing.title === desired.title
    && existing.body === desired.body
    && (existing.isExactNotification === undefined || Boolean(existing.isExactNotification) === Boolean(desired.isExactNotification))
    && JSON.stringify(existing.extra || {}) === JSON.stringify(desired.extra || {});
}

export async function reconcileDevotionalReminderSchedules(plugin, requests, preserveReminderIds = [], platform = "android") {
  const exactStatus = platform === "android" && requests.length && typeof plugin.checkExactNotificationSetting === "function"
    ? await plugin.checkExactNotificationSetting().catch(() => ({ exact_alarm: "unavailable" }))
    : { exact_alarm: "granted" };
  const exactGranted = exactStatus.exact_alarm === "granted";
  const planned = requests.map((item) => ({ ...item, isExactNotification: exactGranted }));
  const desired = new Map(planned.map((item) => [Number(item.id), item]));
  const permission = await plugin.checkPermissions();
  const pendingResult = await plugin.getPending();
  let pending = (pendingResult.notifications || []).filter(isOwnedNotification);
  const pendingById = new Map(pending.map((item) => [Number(item.id), item]));
  const missing = [...desired.values()].filter((item) => !sameNotification(pendingById.get(Number(item.id)), item));
  if (missing.length && permission.display === "granted") {
    try { await plugin.schedule({ notifications: missing }); }
    catch { /* Re-read and report the resulting schedule below. */ }
  }
  const after = await plugin.getPending();
  pending = (after.notifications || []).filter(isOwnedNotification);
  const afterById = new Map(pending.map((item) => [Number(item.id), item]));
  const scheduledIds = [...desired.values()].filter((item) => sameNotification(afterById.get(Number(item.id)), item)).map(({ id }) => Number(id));
  const preserve = new Set(preserveReminderIds);
  const stale = pending.filter((item) => !preserve.has(item.extra?.reminderId) && !sameNotification(desired.get(Number(item.id)), item));
  if (stale.length) {
    try { await plugin.cancel({ notifications: stale.map(({ id }) => ({ id: Number(id) })) }); }
    catch { return { permission: permission.display, scheduledIds, warning: "cancel-failed" }; }
  }
  if (permission.display !== "granted" && desired.size > scheduledIds.length) return { permission: permission.display, scheduledIds, warning: "permission-denied" };
  if (scheduledIds.length !== desired.size) return { permission: permission.display, scheduledIds, warning: "partial" };
  return { permission: permission.display, scheduledIds, warning: exactGranted ? null : "inexact" };
}

export function setDevotionalDailyTarget(preferences, contentId, target) {
  if (typeof contentId !== "string" || !contentId || (target !== null && (!Number.isSafeInteger(target) || target < 1))) return preferences || { version: 1, dailyTargetsById: {} };
  const current = preferences?.dailyTargetsById && typeof preferences.dailyTargetsById === "object" ? preferences.dailyTargetsById : {};
  const dailyTargetsById = { ...current };
  if (target === null) delete dailyTargetsById[contentId];
  else dailyTargetsById[contentId] = target;
  return { version: 1, dailyTargetsById };
}

export function normalizeDevotionalRoutinePreferences(value) {
  const source = value?.dailyTargetsById && typeof value.dailyTargetsById === "object" && !Array.isArray(value.dailyTargetsById) ? value.dailyTargetsById : {};
  const dailyTargetsById = Object.fromEntries(Object.entries(source).filter(([id, target]) => typeof id === "string" && id && Number.isSafeInteger(target) && target > 0));
  return { version: 1, dailyTargetsById };
}

export function buildDevotionalRoutineEntries({ entries = [], reminders = [], progressById = {}, dailyTargetsById = {}, todayKey }) {
  const ids = new Set([
    ...normalizeDevotionalReminderState({ reminders }).reminders.filter((reminder) => reminder.enabled && (reminder.frequency !== "once" || reminder.date >= todayKey)).map((reminder) => reminder.contentId),
    ...Object.keys(dailyTargetsById || {}),
    ...Object.entries(progressById || {}).filter(([, progress]) => Number(progress?.dailyCounts?.[todayKey]) > 0).map(([contentId]) => contentId),
  ]);
  return entries.filter((entry) => ids.has(entry.contentId));
}
