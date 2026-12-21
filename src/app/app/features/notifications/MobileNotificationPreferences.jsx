"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { CalendarDays, FileText, MessageSquare, Moon, Newspaper, Telescope } from "lucide-react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { useAppLanguage } from "../../AppLanguageContext";
import MobileAccountGate from "../account/MobileAccountGate";
import { mobileAccountCopy } from "../account/mobileAccountCopy";
import { settingsRow } from "../account/MobileSettingsRows";
import { usePersonalContent } from "../account/usePersonalContent";
import { AuthError, AuthStatus, MobileAuthCard, secondaryButton, useAuthAction } from "../auth/MobileAuthUI";
import { mobileAccountPaths } from "../auth/mobileAuthNavigation";
import { useNativePush } from "./NativePushProvider";
import PrayerReminderSettings from "../prayer/PrayerReminderSettings.jsx";

const copy = {
  en: {
    heading: "Notification preferences", description: "Manage optional updates and push notifications for this device.", accountOnly: "Sign in to manage account notifications. Prayer reminders remain saved on this device.",
    qna: "Q&A updates", moonSightings: "Moon-sighting announcements", occasions: "Islamic occasions", staffCalendar: "Staff moon-sighting notices",
    loading: "Loading preferences…", error: "Unable to load preferences.", retry: "Try again",
    saveError: "Unable to save your preference. Try again.",
    native: "Device push notifications", enable: "Enable push", disable: "Turn off push", enabled: "Enabled on this device",
    off: "Off on this device", denied: "Permission denied. Allow notifications in your device settings.",
    unavailable: "Push is unavailable on this device.", pushError: "Unable to update device push. Try again.",
    publicDevice: "Public calendar updates on this device", digipaper: "DigiPaper updates", articles: "Article updates",
  },
  kn: {
    heading: "ಅಧಿಸೂಚನೆ ಆದ್ಯತೆಗಳು", description: "ಈ ಸಾಧನದ ಆಯ್ಕೆಯ ಮಾಹಿತಿ ಮತ್ತು ಪುಶ್ ಅಧಿಸೂಚನೆಗಳನ್ನು ನಿರ್ವಹಿಸಿ.", accountOnly: "ಖಾತೆಯ ಅಧಿಸೂಚನೆಗಳನ್ನು ನಿರ್ವಹಿಸಲು ಸೈನ್ ಇನ್ ಮಾಡಿ. ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು ಈ ಸಾಧನದಲ್ಲೇ ಉಳಿಯುತ್ತವೆ.",
    qna: "ಪ್ರಶ್ನೋತ್ತರ ಮಾಹಿತಿ", moonSightings: "ಚಂದ್ರದರ್ಶನ ಪ್ರಕಟಣೆಗಳು", occasions: "ಇಸ್ಲಾಮಿಕ್ ಸಂದರ್ಭಗಳು", staffCalendar: "ಸಿಬ್ಬಂದಿ ಚಂದ್ರದರ್ಶನ ಅಧಿಸೂಚನೆಗಳು",
    loading: "ಆದ್ಯತೆಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…", error: "ಆದ್ಯತೆಗಳನ್ನು ಲೋಡ್ ಮಾಡಲು ಆಗಲಿಲ್ಲ.", retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
    saveError: "ಆದ್ಯತೆಯನ್ನು ಉಳಿಸಲು ಆಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    native: "ಸಾಧನದ ಪುಶ್ ಅಧಿಸೂಚನೆಗಳು", enable: "ಪುಶ್ ಸಕ್ರಿಯಗೊಳಿಸಿ", disable: "ಪುಶ್ ನಿಲ್ಲಿಸಿ", enabled: "ಈ ಸಾಧನದಲ್ಲಿ ಸಕ್ರಿಯವಾಗಿದೆ",
    off: "ಈ ಸಾಧನದಲ್ಲಿ ನಿಷ್ಕ್ರಿಯವಾಗಿದೆ", denied: "ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಸಾಧನದ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅಧಿಸೂಚನೆಗಳಿಗೆ ಅನುಮತಿ ನೀಡಿ.",
    unavailable: "ಈ ಸಾಧನದಲ್ಲಿ ಪುಶ್ ಲಭ್ಯವಿಲ್ಲ.", pushError: "ಪುಶ್ ಸೆಟ್ಟಿಂಗ್ ಬದಲಾಯಿಸಲು ಆಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    publicDevice: "ಈ ಸಾಧನದಲ್ಲಿ ಸಾರ್ವಜನಿಕ ಕ್ಯಾಲೆಂಡರ್ ಮಾಹಿತಿ", digipaper: "ಡಿಜಿಪೇಪರ್ ಮಾಹಿತಿ", articles: "ಲೇಖನಗಳ ಮಾಹಿತಿ",
  },
};
const icons = { qna: MessageSquare, moonSightings: Telescope, occasions: CalendarDays, staffCalendar: Moon, digipaper: FileText, articles: Newspaper };
const endpoint = "/api/notifications/preferences";

