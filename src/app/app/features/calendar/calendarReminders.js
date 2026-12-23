import { shiftDate, zonedDateTimeToEpoch } from "../prayer/prayerLogic.js";

export const CALENDAR_REMINDER_STORAGE_KEY = "alansar-calendar-reminders-v1";
export const CALENDAR_REMINDER_ID_BASE = 1_700_000_000;
export const CALENDAR_REMINDER_ID_RANGE = 300_000_000;
export const FASTING_REMINDER_OPTIONS = Object.freeze(["evening", "before", "both"]);

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
function cleanText(value, max = Infinity) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }

export function normalizeCalendarReminder(value) {
  if (!value || typeof value !== "object" || typeof value.id !== "string" || !value.id || !validDate(value.date) || !["personal", "fasting"].includes(value.type)) return null;
  const notificationIds = Array.isArray(value.notificationIds) ? value.notificationIds.filter((id) => Number.isSafeInteger(id) && id >= CALENDAR_REMINDER_ID_BASE && id < CALENDAR_REMINDER_ID_BASE + CALENDAR_REMINDER_ID_RANGE) : [];
  if (value.type === "personal") {
    const title = cleanText(value.title);
    if (!title || !/^\d{2}:\d{2}$/.test(value.time || "")) return null;
    return { id: value.id, type: "personal", date: value.date, time: value.time, title, notes: cleanText(value.notes, 500), timeZone: cleanText(value.timeZone, 80), notificationIds: notificationIds.slice(0, 1), scheduledNotificationIds: Array.isArray(value.scheduledNotificationIds) ? value.scheduledNotificationIds.filter((id) => notificationIds.includes(id)).slice(0, 1) : [], scheduleStatus: cleanText(value.scheduleStatus, 40), createdAt: Number(value.createdAt) || 0 };
  }
  if (!FASTING_REMINDER_OPTIONS.includes(value.notificationOption) || !value.location?.id || !value.location?.timeZone) return null;
  const hijri = value.hijri && Number.isInteger(value.hijri.year) && Number.isInteger(value.hijri.month) && Number.isInteger(value.hijri.day) ? { year: value.hijri.year, month: value.hijri.month, day: value.hijri.day, label: cleanText(value.hijri.label, 80) } : null;
  const cutoff = value.cutoff && Number.isSafeInteger(value.cutoff.at) ? { at: value.cutoff.at, time: cleanText(value.cutoff.time, 8), date: cleanText(value.cutoff.date, 10) } : null;
  return { id: value.id, type: "fasting", date: value.date, hijri, location: { id: value.location.id, name: cleanText(value.location.name, 80), timeZone: value.location.timeZone }, cutoff, notificationOption: value.notificationOption, notificationIds: notificationIds.slice(0, 2), scheduledNotificationIds: Array.isArray(value.scheduledNotificationIds) ? value.scheduledNotificationIds.filter((id) => notificationIds.includes(id)).slice(0, 2) : [], scheduleStatus: cleanText(value.scheduleStatus, 40), createdAt: Number(value.createdAt) || 0 };
}

export function normalizeCalendarReminderState(value) {
  const reminders = Array.isArray(value?.reminders) ? value.reminders.map(normalizeCalendarReminder).filter(Boolean) : [];
  return { version: 1, reminders };
}

export function readCalendarReminders(storage = globalThis.localStorage) {
  try { return normalizeCalendarReminderState(JSON.parse(storage?.getItem(CALENDAR_REMINDER_STORAGE_KEY) || "null")); }
  catch { return { version: 1, reminders: [] }; }
}

export function writeCalendarReminders(state, storage = globalThis.localStorage) {
  const normalized = normalizeCalendarReminderState(state);
  try { storage?.setItem(CALENDAR_REMINDER_STORAGE_KEY, JSON.stringify(normalized)); return normalized; }
  catch { return null; }
}

export function remindersForDate(state, date) {
  return normalizeCalendarReminderState(state).reminders.filter((reminder) => reminder.date === date).sort((a, b) => (a.time || "").localeCompare(b.time || "") || a.createdAt - b.createdAt);
}

export function upsertCalendarReminder(state, reminder) {
  const normalized = normalizeCalendarReminder(reminder);
  if (!normalized) throw new Error("Reminder details are invalid.");
  const current = normalizeCalendarReminderState(state);
  const exists = current.reminders.some((item) => item.id === normalized.id);
  return { ...current, reminders: exists ? current.reminders.map((item) => item.id === normalized.id ? normalized : item) : [...current.reminders, normalized] };
}

export function withCalendarReminderScheduleResult(state, reminderId, result) {
  const reminder = normalizeCalendarReminderState(state).reminders.find((item) => item.id === reminderId);
  if (!reminder) return normalizeCalendarReminderState(state);
  return upsertCalendarReminder(state, {
    ...reminder,
    scheduleStatus: result.warning || "scheduled",
    scheduledNotificationIds: (result.scheduledIds || []).filter((id) => reminder.notificationIds.includes(id)),
  });
}

