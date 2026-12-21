"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useAppLanguage } from "../../AppLanguageContext";
import { mobileAuthCopy } from "./mobileAuthCopy";
import { mobileReturnTo } from "./mobileAuthNavigation";
import { hadMobileSession, rememberMobileSession } from "./mobileSessionHint";

export const primaryButton = "min-h-12 w-full rounded-xl bg-[var(--mobile-interactive)] px-4 py-2.5 text-base font-semibold text-[var(--mobile-on-brand)] shadow-sm hover:bg-[var(--mobile-interactive-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)] disabled:opacity-50";
export const secondaryButton = "inline-flex min-h-11 items-center justify-center rounded-xl border border-[#B9CADD] px-4 py-2 text-center text-sm font-semibold text-[var(--mobile-brand)] hover:bg-[#ECF3F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)] disabled:opacity-50";
const inputStyle = "min-h-12 w-full min-w-0 rounded-xl border border-[#B9CADD] bg-white px-3 py-2 text-base text-[#142C54] outline-none focus:border-[var(--mobile-focus)] focus:ring-2 focus:ring-[#D4E6F3] disabled:bg-[#EFF4F8]";

export function useMobileAuthCopy() {
  return mobileAuthCopy[useAppLanguage().language];
}

export function useAuthAction() {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  async function run(action) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return { busy, run };
}

export function hasVerifiedMobileProfile({ authReady, user, profile }) {
  return authReady && Boolean(user && profile?.uid === user.uid && profile.status === "active");
}

export function MobileAuthEntry({ title, children }) {
  const session = useAuth();
  const t = useMobileAuthCopy();
  const destination = mobileReturnTo(useSearchParams().get("returnTo"));
  const verified = hasVerifiedMobileProfile(session);
  useEffect(() => {
    if (verified) {
      rememberMobileSession(true);
      window.location.replace(destination);
    }
  }, [destination, verified]);

  if (!session.authReady || verified) {
    return <MobileAuthCard title={title}>
      <AuthStatus>{verified ? t.redirecting : t.checking}</AuthStatus>
    </MobileAuthCard>;
  }
  if (session.user) return <ProfileUnavailable />;
  return children(destination);
}

export function MobileAuthCard({ title, intro, back, children }) {
  const t = useMobileAuthCopy();
  const destination = back === undefined ? { href: "/app", label: t.home } : back;
  return (
    <div className={`min-h-[calc(100dvh-155px)] bg-[linear-gradient(180deg,#0B477F,#1C649D_50%,#8CB1CA)] px-[14px] pb-[max(1.5rem,var(--mobile-safe-bottom))] text-[#27364A] ${destination ? "" : "pt-3"}`}>
      {destination && <Link href={destination.href} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-white">
        <ArrowLeft size={17} aria-hidden="true" />{destination.label}
      </Link>}
      <section className="min-w-0 overflow-hidden rounded-[23px] border border-[#DCE4ED] border-t-[#E8C77D] bg-[#FCFCFD] px-5 pb-5 pt-5 shadow-[0_9px_24px_rgba(20,44,84,0.16)]">
        <h1 className="font-serif text-[28px] font-semibold leading-tight text-[var(--mobile-brand)]">{title}</h1>
        {intro && <div className="mt-2 break-words text-sm leading-6 text-[#344B63]">{intro}</div>}
        {children}
      </section>
    </div>
  );
}

export function AuthStatus({ children }) {
  return <p role="status" className="mt-4 flex items-center gap-2 text-sm text-[#344B63]">
    <LoaderCircle size={18} className="shrink-0 motion-safe:animate-spin" aria-hidden="true" />{children}
  </p>;
}

export function ProfileUnavailable() {
  const { retryProfile, authErrorCode } = useAuth();
  const t = useMobileAuthCopy();
  return <MobileAuthCard title={t.profile}>
    <AuthError>{t.errors[authErrorCode] || t.errors["profile-unavailable"]}</AuthError>
    <button type="button" className={primaryButton + " mt-4"} onClick={retryProfile}>{t.retry}</button>
    <MobileSignOut />
  </MobileAuthCard>;
}

export function MobileSignOut({ className = secondaryButton + " mt-4 w-full", icon: Icon } = {}) {
  const { logout } = useAuth();
  const t = useMobileAuthCopy();
  const { busy, run } = useAuthAction();
  const [failed, setFailed] = useState(false);

  function signOut() {
    void run(async () => {
      setFailed(false);
      const wasSignedIn = hadMobileSession();
      rememberMobileSession(false);
      try {
        await logout();
      } catch {
        rememberMobileSession(wasSignedIn);
        setFailed(true);
      }
    });
  }

  return <>
    <AuthError>{failed && t.errors.logoutFailed}</AuthError>
    <button type="button" className={className} disabled={busy} onClick={signOut}>
      {Icon && <Icon size={19} className="shrink-0 text-[var(--mobile-interactive)]" aria-hidden="true" />}
      {busy ? t.signingOut : t.logout}
    </button>
  </>;
}

export function AuthError({ children }) {
  if (!children) return null;
  return <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-5 text-red-900">{children}</p>;
}

export function AuthField({ label, hint, passwordControl = false, className = "", ...input }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const t = useMobileAuthCopy();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-[#142C54]">{label}</label>
      <div className="relative">
        <input {...input} id={id} aria-describedby={hint ? id + "-hint" : undefined}
          type={passwordControl ? (visible ? "text" : "password") : input.type}
          className={`${inputStyle} ${passwordControl ? "pr-12" : ""} ${className}`} />
        {passwordControl && (
          <button type="button" aria-label={visible ? t.hide(label) : t.show(label)} aria-controls={id}
            disabled={input.disabled} onClick={() => setVisible(!visible)}
            className="absolute inset-y-0 right-0 grid min-w-12 place-items-center rounded-r-xl text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
            {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          </button>
        )}
      </div>
      {hint && <p id={id + "-hint"} className="mt-1.5 text-xs leading-5 text-[#344B63]">{hint}</p>}
    </div>
  );
}
