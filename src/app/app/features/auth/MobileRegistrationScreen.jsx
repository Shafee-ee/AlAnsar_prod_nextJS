"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { isValidEmail, normalizeEmail, validPassword, validUsername } from "@/lib/registrationFields";
import { AuthError, AuthField, MobileAuthCard, MobileAuthEntry, primaryButton, secondaryButton, useAuthAction, useMobileAuthCopy } from "./MobileAuthUI";
import { mobileAuthHref } from "./mobileAuthNavigation";

async function requestRegistration(action, payload) {
  const response = await fetch(`/api/auth/registration/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { status: response.status, ok: response.ok, data: await response.json().catch(() => ({})) };
}

function normalizeCode(value) {
  return value.replace(/[೦-೯]/g, (digit) => String(digit.charCodeAt(0) - "೦".charCodeAt(0))).replace(/\D/g, "").slice(0, 6);
}

export default function MobileRegistrationScreen() {
  const { login, authErrorCode } = useAuth();
  const t = useMobileAuthCopy();
  const { busy, run } = useAuthAction();
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [blockedCode, setBlockedCode] = useState(false);
  const [registrationToken, setRegistrationToken] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!resendAt || !remaining) return;
    const timeout = window.setTimeout(() => {
      setRemaining(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [resendAt, remaining]);

  function startCooldown(seconds) {
    setRemaining(seconds);
    setResendAt(Date.now() + seconds * 1000);
  }

  function requestCode(event) {
    event.preventDefault();
    if (Date.now() < resendAt) return;
    void run(async () => {
      setError("");
      const address = normalizeEmail(email);
      if (!isValidEmail(address)) return setError("invalidEmail");
      try {
        const { status, ok, data } = await requestRegistration("send-code", { email: address });
        if (data.retryAfterSeconds > 0) startCooldown(data.retryAfterSeconds);
        if (!ok || !data.challengeId) {
          return setError(status === 409 ? "email-exists" : status === 400 ? "invalidEmail"
            : status === 429 ? (data.retryAfterSeconds ? "slowDown" : "sendLimit") : "sendFailed");
        }
        setEmail(address);
        setChallengeId(data.challengeId);
        setVerificationCode("");
        setRegistrationToken("");
        setBlockedCode(false);
        startCooldown(data.resendAfterSeconds || 60);
        setStep("code");
      } catch {
        setError("network");
      }
    });
  }

  function verifyCode(event) {
    event.preventDefault();
    if (blockedCode || verificationCode.length !== 6) return;
    void run(async () => {
      setError("");
      try {
        const { status, ok, data } = await requestRegistration("verify-code", { challengeId, code: verificationCode });
        if (!ok || !data.registrationToken) {
          if ([409, 410, 429].includes(status)) setBlockedCode(true);
          return setError(({ 400: "wrongCode", 409: "usedCode", 410: "expiredCode", 429: "lockedCode" })[status] || "verifyFailed");
        }
        setRegistrationToken(data.registrationToken);
        setStep("credentials");
      } catch {
        setError("network");
      }
    });
  }

  function createAccount(event) {
    event.preventDefault();
    void run(async () => {
      setError("");
      const name = username.trim();
      if (!validUsername(name)) return setError("usernameRules");
      if (!validPassword(password)) return setError("passwordRules");
      if (password !== confirmation) return setError("passwordMismatch");
      try {
        const { status, ok, data } = await requestRegistration("complete", {
          registrationToken, username: name, password, passwordConfirmation: confirmation,
        });
        if (status === 401) {
          setRegistrationToken("");
          setBlockedCode(true);
          setStep("code");
          return setError("registrationExpired");
        }
        if (!ok && data.code !== "registration-complete") return setError(data.code || "createFailed");
        if (ok && !data.success) return setError("createFailed");

        setStep("complete");
        setRegistrationToken("");
        setPassword("");
        setConfirmation("");
        try {
          await login(email, password);
        } catch {
          setError("registration-complete");
        }
      } catch {
        setError("network");
      }
    });
  }

  function changeEmail() {
    setStep("email");
    setError("");
    setChallengeId("");
    setVerificationCode("");
    setRegistrationToken("");
    setResendAt(0);
    setRemaining(0);
    setBlockedCode(false);
  }

  const intro = step === "email" ? t.emailIntro : step === "code"
    ? <>{t.codeIntro} <strong className="break-all">{email}</strong>.</>
    : step === "credentials" ? t.credentialsIntro : undefined;

  return <MobileAuthEntry title={t.registerTitle}>{(destination) => (
    <MobileAuthCard title={t.registerTitle} intro={intro}>
      {step === "email" && <form noValidate onSubmit={requestCode} aria-busy={busy} className="mt-5 space-y-4">
        <AuthField label={t.email} name="email" type="email" autoComplete="email" autoCapitalize="none"
          spellCheck={false} value={email} maxLength={254} onChange={(event) => {
            setEmail(event.target.value);
            if (remaining) startCooldown(0);
          }} required disabled={busy} />
        <AuthError>{t.errors[error || authErrorCode]}</AuthError>
        <button type="submit" className={primaryButton} disabled={busy || remaining > 0}>
          {busy ? t.sending : remaining > 0 ? t.cooldown(remaining) : t.send}
        </button>
      </form>}

      {step === "code" && <>
        <form onSubmit={verifyCode} aria-busy={busy} className="mt-5 space-y-4">
          <AuthField label={t.code} name="code" type="text" inputMode="numeric" autoComplete="one-time-code"
            pattern="[0-9]{6}" value={verificationCode} onChange={(event) => setVerificationCode(normalizeCode(event.target.value))}
            className="font-mono tracking-[0.25em]" required disabled={busy || blockedCode} />
          <AuthError>{t.errors[error]}</AuthError>
          <button type="submit" className={primaryButton} disabled={busy || blockedCode || verificationCode.length !== 6}>
            {busy ? t.verifying : t.verify}
          </button>
        </form>
        <form onSubmit={requestCode} className="mt-3 flex flex-col gap-2">
          <button type="submit" className={secondaryButton} disabled={busy || remaining > 0}>
            {remaining > 0 ? t.cooldown(remaining) : t.resend}
          </button>
          <button type="button" className="min-h-11 rounded-xl text-sm font-semibold text-[#104B84] underline underline-offset-4 disabled:opacity-50"
            onClick={changeEmail} disabled={busy}>{t.changeEmail}</button>
        </form>
      </>}

      {step === "credentials" && <form noValidate onSubmit={createAccount} aria-busy={busy} className="mt-5 space-y-4">
        <AuthField label={t.username} name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
          hint={t.usernameHint} value={username} maxLength={24} onChange={(event) => setUsername(event.target.value)} required disabled={busy} />
        <AuthField label={t.password} name="password" passwordControl autoComplete="new-password" hint={t.passwordHint}
          value={password} maxLength={128} onChange={(event) => setPassword(event.target.value)} required disabled={busy} />
        <AuthField label={t.confirmation} name="passwordConfirmation" passwordControl autoComplete="new-password"
          value={confirmation} maxLength={128} onChange={(event) => setConfirmation(event.target.value)} required disabled={busy} />
        <AuthError>{t.errors[error] || (error && t.errors.createFailed)}</AuthError>
        <button type="submit" className={primaryButton} disabled={busy}>{busy ? t.creating : t.create}</button>
      </form>}

      {step === "complete" && (busy
        ? <p role="status" className="mt-4 text-sm text-[#344B63]">{t.signingIn}</p>
        : <AuthError>{t.errors[authErrorCode || error || "registration-complete"]}</AuthError>)}

      <div className="mt-5 border-t border-[#DCE4ED] pt-4 text-sm text-[#344B63]">
        {step !== "complete" && <p className="mb-2">{t.haveAccount}</p>}
        <Link href={mobileAuthHref("login", destination)} className={secondaryButton + " w-full"}>{t.signIn}</Link>
      </div>
    </MobileAuthCard>
  )}</MobileAuthEntry>;
}
