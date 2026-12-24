"use client";

import { useState } from "react";
import {
  Bell,
  Bookmark,
  ClipboardList,
  Globe,
  LockKeyhole,
  LogOut,
  MapPin,
  Pencil,
  Monitor,
} from "lucide-react";
import { accountSecurityCopy } from "@/lib/accountSecurityCopy";
import {
  MAX_DISPLAY_NAME_LENGTH,
  normalizeDisplayName,
} from "@/lib/profileDisplayName";
import { useAppLanguage } from "../../AppLanguageContext";
import {
  AuthError,
  AuthField,
  MobileAuthCard,
  MobileSignOut,
  primaryButton,
  secondaryButton,
  useAuthAction,
  useMobileAuthCopy,
} from "../auth/MobileAuthUI";
import { mobileAccountPaths } from "../auth/mobileAuthNavigation";
import { useAppLocation } from "../location/LocationContext";
import LocationPicker, { locationName } from "../location/LocationPicker";
import MobileAccountGate, { hasMobileStaffRole } from "./MobileAccountGate";
import { mobileAccountCopy } from "./mobileAccountCopy";
import { useAppearance } from "../../AppearanceContext";
import {
  SettingsLink,
  SettingsRowContent,
  settingsRow,
} from "./MobileSettingsRows";

function initials(name, email) {
  const words = (name || email.split("@")[0]).split(/\s+/).filter(Boolean);
  const selected = words.length > 1 ? [words[0], words.at(-1)] : words;
  const segmenter =
    typeof Intl.Segmenter === "function" ? new Intl.Segmenter() : null;
  return (
    selected
      .map((word) =>
        segmenter
          ? segmenter.segment(word)[Symbol.iterator]().next().value.segment
          : Array.from(word)[0],
      )
      .join("")
      .toLocaleUpperCase() || "A"
  );
}