export function deleteCalendarReminder(state, id) {
  const current = normalizeCalendarReminderState(state);
  return { ...current, reminders: current.reminders.filter((reminder) => reminder.id !== id) };
}

export function allocateCalendarNotificationIds(state, reminderId, count) {
  const reminders = normalizeCalendarReminderState(state).reminders;
  const existing = new Set(reminders.filter((reminder) => reminder.id !== reminderId).flatMap((reminder) => reminder.notificationIds));
  const previous = reminders.find((reminder) => reminder.id === reminderId)?.notificationIds || [];
  for (const id of previous) existing.add(id);
  const result = previous.slice(0, count);
  let candidate = CALENDAR_REMINDER_ID_BASE;
  while (result.length < count && candidate < CALENDAR_REMINDER_ID_BASE + CALENDAR_REMINDER_ID_RANGE) {
    if (!existing.has(candidate) && !result.includes(candidate)) result.push(candidate);
    candidate += 1;
  }
  if (result.length < count) throw new Error("No notification identifiers are available.");
  return result;
}

export function localNotificationEpoch(date, time, timeZone) {
  if (!validDate(date) || !/^\d{2}:\d{2}$/.test(time || "") || !timeZone) return null;
  try { return zonedDateTimeToEpoch(date, time, timeZone); } catch { return null; }
}

export function buildCalendarReminderRequests(reminderValue, now = Date.now(), language = "en") {
  const reminder = normalizeCalendarReminder(reminderValue);
  if (!reminder) return [];
  if (reminder.type === "personal") {
    const at = localNotificationEpoch(reminder.date, reminder.time, reminder.timeZone);
    return Number.isSafeInteger(at) && at > now ? [{ id: reminder.notificationIds[0], title: reminder.title, body: reminder.notes || reminder.title, schedule: { at: new Date(at), allowWhileIdle: true }, extra: { alansarKind: "calendar-reminder", reminderId: reminder.id, notificationKind: "personal", timeZone: reminder.timeZone } }] : [];
  }

  const requested = reminder.notificationOption === "both" ? ["evening", "before"] : [reminder.notificationOption];
  const result = [];
  for (const kind of requested) {
    let at;
    let title;
    let body;
    if (kind === "evening") {
      at = localNotificationEpoch(shiftDate(reminder.date, -1), "20:00", reminder.location.timeZone);
      title = language === "kn" ? "ಉಪವಾಸದ ಜ್ಞಾಪನೆ" : "Fasting reminder";
      body = language === "kn"
        ? `ನೀವು ನಾಳೆ${reminder.hijri?.label ? `, ${reminder.hijri.label}` : ""} ಉಪವಾಸ ಮಾಡಲು ಯೋಜಿಸಿದ್ದೀರಿ.`
        : `You have planned to fast tomorrow${reminder.hijri?.label ? `, ${reminder.hijri.label}` : ""}.`;
    } else {
      if (!reminder.cutoff) continue;
      at = reminder.cutoff.at - 30 * 60_000;
      title = language === "kn" ? "ಸಹರಿಯ ಜ್ಞಾಪನೆ" : "Sehri reminder";
      body = language === "kn"
        ? `ಶಿಫಾರಸು ಮಾಡಿದ ಸಹರಿ ಮುಕ್ತಾಯ ಸಮಯ ${reminder.cutoff.time}. ಇನ್ನೂ 30 ನಿಮಿಷಗಳಿವೆ.`
        : `Your recommended Sehri cutoff is ${reminder.cutoff.time}. You have 30 minutes remaining.`;
    }
    if (Number.isSafeInteger(at) && at > now) {
      const index = reminder.notificationOption === "both" && kind === "before" ? 1 : 0;
      result.push({ id: reminder.notificationIds[index], title, body,
        schedule: { at: new Date(at), allowWhileIdle: true },
        extra: { alansarKind: "calendar-reminder", reminderId: reminder.id, notificationKind: kind, date: reminder.date, timeZone: reminder.location.timeZone, locationId: reminder.location.id } });
    }
  }
  return result;
}

export function personalReminderTimeStatus(date, time, timeZone, now = Date.now()) {
  const at = localNotificationEpoch(date, time, timeZone);
  if (!Number.isSafeInteger(at)) return { valid: false, at: null };
  return { valid: at > now, at };
}

