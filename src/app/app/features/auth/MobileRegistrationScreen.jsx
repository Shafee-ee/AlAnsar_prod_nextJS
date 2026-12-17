"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { isValidEmail, normalizeEmail, validPassword } from "@/lib/registrationFields";
import { AuthError, AuthField, MobileAuthCard, MobileAuthEntry, primaryButton, secondaryButton, useAuthAction, useMobileAuthCopy } from "./MobileAuthUI";
import { mobileAuthHref } from "./mobileAuthNavigation";
import { EmailAuthDivider, GoogleAuthButton } from "@/components/GoogleAuthControls";

const registrationErrors = {
  "auth/email-already-in-use": "email-exists",
  "auth/invalid-email": "invalidEmail",
  "auth/weak-password": "weak-password",
  "auth/network-request-failed": "network",
};

export default function MobileRegistrationScreen() {
  const { register, googleSignIn, authErrorCode, verificationNotice } = useAuth();
  const t = useMobileAuthCopy();
  const { busy, run } = useAuthAction();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function createAccount(event) {
    event.preventDefault();
    void run(async () => {
      setError("");
      const address = normalizeEmail(email);
      if (!isValidEmail(address)) return setError("invalidEmail");
      if (!validPassword(password)) return setError("passwordRules");
      try {
        await register(address, password);
        setPassword("");
      } catch (failure) {
        setError(registrationErrors[failure?.code] || "createFailed");
      }
    });
  }

  function continueWithGoogle() {
    void run(async () => {
      setError("");
      try {
        await googleSignIn();
      } catch (failure) {
        if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'SIGN_IN_CANCELED'].includes(failure?.code)) setError(failure?.code || "createFailed");
      }
    });
  }

  return <MobileAuthEntry title={t.registerTitle}>{(destination) => (
    <MobileAuthCard title={t.registerTitle} intro={t.emailIntro}>
      <GoogleAuthButton label={busy ? t.googleSigningIn : t.googleSignIn} disabled={busy} onClick={continueWithGoogle} />
      <EmailAuthDivider label={t.emailContinue} />
      <form noValidate onSubmit={createAccount} aria-busy={busy} className="space-y-4">
        <AuthField label={t.email} name="email" type="email" autoComplete="email" autoCapitalize="none"
          spellCheck={false} value={email} maxLength={254} onChange={(event) => setEmail(event.target.value)} required disabled={busy} />
        <AuthField label={t.password} name="password" passwordControl autoComplete="new-password" hint={t.passwordHint}
          value={password} maxLength={128} onChange={(event) => setPassword(event.target.value)} required disabled={busy} />
        <AuthError>{t.errors[error || authErrorCode]}</AuthError>
        <button type="submit" className={primaryButton} disabled={busy}>
          {busy ? t.creating : t.create}
        </button>
      </form>
      <p className="mt-4 text-xs text-[#42566E]">{t.verificationOptional}</p>
      {verificationNotice?.sent === false && <p role="status" className="mt-3 text-sm text-amber-800">{t.verificationFailed}</p>}
      <div className="mt-5 border-t border-[#DCE4ED] pt-4 text-sm text-[#344B63]">
        <p className="mb-2">{t.haveAccount}</p>
        <Link href={mobileAuthHref("login", destination)} className={secondaryButton + " w-full"}>{t.signIn}</Link>
      </div>
    </MobileAuthCard>
  )}</MobileAuthEntry>;
}