function ProfileDetails({ session, t }) {
  const { user, profile, role, saveDisplayName } = session;
  const { language, setLanguage } = useAppLanguage();
  const { preference, setPreference } = useAppearance();
  const { location } = useAppLocation();
  const { busy, run } = useAuthAction();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  const email = user.email || profile.email || "";
  const name =
    profile.displayName?.trim() ||
    profile.username ||
    user.displayName?.trim() ||
    "";
  const city = locationName(location, language);

  function edit() {
    setDraft(name);
    setError("");
    setSaved(false);
    setEditing(true);
  }

  function save(event) {
    event.preventDefault();
    const normalized = normalizeDisplayName(draft);
    if (!normalized) {
      setError("invalidName");
      return;
    }
    void run(async () => {
      setError("");
      try {
        await saveDisplayName(user, normalized);
        setEditing(false);
        setSaved(true);
      } catch (failure) {
        setError(
          failure.code === "invalid-display-name"
            ? "invalidName"
            : "saveFailed",
        );
      }
    });
  }

  return (
    <>
      <section aria-label={t.identity} className="mt-3 flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-full border border-[#CCDFEF] bg-[var(--mobile-selected)] font-serif text-lg font-bold text-[var(--mobile-brand)]"
        >
          {initials(name, email)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg font-semibold leading-snug text-[#142C54]">
            {name || t.accountName}
          </h2>
          <p className="break-all text-sm text-[#42566E]">
            <span className="sr-only">{t.email} </span>
            {email}
          </p>
          {hasMobileStaffRole(role) && (
            <p className="mt-0.5 text-xs font-semibold text-[var(--mobile-brand)]">
              {t.roles[role]}
            </p>
          )}
        </div>
        {!editing && (
          <button
            type="button"
            onClick={edit}
            aria-label={t.edit}
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--mobile-brand-tint)] text-[var(--mobile-brand)] hover:bg-[var(--mobile-selected)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"
          >
            <Pencil size={17} aria-hidden="true" />
          </button>
        )}
      </section>

      {editing && (
        <form
          noValidate
          onSubmit={save}
          aria-busy={busy}
          className="mt-3 space-y-3 rounded-xl border border-[#DCE4ED] bg-[#F5F9FD] p-3"
        >
          <AuthField
            label={t.name}
            hint={t.nameHint}
            name="displayName"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            maxLength={MAX_DISPLAY_NAME_LENGTH}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={busy}
            required
          />
          <AuthError>{t[error]}</AuthError>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className={primaryButton + " !w-auto"}
            >
              {busy ? t.saving : t.save}
            </button>
            <button
              type="button"
              disabled={busy}
              className={secondaryButton}
              onClick={() => setEditing(false)}
            >
              {t.cancel}
            </button>
          </div>
        </form>
      )}
      {saved && (
        <p role="status" className="mt-2 text-sm text-[#216044]">
          {t.savedName}
        </p>
      )}

      <section className="mt-4" aria-labelledby="mobile-activity">
        <h2
          id="mobile-activity"
          className="font-serif text-lg font-semibold text-[var(--mobile-brand)]"
        >
          {t.activity}
        </h2>
        <div className="mt-1.5 divide-y divide-[#DCE4ED] overflow-hidden rounded-xl border border-[#DCE4ED] bg-white">
          <SettingsLink
            href={mobileAccountPaths.saved}
            icon={Bookmark}
            label={t.savedContent}
          />
          <SettingsLink
            href={mobileAccountPaths.submitted}
            icon={ClipboardList}
            label={t.submittedQuestions}
          />
        </div>
      </section>

      <section className="mt-4" aria-labelledby="mobile-preferences">
        <h2
          id="mobile-preferences"
          className="font-serif text-lg font-semibold text-[var(--mobile-brand)]"
        >
          {t.preferences}
        </h2>
        <div className="mt-1.5 divide-y divide-[#DCE4ED] overflow-hidden rounded-xl border border-[#DCE4ED] bg-white">
          <label
            className={
              settingsRow +
              " relative focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--mobile-focus)]"
            }
          >
            <SettingsRowContent
              icon={Globe}
              label={t.language}
              value={language === "kn" ? "ಕನ್ನಡ" : "English"}
            />
            <select
              aria-label={t.language}
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            >
              <option value="en">English</option>
              <option value="kn" lang="kn">
                ಕನ್ನಡ
              </option>
            </select>
          </label>
          <label
            className={
              settingsRow +
              " relative focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--mobile-focus)]"
            }
          >
            <SettingsRowContent
              icon={Monitor}
              label={t.appearance}
              value={t[`appearance${preference[0].toUpperCase()}${preference.slice(1)}`]}
            />
            <select
              aria-label={t.appearance}
              value={preference}
              onChange={(event) => setPreference(event.target.value)}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            >
              <option value="light">{t.appearanceLight}</option>
              <option value="dark">{t.appearanceDark}</option>
              <option value="system">{t.appearanceSystem}</option>
            </select>
          </label>
          <button
            type="button"
            className={settingsRow}
            onClick={() => setShowLocation(true)}
            aria-label={t.changeLocation}
            aria-describedby="mobile-profile-city"
          >
            <SettingsRowContent
              icon={MapPin}
              label={t.location}
              value={<span id="mobile-profile-city">{city}</span>}
            />
          </button>
          <SettingsLink
            href={mobileAccountPaths.notificationPreferences}
            icon={Bell}
            label={t.notifications}
          />
        </div>
      </section>
      {hasMobileStaffRole(role) && <section className="mt-4" aria-label={language === "kn" ? "ದೇವೋಶನಲ್ ನಿರ್ವಹಣೆ" : "Devotional management"}>
        <div className="divide-y divide-[#DCE4ED] overflow-hidden rounded-xl border border-[#DCE4ED] bg-white">
          <SettingsLink href={mobileAccountPaths.devotionalManagement} icon={Pencil} label={language === "kn" ? "ಭಕ್ತಿಗೀತೆಗಳ ನಿರ್ವಹಣೆ" : "Manage Devotionals"} />
        </div>
      </section>}
      <section className="mt-4" aria-labelledby="mobile-account">
        <h2
          id="mobile-account"
          className="font-serif text-lg font-semibold text-[var(--mobile-brand)]"
        >
          {accountSecurityCopy[language].account}
        </h2>
        <div className="mt-1.5 divide-y divide-[#DCE4ED] overflow-hidden rounded-xl border border-[#DCE4ED] bg-white">
          <SettingsLink
            href={mobileAccountPaths.security}
            icon={LockKeyhole}
            label={t.security}
          />
          <MobileSignOut className={settingsRow} icon={LogOut} />
        </div>
      </section>
      {showLocation && (
        <LocationPicker
          language={language}
          onClose={() => setShowLocation(false)}
        />
      )}
    </>
  );
}

export default function MobileProfileScreen() {
  const { language } = useAppLanguage();
  const authCopy = useMobileAuthCopy();
  const t = mobileAccountCopy[language];

  return (
    <MobileAccountGate
      title={authCopy.profile}
      destination={mobileAccountPaths.profile}
    >
      {(session) => (
        <MobileAuthCard title={authCopy.profile} back={null}>
          <ProfileDetails key={session.user.uid} session={session} t={t} />
        </MobileAuthCard>
      )}
    </MobileAccountGate>
  );
}
