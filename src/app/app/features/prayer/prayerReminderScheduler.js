import { buildPrayerReminderRequests, PRAYER_REMINDER_PRAYERS, normalizePrayerReminderPreferences } from "./prayerReminderPreferences.js";

const OWNED_REMINDER = (notification) => notification?.extra?.alansarKind === "prayer-reminder";

function notificationAt(notification) {
  const value = notification?.schedule?.at;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  return Date.parse(value);
}

function sameNotification(existing, next) {
  return OWNED_REMINDER(existing)
    && Number(existing.id) === Number(next.id)
    && notificationAt(existing) === notificationAt(next)
    && existing.title === next.title
    && existing.body === next.body
    && (existing.channelId || "") === (next.channelId || "")
    && (existing.sound || "") === (next.sound || "")
    && existing.extra?.alansarKind === next.extra?.alansarKind
    && existing.extra?.prayer === next.extra?.prayer
    && existing.extra?.date === next.extra?.date
    && existing.extra?.mode === next.extra?.mode
    && existing.extra?.selectedSound === next.extra?.selectedSound
    && existing.extra?.timeZone === next.extra?.timeZone
    && (existing.isExactNotification === undefined || Boolean(existing.isExactNotification) === Boolean(next.isExactNotification))
    && (existing.extra?.timingConfigKey || null) === (next.extra?.timingConfigKey || null);
}

async function getOwnedPending(plugin) {
  const pending = await plugin.getPending();
  return (pending.notifications || []).filter(OWNED_REMINDER);
}

export async function cancelOwnedPrayerReminders(plugin, predicate = () => true) {
  const owned = await getOwnedPending(plugin);
  const selected = owned.filter(predicate);
  if (selected.length) await plugin.cancel({ notifications: selected.map(({ id }) => ({ id })) });
  return selected.length;
}

export async function cancelObsoletePrayerReminders(plugin, preferences, { timingConfigKey = null, cancelUnknownConfig = false } = {}) {
  const normalized = normalizePrayerReminderPreferences(preferences);
  return cancelOwnedPrayerReminders(plugin, (notification) => {
    const prayer = notification.extra?.prayer;
    if (!PRAYER_REMINDER_PRAYERS.includes(prayer)) return false;
    const nextMode = normalized.prayers[prayer];
    if (nextMode === "off" || notification.extra?.mode !== nextMode) return true;
    if (nextMode === "chime" && notification.extra?.selectedSound !== normalized.selectedSound) return true;
    const scheduledConfigKey = notification.extra?.timingConfigKey;
    if (timingConfigKey && scheduledConfigKey && scheduledConfigKey !== timingConfigKey) return true;
    return Boolean(timingConfigKey && cancelUnknownConfig && !scheduledConfigKey);
  });
}

function requestChannels(notifications) {
  const channels = new Map();
  for (const notification of notifications) {
    if (!notification.channelId || notification.channelId === "default") continue;
    const sound = notification.channelId === "alansar-prayer-azaan-v1" ? "azaan_29s"
      : notification.channelId === "alansar-prayer-gentle-v2" ? "gentle_chime"
      : notification.channelId === "alansar-prayer-traditional-v1" ? "traditional_chime"
        : notification.channelId === "alansar-prayer-silent-v2" ? "prayer_silence" : null;
    if (!sound) continue;
    const names = {
      "alansar-prayer-azaan-v1": ["Prayer reminders / ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು · Azaan / ಅಝಾನ್", "AlAnsar Azaan notification / ಅಲ್-ಅನ್ಸಾರ್ ಅಝಾನ್ ಅಧಿಸೂಚನೆ ಧ್ವನಿ"],
      "alansar-prayer-gentle-v2": ["Prayer reminders / ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು · Gentle chime / ಮೃದುವಾದ ಗಂಟೆ", "AlAnsar gentle chime / ಅಲ್-ಅನ್ಸಾರ್ ಮೃದುವಾದ ಗಂಟೆ ಧ್ವನಿ"],
      "alansar-prayer-traditional-v1": ["Prayer reminders / ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು · Traditional chime / ಸಾಂಪ್ರದಾಯಿಕ ಗಂಟೆ", "AlAnsar traditional chime / ಅಲ್-ಅನ್ಸಾರ್ ಸಾಂಪ್ರದಾಯಿಕ ಗಂಟೆ ಧ್ವನಿ"],
      "alansar-prayer-silent-v2": ["Prayer reminders / ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು · Silent / ಧ್ವನಿಯಿಲ್ಲದೆ", "Silent prayer reminders / ಧ್ವನಿಯಿಲ್ಲದ ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು"],
    }[notification.channelId];
    channels.set(notification.channelId, { id: notification.channelId, name: names[0], description: names[1], sound, importance: 3, vibration: false });
  }
  return [...channels.values()];
}

