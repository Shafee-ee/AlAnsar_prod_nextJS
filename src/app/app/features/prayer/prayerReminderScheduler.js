import { buildPrayerReminderRequests } from "./prayerReminderPreferences.js";

const OWNED_REMINDER = (notification) => notification.extra?.alansarKind === "prayer-reminder";

export async function cancelOwnedPrayerReminders(plugin) {
  const pending = await plugin.getPending();
  const owned = (pending.notifications || []).filter(OWNED_REMINDER);
  if (owned.length) await plugin.cancel({ notifications: owned.map(({ id }) => ({ id })) });
  return owned.length;
}

export async function replacePrayerReminderSchedules(plugin, { records, preferences, now, language, platform = "android" }) {
  const permission = await plugin.checkPermissions();
  await cancelOwnedPrayerReminders(plugin);
  if (permission.display !== "granted") return { scheduled: 0, warning: "permission-denied" };

  if (platform === "android") {
    await Promise.all([
      plugin.createChannel({
        id: "alansar-prayer-chime-v1", name: "Prayer reminders / ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು · Gentle chime / ಮೃದುವಾದ ಗಂಟೆ",
        description: "AlAnsar gentle chime / ಅಲ್-ಅನ್ಸಾರ್ ಮೃದುವಾದ ಗಂಟೆ ಧ್ವನಿ", sound: "gentle_chime", importance: 3, vibration: false,
      }),
      plugin.createChannel({
        id: "alansar-prayer-silent-v1", name: "Prayer reminders / ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು · Silent / ಧ್ವನಿಯಿಲ್ಲದೆ",
        description: "Silent prayer reminders / ಧ್ವನಿಯಿಲ್ಲದ ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು", sound: "prayer_silence", importance: 3, vibration: false,
      }),
    ]);
  }

  const exactStatus = platform === "android"
    ? await plugin.checkExactNotificationSetting().catch(() => ({ exact_alarm: "denied" }))
    : { exact_alarm: "granted" };
  const notifications = buildPrayerReminderRequests({ records, preferences, now, language })
    .map((notification) => ({ ...notification, isExactNotification: exactStatus.exact_alarm === "granted" }));
  if (!notifications.length) return { scheduled: 0, warning: exactStatus.exact_alarm === "granted" ? null : "inexact" };
  const result = await plugin.schedule({ notifications });
  return { scheduled: result.notifications.length, warning: result.warning ? "inexact" : exactStatus.exact_alarm === "granted" ? null : "inexact" };
}
