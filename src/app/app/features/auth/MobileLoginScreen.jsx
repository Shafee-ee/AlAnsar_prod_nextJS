"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAppLanguage } from "../../AppLanguageContext";
import { accountSecurityCopy } from "@/lib/accountSecurityCopy";
import { useAuth } from "@/components/AuthProvider";
import { isValidEmail, normalizeEmail } from "@/lib/registrationFields";
import { AuthError, AuthField, MobileAuthCard, MobileAuthEntry, primaryButton, secondaryButton, useAuthAction, useMobileAuthCopy } from "./MobileAuthUI";
import { mobileAccountPaths, mobileAuthHref } from "./mobileAuthNavigation";
import { useNativePush } from "../notifications/NativePushProvider";
import { hadMobileSession, rememberMobileSession } from "./mobileSessionHint";
import { EmailAuthDivider, GoogleAuthButton } from "@/components/GoogleAuthControls";

const loginErrors = {
  "auth/invalid-email": "invalidEmail",
  "auth/invalid-credential": "invalidLogin",
  "auth/wrong-password": "invalidLogin",
  "auth/user-not-found": "invalidLogin",
  "auth/too-many-requests": "throttledLogin",
  "auth/network-request-failed": "network",
  "auth/user-disabled": "account-disabled",
};

export default function MobileLoginScreen() {
  const { login, googleSignIn, authErrorCode } = useAuth();
  const t = useMobileAuthCopy();
  const { language } = useAppLanguage();
  const push = useNativePush();
  const { busy, run } = useAuthAction();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [previousSession, setPreviousSession] = useState(false);
  useEffect(() => {
    // Firebase can clear an invalid persisted session before notifying its listeners.
    setPreviousSession(hadMobileSession());
  }, []);

  function submit(event) {
    event.preventDefault();
    void run(async () => {
      setError("");
      if (!isValidEmail(normalizeEmail(email))) return setError("invalidEmail");
      if (!password) return setError("missingPassword");
      try {
        setPreviousSession(false);
        rememberMobileSession(false);
        await login(normalizeEmail(email), password);
        setPassword("");
      } catch (failure) {
        setError(loginErrors[failure.code] || "loginUnavailable");
      }
    });
  }

  function continueWithGoogle() {
    void run(async () => {
      setError("");
      try {
        setPreviousSession(false);
        rememberMobileSession(false);
        await googleSignIn();
      } catch (failure) {
        if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'SIGN_IN_CANCELED'].includes(failure?.code)) setError(failure?.code || "loginUnavailable");
      }
    });
  }

  return <MobileAuthEntry title={t.loginTitle}>{(destination) => (
    <MobileAuthCard title={t.loginTitle} intro={t.loginIntro}>
      <GoogleAuthButton label={busy ? t.googleSigningIn : t.googleSignIn} disabled={busy} onClick={continueWithGoogle} />
      <EmailAuthDivider label={language === "kn" ? "ಇಮೇಲ್ ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ" : "or continue with email"} />
      <form noValidate onSubmit={submit} aria-busy={busy} className="space-y-4">
        <AuthField label={t.email} name="email" type="email" autoComplete="username" autoCapitalize="none"
          spellCheck={false} maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required disabled={busy} />
        <AuthField label={t.password} name="password" passwordControl autoComplete="current-password"
          value={password} onChange={(event) => setPassword(event.target.value)} required disabled={busy} />
        <AuthError>{t.errors[error || authErrorCode || (previousSession ? "session-ended" : "")]}</AuthError>
        <button type="submit" className={primaryButton} disabled={busy}>{busy ? t.signingIn : t.signIn}</button>
      </form>
      <Link href={mobileAuthHref("forgot-password", destination)}
        className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--mobile-brand)] underline underline-offset-4">
        {accountSecurityCopy[language].forgot}
      </Link>
      <div className="mt-5 border-t border-[#DCE4ED] pt-4 text-sm text-[#344B63]">
        <p className="mb-2">{t.newAccount}</p>
        <Link href={mobileAuthHref("register", destination)} className={secondaryButton + " w-full"}>{t.registerTitle}</Link>
        {push?.platform && <Link href={mobileAccountPaths.notificationPreferences} className={secondaryButton + " mt-2 w-full"}>
          {language === "kn" ? "ಸಾಧನದ ಅಧಿಸೂಚನೆಗಳು" : "Device notifications"}
        </Link>}
      </div>
    </MobileAuthCard>
  )}</MobileAuthEntry>;
}
