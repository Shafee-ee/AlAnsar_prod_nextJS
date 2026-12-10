"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { auth } from "@/lib/firebaseClient";
import { useAuth } from "@/components/AuthProvider";
import { accountSecurityCopy } from "@/lib/accountSecurityCopy";
import { isValidEmail, normalizeEmail, validPassword } from "@/lib/registrationFields";
import { AuthError, primaryButton, secondaryButton, useAuthAction } from "@/app/app/features/auth/MobileAuthUI";
import { mobileAuthHref, mobileReturnTo } from "@/app/app/features/auth/mobileAuthNavigation";

const inputStyle = "mt-1 block min-h-11 w-full rounded-xl border border-[#B9CADD] bg-white px-3 py-2 text-base text-[#142C54] outline-[#0C5598]";

function RecoveryRequest({ t, language, mobile, destination }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const { busy, run } = useAuthAction();
  const retryAt = useRef(0);

  useEffect(() => {
    if (!countdown) return;
    const timer = setTimeout(() => setCountdown(Math.max(0, Math.ceil((retryAt.current - Date.now()) / 1000))), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  function submit(event) {
    event.preventDefault();
    if (Date.now() < retryAt.current) return;
    void run(async () => {
      setError("");
      const address = normalizeEmail(email);
      if (!isValidEmail(address)) return setError(t.invalidEmail);
      try {
        const response = await fetch("/api/auth/password-recovery", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: address, language, mobile, returnTo: destination }),
        });
        if (!response.ok) return setError(response.status === 400 ? t.invalidEmail : t.unavailable);
        const { retryAfterSeconds } = await response.json();
        retryAt.current = Date.now() + retryAfterSeconds * 1000;
        setCountdown(retryAfterSeconds);
        setSent(true);
      } catch {
        setError(t.unavailable);
      }
    });
  }

  return <form noValidate onSubmit={submit} className="mt-5 space-y-4">
    <label className="block text-sm font-semibold text-[#142C54]">{t.email}
      <input type="email" autoComplete="email" autoCapitalize="none" maxLength={254}
        required className={inputStyle} disabled={busy} value={email} onChange={(e) => setEmail(e.target.value)} />
    </label>
    <AuthError>{error}</AuthError>
    {sent && <p role="status" className="text-sm text-[#216044]">{t.sent}</p>}
    <button type="submit" className={primaryButton} disabled={busy || countdown > 0}>
      {busy ? t.sending : countdown ? t.wait(countdown) : t.request}
    </button>
  </form>;
}

function ConfirmReset({ t, recoveryHref }) {
  const [code, setCode] = useState(null);
  const [verification, setVerification] = useState(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const { busy, run } = useAuthAction();
  const { logout } = useAuth();
  const readFragment = useRef(false);

  useEffect(() => {
    if (readFragment.current) return;
    readFragment.current = true;
    const { hash, pathname, search } = window.location;
    const value = new URLSearchParams(hash.slice(1)).get("code");
    if (hash) window.history.replaceState(null, "", pathname + search);
    setCode(value && value.length <= 512 ? value : "");
  }, []);

  useEffect(() => {
    if (code === null) return;
    let active = true;
    if (code) {
      verifyPasswordResetCode(auth, code).then((email) => {
        if (active) setVerification({ email });
      }).catch((failure) => {
        if (active) setVerification({ invalid: failure.code !== "auth/network-request-failed" });
      });
    } else {
      setVerification({ invalid: true });
    }
    return () => { active = false; };
  }, [code]);

  function save(event) {
    event.preventDefault();
    void run(async () => {
      setError("");
      if (!validPassword(password)) return setError("rules");
      if (password !== confirmation) return setError("mismatch");
      try {
        await confirmPasswordReset(auth, code, password);
        setPassword("");
        setConfirmation("");
        setDone(true);
        if (normalizeEmail(auth.currentUser?.email) === normalizeEmail(verification.email)) await logout().catch(() => {});
      } catch (failure) {
        if (["auth/expired-action-code", "auth/invalid-action-code", "auth/user-disabled", "auth/user-not-found"].includes(failure.code)) {
          setVerification({ invalid: true });
        } else {
          setError(failure.code === "auth/weak-password" ? "rules" : "resetError");
        }
      }
    });
  }

  if (done) return <p role="status" className="mt-4 text-sm text-[#216044]">{t.resetDone}</p>;
  if (!verification) return <p role="status" className="mt-4 text-sm">{t.checking}</p>;
  if (!verification.email) return <>
    <AuthError>{verification.invalid ? t.invalidLink : t.unavailable}</AuthError>
    <Link href={recoveryHref} className={secondaryButton + " mt-3"}>{t.newLink}</Link>
  </>;
  return <form noValidate onSubmit={save} className="mt-5 space-y-4">
    <label className="block text-sm font-semibold text-[#142C54]">{t.password}
      <input className={inputStyle} type={visible ? "text" : "password"} autoComplete="new-password" maxLength={128}
        disabled={busy} required value={password} onChange={(e) => setPassword(e.target.value)} />
    </label>
    <label className="block text-sm font-semibold text-[#142C54]">{t.confirm}
      <input className={inputStyle} type={visible ? "text" : "password"} autoComplete="new-password" maxLength={128}
        disabled={busy} required value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
    </label>
    <button type="button" className={secondaryButton} onClick={() => setVisible(!visible)}>{visible ? t.hide : t.show}</button>
    <AuthError>{t[error]}</AuthError>
    <button type="submit" className={primaryButton} disabled={busy}>{busy ? t.saving : t.reset}</button>
  </form>;
}

export default function PasswordRecovery({ language, mobile = false, reset = false }) {
  const t = accountSecurityCopy[language];
  const destination = mobileReturnTo(useSearchParams().get("returnTo"));
  const signInHref = mobile ? mobileAuthHref("login", destination) : `/login?lang=${language}`;
  const recoveryHref = mobile ? mobileAuthHref("forgot-password", destination) : `/forgot-password?lang=${language}`;

  return <>
    {reset ? <ConfirmReset t={t} recoveryHref={recoveryHref} />
      : <RecoveryRequest t={t} language={language} mobile={mobile} destination={destination} />}
    <Link href={signInHref} className={secondaryButton + " mt-4 w-full"}>{t.signIn}</Link>
  </>;
}