async function restorePreviousSchedules(plugin, previous, desiredIds, exactAlarmGranted) {
  const previousIds = new Set(previous.map(({ id }) => Number(id)));
  const desiredIdSet = new Set(desiredIds.map(Number));
  const currentlyOwned = await getOwnedPending(plugin);
  const additions = currentlyOwned.filter(({ id }) => desiredIdSet.has(Number(id)) && !previousIds.has(Number(id)));
  if (additions.length) await plugin.cancel({ notifications: additions.map(({ id }) => ({ id })) });
  if (previous.length) {
    const restored = await plugin.schedule({ notifications: previous.map((notification) => ({ ...notification, isExactNotification: exactAlarmGranted })) });
    const restoredIds = new Set((restored?.notifications || []).map(({ id }) => Number(id)));
    if (previous.some(({ id }) => !restoredIds.has(Number(id)))) throw new Error("Previous schedules could not be fully restored.");
  }
}

export async function replacePrayerReminderSchedules(plugin, { records, preferences, now, language, platform = "android", timingConfigKey = null }) {
  const permission = await plugin.checkPermissions();
  if (permission.display !== "granted") return { scheduled: 0, warning: "permission-denied" };

  const notifications = buildPrayerReminderRequests({ records, preferences, now, language, platform, timingConfigKey });
  const exactStatus = platform === "android"
    ? await plugin.checkExactNotificationSetting().catch(() => ({ exact_alarm: "denied" }))
    : { exact_alarm: "granted" };
  const exactAlarmGranted = exactStatus.exact_alarm === "granted";
  const planned = notifications.map((notification) => ({ ...notification, isExactNotification: exactAlarmGranted }));
  const previous = await getOwnedPending(plugin);
  const previousById = new Map(previous.map((notification) => [Number(notification.id), notification]));
  const desiredIds = new Set(planned.map(({ id }) => Number(id)));
  const changed = planned.filter((notification) => !sameNotification(previousById.get(Number(notification.id)), notification));

  try {
    if (platform === "android") {
      const channels = requestChannels(changed);
      await Promise.all(channels.map((channel) => plugin.createChannel(channel)));
    }
  } catch {
    return { scheduled: 0, warning: "schedule-failed-preserved" };
  }

  if (changed.length) {
    try {
      const result = await plugin.schedule({ notifications: changed });
      const scheduledIds = new Set((result?.notifications || []).map(({ id }) => Number(id)));
      if (changed.some(({ id }) => !scheduledIds.has(Number(id)))) throw new Error("Partial prayer schedule result.");
    } catch {
      try {
        await restorePreviousSchedules(plugin, previous, changed.map(({ id }) => id), exactAlarmGranted);
        return { scheduled: previous.length, warning: exactAlarmGranted ? "schedule-failed-preserved" : "schedule-failed-preserved-inexact" };
      } catch {
        return { scheduled: 0, warning: "schedule-recovery-failed" };
      }
    }
  }

  const stale = previous.filter(({ id }) => !desiredIds.has(Number(id)));
  if (stale.length) {
    try {
      await plugin.cancel({ notifications: stale.map(({ id }) => ({ id })) });
      const remaining = await getOwnedPending(plugin);
      if (stale.some(({ id }) => remaining.some((item) => Number(item.id) === Number(id)))) throw new Error("Stale prayer reminders remain pending.");
    } catch {
      try {
        await restorePreviousSchedules(plugin, previous, planned.map(({ id }) => id), exactAlarmGranted);
        return { scheduled: previous.length, warning: exactAlarmGranted ? "schedule-failed-preserved" : "schedule-failed-preserved-inexact" };
      } catch {
        return { scheduled: 0, warning: "schedule-recovery-failed" };
      }
    }
  }
  return { scheduled: planned.length, warning: exactAlarmGranted ? null : "inexact" };
}

export function createPrayerReminderMutationQueue(plugin) {
  let queue = Promise.resolve();
  const enqueue = (operation) => {
    const result = queue.then(operation, operation);
    queue = result.then(() => undefined, () => undefined);
    return result;
  };
  return {
    reconcile: (options) => enqueue(() => replacePrayerReminderSchedules(plugin, options)),
    cancel: () => enqueue(() => cancelOwnedPrayerReminders(plugin)),
    prune: (preferences, options) => enqueue(() => cancelObsoletePrayerReminders(plugin, preferences, options)),
  };
}