function DevicePushSettings({ t, push }) {
  const { busy, run } = useAuthAction();
  const state = push.permission === "unavailable" ? t.unavailable : push.permission === "denied" ? t.denied
    : push.enabled && push.permission === "granted" ? t.enabled : t.off;
  return <section className="mt-4 space-y-2 rounded-xl border border-[#DCE4ED] bg-white p-3">
    <h2 className="font-semibold text-[#142C54]">{t.native}</h2>
    <p role="status" className="text-sm text-[#344B63]">{state}</p>
    <AuthError>{push.failed && t.pushError}</AuthError>
    {push.platform && <label className="flex min-h-11 items-center gap-2 text-sm text-[#344B63]">
      <input type="checkbox" checked={push.publicOptIn} onChange={(event) => push.setPublicOptIn(event.target.checked)} />
      {t.publicDevice}
    </label>}
    {push.platform &&
      <button type="button" className={secondaryButton} disabled={busy}
        onClick={() => void run(push.enabled && !push.failed ? push.disable : push.enable)}>
        {push.enabled && !push.failed ? t.disable : push.enable}
      </button>}
  </section>;
}

function Preferences({ user, t }) {
  const resource = usePersonalContent(user, endpoint);
  const { busy, run } = useAuthAction();
  const [error, setError] = useState(null);
  function change(category, enabled) {
    void run(async () => {
      setError(null);
      try {
        const response = await authenticatedFetch(endpoint, {
          method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category, enabled }),
        }, user);
        if (!response.ok) throw new Error("Preference update failed");
        resource.refresh();
        window.dispatchEvent(new Event("alansar:inbox-changed"));
      } catch { setError(t.saveError); }
    });
  }
  if (resource.loading) return <AuthStatus>{t.loading}</AuthStatus>;
  if (resource.error) return <>
    <AuthError>{t.error}</AuthError>
    <button type="button" className={secondaryButton + " mt-3"} onClick={resource.refresh}>{t.retry}</button>
  </>;
  return <>
    <AuthError>{error}</AuthError>
    <div className="mt-4 divide-y divide-[#DCE4ED] overflow-hidden rounded-xl border border-[#DCE4ED] bg-white">
      {Object.entries(resource.data.preferences).map(([category, enabled]) => {
        const Icon = icons[category];
        return <button type="button" role="switch" key={category} aria-checked={enabled} className={settingsRow}
          disabled={busy} onClick={() => change(category, !enabled)}>
          <Icon size={19} aria-hidden="true" className="shrink-0 text-[var(--mobile-interactive)]" />
          <span className="min-w-0 flex-1">{t[category]}</span>
          <span aria-hidden="true" className={`flex h-6 w-11 shrink-0 items-center rounded-full p-1 ${enabled ? "justify-end bg-[var(--mobile-interactive)]" : "bg-[#718399]"}`}>
            <span className="size-4 rounded-full bg-white" />
          </span>
        </button>;
      })}
    </div>
  </>;
}

export default function MobileNotificationPreferences() {
  const { language } = useAppLanguage();
  const t = copy[language];
  const push = useNativePush();
  const { user, authReady } = useAuth();
  return <div className="mx-auto max-w-[460px] space-y-4 p-3">
    <PrayerReminderSettings />
    {authReady && !user ? push?.platform ? <MobileAuthCard title={t.heading} intro={t.description}>
      <DevicePushSettings t={t} push={push} />
    </MobileAuthCard> : <p className="rounded-xl border border-[#DCE4ED] bg-white p-4 text-sm leading-5 text-[#536A7E]">{t.accountOnly}</p> : <MobileAccountGate title={t.heading} destination={mobileAccountPaths.notificationPreferences}>
      {({ user: accountUser, role }) => <MobileAuthCard title={t.heading} intro={t.description}
        back={{ href: mobileAccountPaths.profile, label: mobileAccountCopy[language].backToProfile }}>
        <Preferences key={`${accountUser.uid}:${role}`} user={accountUser} t={t} />
        {push && <DevicePushSettings t={t} push={push} />}
      </MobileAuthCard>}
    </MobileAccountGate>}
  </div>;
}
