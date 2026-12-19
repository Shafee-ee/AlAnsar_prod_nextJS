export const PRAYER_REMINDER_PRAYERS = Object.freeze(["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]);
export const PRAYER_REMINDER_MODES = Object.freeze(["off", "chime", "system", "silent"]);
export const PRAYER_REMINDER_STORAGE_KEY = "alansar-prayer-reminders-v1";
export const PRAYER_REMINDER_HORIZON_DAYS = 7;

export function defaultPrayerReminderPreferences() {
  return { version: 1, prayers: Object.fromEntries(PRAYER_REMINDER_PRAYERS.map((prayer) => [prayer, "off"])) };
}

export function normalizePrayerReminderPreferences(value) {
  const result = defaultPrayerReminderPreferences();
  if (!value || typeof value !== "object" || value.version !== 1 || !value.prayers || typeof value.prayers !== "object") return result;
  for (const prayer of PRAYER_REMINDER_PRAYERS) {
    if (PRAYER_REMINDER_MODES.includes(value.prayers[prayer])) result.prayers[prayer] = value.prayers[prayer];
  }
  return result;
}

export function readPrayerReminderPreferences(storage = globalThis.localStorage) {
  try { return normalizePrayerReminderPreferences(JSON.parse(storage?.getItem(PRAYER_REMINDER_STORAGE_KEY) || "null")); }
  catch { return defaultPrayerReminderPreferences(); }
}

export function writePrayerReminderPreferences(value, storage = globalThis.localStorage) {
  const normalized = normalizePrayerReminderPreferences(value);
  storage?.setItem(PRAYER_REMINDER_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function setPrayerReminderMode(prayer, mode, storage = globalThis.localStorage) {
  if (!PRAYER_REMINDER_PRAYERS.includes(prayer) || !PRAYER_REMINDER_MODES.includes(mode)) throw new Error("Invalid prayer reminder preference.");
  const preferences = readPrayerReminderPreferences(storage);
  preferences.prayers[prayer] = mode;
  return writePrayerReminderPreferences(preferences, storage);
}

function reminderId(prayer, date) {
  const prayerIndex = PRAYER_REMINDER_PRAYERS.indexOf(prayer);
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  // Stable within the seven-day scheduling window, and well inside Android's signed int range.
  return 1_500_000_000 + ((day % 100_000) * PRAYER_REMINDER_PRAYERS.length) + prayerIndex;
}

function localizedPrayer(prayer, language) {
  const labels = {
    en: { Fajr: "Fajr", Dhuhr: "Dhuhr", Asr: "Asr", Maghrib: "Maghrib", Isha: "Isha" },
    kn: { Fajr: "ಫಜ್ರ್", Dhuhr: "ದುಹರ್", Asr: "ಅಸರ್", Maghrib: "ಮಗ್ರಿಬ್", Isha: "ಇಶಾ" },
  };
  return labels[language]?.[prayer] || labels.en[prayer];
}

export function buildPrayerReminderRequests({ records, preferences, now = Date.now(), language = "en", horizonDays = PRAYER_REMINDER_HORIZON_DAYS }) {
  const selected = normalizePrayerReminderPreferences(preferences).prayers;
  const dates = Object.keys(records || {}).sort().slice(0, horizonDays);
  const notifications = [];
  for (const date of dates) {
    const data = records[date];
    if (!data || data.date !== date || !data.timeZone) continue;
    for (const prayer of PRAYER_REMINDER_PRAYERS) {
      const mode = selected[prayer];
      if (mode === "off") continue;
      const at = Number(data.occurrenceEpochs?.[prayer]);
      const occurrenceDate = data.occurrenceDates?.[prayer];
      if (!Number.isFinite(at) || at <= now || typeof occurrenceDate !== "string") continue;
      const label = localizedPrayer(prayer, language);
      const time = new Intl.DateTimeFormat(language === "kn" ? "kn-IN" : "en-IN", {
        hour: "numeric", minute: "2-digit", timeZone: data.timeZone,
      }).format(new Date(at));
      notifications.push({
        id: reminderId(prayer, occurrenceDate),
        title: language === "kn" ? `${label} ಸಮಯ` : `${label} prayer time`,
        body: language === "kn" ? `ನಮಾಝ್ ಸಮಯ ${time}` : `Prayer time is ${time}`,
        schedule: { at: new Date(at), allowWhileIdle: true },
        channelId: mode === "silent" ? "alansar-prayer-silent-v1" : mode === "chime" ? "alansar-prayer-chime-v1" : "default",
        extra: { alansarKind: "prayer-reminder", prayer, date: occurrenceDate, mode, timeZone: data.timeZone },
        isExactNotification: true,
      });
    }
  }
  return notifications.sort((left, right) => left.schedule.at.getTime() - right.schedule.at.getTime());
}
