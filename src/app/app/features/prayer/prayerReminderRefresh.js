import { PRAYER_REMINDER_PRAYERS } from "./prayerReminderPreferences.js";

function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export async function resolvePrayerReminderTimingRecords({ dates, preferences, fetchTiming }) {
  const activePrayers = PRAYER_REMINDER_PRAYERS.filter((prayer) => preferences.prayers[prayer] !== "off");
  const results = await Promise.allSettled(dates.map((date) => fetchTiming(date)));
  const records = {};
  const failures = [];
  for (let index = 0; index < dates.length; index += 1) {
    const date = dates[index];
    const result = results[index];
    if (result.status === "rejected") {
      failures.push({ date, reason: result.reason?.message || "timing-unavailable" });
      continue;
    }
    const record = result.value;
    let valid = Boolean(record && record.date === date && record.occurrenceEpochs && record.occurrenceDates);
    if (valid) {
      try { new Intl.DateTimeFormat("en", { timeZone: record.timeZone }).format(0); }
      catch { valid = false; }
    }
    if (valid) {
      valid = activePrayers.every((prayer) => Number.isFinite(Number(record.occurrenceEpochs[prayer]))
        && isCalendarDate(record.occurrenceDates[prayer]));
    }
    if (!valid) failures.push({ date, reason: "invalid-timing-record" });
    else records[date] = record;
  }
  if (failures.length) return { ok: false, records, failures };
  return { ok: true, records, failures: [] };
}

export function prayerTimingConfigurationKey({ location, method, school, offsets }) {
  return JSON.stringify({
    location: {
      id: location?.id || "",
      source: location?.source || "",
      latitude: Number(location?.latitude ?? location?.lat) || 0,
      longitude: Number(location?.longitude ?? location?.lng) || 0,
      timeZone: location?.timeZone || "",
    },
    method,
    school,
    offsets,
  });
}

export async function refreshPrayerReminderSchedules({ dates, preferences, fetchTiming, timingConfigKey, lastSuccessfulTimingConfigKey = null, now, language, cancelAll, prune, reconcile }) {
  const enabled = PRAYER_REMINDER_PRAYERS.some((prayer) => preferences.prayers[prayer] !== "off");
  if (!enabled) {
    await cancelAll();
    return { scheduled: 0, warning: "disabled" };
  }

  try { await prune(preferences); }
  catch { return { scheduled: 0, warning: "schedule-recovery-failed" }; }

  const resolved = await resolvePrayerReminderTimingRecords({ dates, preferences, fetchTiming });
  if (!resolved.ok) {
    try {
      const configurationWasChanged = lastSuccessfulTimingConfigKey != null && lastSuccessfulTimingConfigKey !== timingConfigKey;
      await prune(preferences, { timingConfigKey, cancelUnknownConfig: configurationWasChanged });
    } catch { return { scheduled: 0, warning: "schedule-recovery-failed", failures: resolved.failures }; }
    return { scheduled: 0, warning: "timing-unavailable", failures: resolved.failures };
  }

  let result;
  try {
    result = await reconcile({ records: resolved.records, preferences, now, language, timingConfigKey });
  } catch {
    result = { scheduled: 0, warning: "schedule-failed-preserved" };
  }
  if (result.warning && result.warning !== "inexact" && lastSuccessfulTimingConfigKey !== timingConfigKey && result.warning !== "schedule-recovery-failed") {
    try { await prune(preferences, { timingConfigKey, cancelUnknownConfig: lastSuccessfulTimingConfigKey != null }); }
    catch { return { scheduled: 0, warning: "schedule-recovery-failed" }; }
  }
  return result;
}