const CALENDAR_OWNED = (notification) => notification?.extra?.alansarKind === "calendar-reminder";
const ownableId = (id) => Number.isSafeInteger(Number(id)) && Number(id) >= CALENDAR_REMINDER_ID_BASE && Number(id) < CALENDAR_REMINDER_ID_BASE + CALENDAR_REMINDER_ID_RANGE;
const scheduledAt = (notification) => notification?.schedule?.at instanceof Date
  ? notification.schedule.at.getTime()
  : typeof notification?.schedule?.at === "number" ? notification.schedule.at : Date.parse(notification?.schedule?.at);

function sameCalendarNotification(existing, desired) {
  return CALENDAR_OWNED(existing)
    && Number(existing.id) === Number(desired.id)
    && scheduledAt(existing) === scheduledAt(desired)
    && existing.title === desired.title
    && existing.body === desired.body
    && JSON.stringify(existing.extra || {}) === JSON.stringify(desired.extra || {});
}

async function pendingCalendarNotifications(plugin) {
  const result = await plugin.getPending();
  return (result.notifications || []).filter((notification) => CALENDAR_OWNED(notification) && ownableId(notification.id));
}

export async function replaceCalendarReminderSchedules(plugin, { previousIds = [], notifications = [], now = Date.now() } = {}) {
  const ownedPreviousIds = [...new Set(previousIds.map(Number).filter(ownableId))];
  const future = notifications.filter((notification) => ownableId(notification.id) && Number.isFinite(scheduledAt(notification)) && scheduledAt(notification) > now);
  const desiredIds = new Set(future.map(({ id }) => Number(id)));
  let pending;
  try { pending = await pendingCalendarNotifications(plugin); }
  catch { return { scheduled: 0, scheduledIds: [], warning: "failed" }; }
  const pendingById = new Map(pending.map((notification) => [Number(notification.id), notification]));
  const permission = await plugin.checkPermissions();
  if (future.length && permission.display !== "granted") {
    const retainedIds = future.filter((notification) => sameCalendarNotification(pendingById.get(Number(notification.id)), notification)).map(({ id }) => Number(id));
    const obsolete = ownedPreviousIds.filter((id) => !retainedIds.includes(id));
    if (obsolete.length) {
      try { await plugin.cancel({ notifications: obsolete.map((id) => ({ id })) }); }
      catch { return { scheduled: retainedIds.length, scheduledIds: retainedIds, warning: "cancel-failed" }; }
    }
    return { scheduled: retainedIds.length, scheduledIds: retainedIds, warning: "permission-denied" };
  }
  const exact = future.length ? await plugin.checkExactNotificationSetting().catch(() => ({ exact_alarm: "unavailable" })) : { exact_alarm: "granted" };
  const planned = future.map((notification) => ({ ...notification, isExactNotification: exact.exact_alarm === "granted" }));
  const missing = planned.filter((notification) => !sameCalendarNotification(pendingById.get(Number(notification.id)), notification));
  let schedulingFailed = false;

  if (missing.length) {
    try { await plugin.schedule({ notifications: missing }); }
    catch { schedulingFailed = true; }
  }

  let afterSchedule;
  try { afterSchedule = await pendingCalendarNotifications(plugin); }
  catch { return { scheduled: 0, scheduledIds: [], warning: "failed" }; }
  const afterById = new Map(afterSchedule.map((notification) => [Number(notification.id), notification]));
  const scheduledIds = planned.filter((notification) => sameCalendarNotification(afterById.get(Number(notification.id)), notification)).map(({ id }) => Number(id));
  const missingIds = planned.filter(({ id }) => !scheduledIds.includes(Number(id))).map(({ id }) => Number(id));

  // Calendar notification IDs occupy a dedicated range. Only clean up IDs previously
  // associated with this reminder, never prayer or other application notifications.
  const obsoleteIds = ownedPreviousIds.filter((id) => !desiredIds.has(id) || missingIds.includes(id));
  if (obsoleteIds.length) {
    try { await plugin.cancel({ notifications: obsoleteIds.map((id) => ({ id })) }); }
    catch { return { scheduled: scheduledIds.length, scheduledIds, warning: "cancel-failed" }; }
  }

  if (!future.length) return { scheduled: 0, scheduledIds: [], warning: "no-future-times" };
  if (missingIds.length || schedulingFailed) return { scheduled: scheduledIds.length, scheduledIds, warning: scheduledIds.length ? "partial" : "failed" };
  return { scheduled: scheduledIds.length, scheduledIds, warning: exact.exact_alarm === "granted" ? null : "inexact" };
}

export async function reconcileCalendarReminderSchedules(plugin, { reminders = [], now = Date.now(), language = "en" } = {}) {
  const results = [];
  for (const reminder of normalizeCalendarReminderState({ reminders }).reminders) {
    const notifications = buildCalendarReminderRequests(reminder, now, language);
    const result = await replaceCalendarReminderSchedules(plugin, { previousIds: reminder.notificationIds, notifications, now });
    results.push({ reminderId: reminder.id, ...result });
  }
  return results;
}
