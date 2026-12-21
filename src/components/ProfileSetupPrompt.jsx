"use client";

import { useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { validPassword, validUsername } from "@/lib/registrationFields";

const text = {
  en: {
    title: "Finish setting up your profile",
    intro: "You’re signed in with Google. Add a username if you’d like, and optionally set an email/password sign-in.",
    username: "Username (optional)", usernameHint: "Suggested automatically; you can edit it or skip it.",
    password: "Password (optional)", show: "Show", hide: "Hide", passwordHint: "At least 8 characters, including a letter and a number.",
    save: "Continue", skip: "Skip for now", saving: "Saving…", checking: "Checking…", available: "Available", taken: "That username is already taken.",
    invalidUsername: "Use 3–24 letters, numbers, or underscores.", invalidPassword: "Use at least 8 characters with one letter and one number.",
    passwordLinked: "This account already has an email/password sign-in.", error: "Unable to save profile setup. Try again.",
  },
  kn: {
    title: "ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಪೂರ್ಣಗೊಳಿಸಿ",
    intro: "ನೀವು Google ಮೂಲಕ ಸೈನ್ ಇನ್ ಆಗಿದ್ದೀರಿ. ಬೇಕಾದರೆ ಬಳಕೆದಾರ ಹೆಸರನ್ನು ಸೇರಿಸಿ ಮತ್ತು ಐಚ್ಛಿಕವಾಗಿ ಇಮೇಲ್/ಪಾಸ್‌ವರ್ಡ್ ಸೈನ್ ಇನ್ ಹೊಂದಿಸಿ.",
    username: "ಬಳಕೆದಾರ ಹೆಸರು (ಐಚ್ಛಿಕ)", usernameHint: "ಸ್ವಯಂಚಾಲಿತ ಸಲಹೆ ಸಿದ್ಧವಾಗಿದೆ; ಬದಲಾಯಿಸಬಹುದು ಅಥವಾ ಬಿಟ್ಟುಬಿಡಬಹುದು.",
    password: "ಪಾಸ್‌ವರ್ಡ್ (ಐಚ್ಛಿಕ)", show: "ತೋರಿಸಿ", hide: "ಮರೆಮಾಡಿ", passwordHint: "ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳು, ಒಂದು ಅಕ್ಷರ ಮತ್ತು ಒಂದು ಅಂಕಿ ಇರಲಿ.",
    save: "ಮುಂದುವರಿಯಿರಿ", skip: "ಈಗ ಬಿಟ್ಟುಬಿಡಿ", saving: "ಉಳಿಸಲಾಗುತ್ತಿದೆ…", checking: "ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…", available: "ಲಭ್ಯವಿದೆ", taken: "ಈ ಬಳಕೆದಾರ ಹೆಸರು ಈಗಾಗಲೇ ಬಳಕೆಯಲ್ಲಿದೆ.",
    invalidUsername: "3–24 ಅಕ್ಷರಗಳು, ಅಂಕಿಗಳು ಅಥವಾ ಅಡಿಗೆರೆಗಳನ್ನು ಬಳಸಿ.", invalidPassword: "ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳು, ಒಂದು ಅಕ್ಷರ ಮತ್ತು ಒಂದು ಅಂಕಿ ಇರಲಿ.",
    passwordLinked: "ಈ ಖಾತೆಗೆ ಈಗಾಗಲೇ ಇಮೇಲ್/ಪಾಸ್‌ವರ್ಡ್ ಸೈನ್ ಇನ್ ಇದೆ.", error: "ಪ್ರೊಫೈಲ್ ಉಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  },
};

function usernameCandidates(user) {
  const source = (user.displayName || user.email?.split("@")[0] || "user")
    .normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "").toLowerCase().slice(0, 18) || "user";
  return Array.from({ length: 20 }, (_, index) => `${source}${index ? index + 1 : ""}`.slice(0, 24));
}

export default function ProfileSetupPrompt({ language = "en", mobileAppearance = false }) {
  const { user, needsProfileSetup, saveProfileSetup, setPassword } = useAuth();
  const t = text[language] || text.en;
  const [username, setUsername] = useState("");
  const [availability, setAvailability] = useState(null);
  const [password, setPasswordValue] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!needsProfileSetup || !user) return undefined;
    let active = true;
    (async () => {
      for (const candidate of usernameCandidates(user)) {
        const response = await authenticatedFetch(`/api/auth/profile?username=${encodeURIComponent(candidate)}`, {}, user).catch(() => null);
        const result = response?.ok ? await response.json().catch(() => null) : null;
        if (result?.available) {
          if (active) { setUsername(candidate); setAvailability(true); }
          return;
        }
      }
      if (active) setAvailability(null);
    })();
    return () => { active = false; };
  }, [needsProfileSetup, user]);

  useEffect(() => {
    if (!needsProfileSetup || !user || !username) return undefined;
    const timer = window.setTimeout(async () => {
      if (!validUsername(username)) return setAvailability(false);
      const response = await authenticatedFetch(`/api/auth/profile?username=${encodeURIComponent(username)}`, {}, user).catch(() => null);
      const result = response?.ok ? await response.json().catch(() => null) : null;
      setAvailability(result?.available === true);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [needsProfileSetup, user, username]);

  if (!needsProfileSetup || !user) return null;

  async function save(event, skip = false) {
    event.preventDefault();
    setError("");
    const trimmedUsername = skip ? "" : username.trim();
    if (trimmedUsername && (!validUsername(trimmedUsername) || availability !== true)) {
      setError(!validUsername(trimmedUsername) ? "invalidUsername" : "taken");
      return;
    }
    if (!skip && password && !validPassword(password)) return setError("invalidPassword");
    setBusy(true);
    try {
      if (!skip && password) await setPassword(user, password);
      await saveProfileSetup(user, {
        ...(trimmedUsername ? { username: trimmedUsername } : {}),
        profileSetupComplete: true,
      });
    } catch (failure) {
      setError(failure?.code === "auth/provider-already-linked" ? "passwordLinked" : failure?.code === "username-taken" ? "taken" : "error");
    } finally {
      setBusy(false);
    }
  }

  return <div className="fixed inset-0 z-[70] grid place-items-center bg-[#092C4F]/60 px-4" role="dialog" aria-modal="true" aria-labelledby="profile-setup-title">
    <form onSubmit={save} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
      <h2 id="profile-setup-title" className="text-xl font-semibold text-[#142C54]">{t.title}</h2>
      <p className="mt-2 text-sm leading-6 text-[#42566E]">{t.intro}</p>
      <label className="mt-4 block text-sm font-semibold text-[#142C54]">{t.username}
        <input value={username} onChange={(event) => { setUsername(event.target.value); setAvailability(null); }} autoComplete="username" autoCapitalize="none" maxLength={24} className="mt-1 min-h-11 w-full rounded-xl border border-[#B9CADD] px-3 text-base" />
      </label>
      <p className="mt-1 text-xs text-[#42566E]">{t.usernameHint} {availability === true ? <span className="text-[#216044]">{t.available}</span> : availability === false ? <span className="text-red-700">{t.taken}</span> : null}</p>
      <label className="mt-4 block text-sm font-semibold text-[#142C54]">{t.password}
        <div className="mt-1 flex">
          <input type={visible ? "text" : "password"} value={password} onChange={(event) => setPasswordValue(event.target.value)} autoComplete="new-password" maxLength={128} className="min-h-11 min-w-0 flex-1 rounded-l-xl border border-[#B9CADD] px-3 text-base" />
          <button type="button" onClick={() => setVisible((value) => !value)} className={`rounded-r-xl border border-l-0 border-[#B9CADD] px-3 text-sm ${mobileAppearance ? "text-[var(--mobile-brand)]" : "text-[#104B84]"}`}>{visible ? t.hide : t.show}</button>
        </div>
      </label>
      <p className="mt-1 text-xs text-[#42566E]">{t.passwordHint}</p>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{t[error] || t.error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" disabled={busy} onClick={() => void save({ preventDefault() {} }, true)} className={`min-h-11 rounded-xl border border-[#B9CADD] px-4 text-sm font-semibold ${mobileAppearance ? "text-[var(--mobile-brand)]" : "text-[#104B84]"}`}>{t.skip}</button>
        <button type="submit" disabled={busy || availability === null && Boolean(username)} className={`min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 ${mobileAppearance ? "text-[var(--mobile-on-brand)]" : "text-white"} ${mobileAppearance ? "bg-[var(--mobile-interactive)] hover:bg-[var(--mobile-interactive-hover)]" : "bg-[#0C5598]"}`}>{busy ? t.saving : t.save}</button>
      </div>
    </form>
  </div>;
}
