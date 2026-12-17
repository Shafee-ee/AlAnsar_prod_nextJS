"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { isAdminRole, ROLE } from "@/lib/roles";
import { AuthStatus, MobileAuthCard, MobileSignOut, ProfileUnavailable, hasVerifiedMobileProfile, primaryButton, secondaryButton, useAuthAction, useMobileAuthCopy } from "../auth/MobileAuthUI";
import { mobileAccountPaths, mobileAuthHref } from "../auth/mobileAuthNavigation";
import { rememberMobileSession } from "../auth/mobileSessionHint";

export function hasMobileStaffRole(role) {
  return role === ROLE.USTAAD || isAdminRole(role);
}

export default function MobileAccountGate({ title, destination, staffOnly = false, children }) {
  const session = useAuth();
  const t = useMobileAuthCopy();
  const verified = hasVerifiedMobileProfile(session);
  const staffDenied = verified && staffOnly && !hasMobileStaffRole(session.role);
  const { authReady, user } = session;

  useEffect(() => {
    if (verified) rememberMobileSession(true);
    if (authReady && !user) window.location.replace(mobileAuthHref("login", destination));
    else if (staffDenied) window.location.replace(mobileAccountPaths.profile);
  }, [authReady, destination, staffDenied, user, verified]);

  if (!authReady || !user || staffDenied) {
    return <MobileAuthCard title={title}><AuthStatus>{authReady ? t.redirecting : t.checking}</AuthStatus></MobileAuthCard>;
  }
  if (!verified) return <ProfileUnavailable />;
  if (staffOnly && hasMobileStaffRole(session.role) && !user.emailVerified) {
    return <PrivilegedVerificationGate />;
  }
  return children(session);
}

function PrivilegedVerificationGate() {
  const { sendVerificationEmail, refreshSession } = useAuth();
  const t = useMobileAuthCopy();
  const { busy, run } = useAuthAction();
  const [message, setMessage] = useState("");
  return <MobileAuthCard title={t.verificationTitle} intro={t.verificationIntro}>
    {message && <p role="status" className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{message}</p>}
    <button type="button" className={secondaryButton + " mt-4 w-full"} disabled={busy}
      onClick={() => void run(async () => { try { await sendVerificationEmail(); setMessage(t.verificationSent); } catch { setMessage(t.verificationFailed); } })}>
      {t.sendVerification}
    </button>
    <button type="button" className={primaryButton + " mt-3"} disabled={busy}
      onClick={() => void run(async () => { try { await refreshSession(); setMessage(""); } catch { setMessage(t.verificationFailed); } })}>
      {t.refreshVerification}
    </button>
    <MobileSignOut />
  </MobileAuthCard>;
}
