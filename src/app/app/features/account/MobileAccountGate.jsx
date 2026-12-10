"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { isAdminRole, ROLE } from "@/lib/roles";
import { AuthStatus, MobileAuthCard, ProfileUnavailable, hasVerifiedMobileProfile, useMobileAuthCopy } from "../auth/MobileAuthUI";
import { mobileAccountPaths, mobileAuthHref } from "../auth/mobileAuthNavigation";
import { rememberMobileSession } from "../auth/mobileSessionHint";

export function hasMobileStaffRole(role) {
  return role === ROLE.USTAAD || isAdminRole(role);
}

export default function MobileAccountGate({ title, destination, staffOnly = false, children }) {
  const session = useAuth();
  const t = useMobileAuthCopy();
  const router = useRouter();
  const verified = hasVerifiedMobileProfile(session);
  const staffDenied = verified && staffOnly && !hasMobileStaffRole(session.role);
  const { authReady, user } = session;

  useEffect(() => {
    if (verified) rememberMobileSession(true);
    if (authReady && !user) router.replace(mobileAuthHref("login", destination));
    else if (staffDenied) router.replace(mobileAccountPaths.profile);
  }, [authReady, destination, router, staffDenied, user, verified]);

  if (!authReady || !user || staffDenied) {
    return <MobileAuthCard title={title}><AuthStatus>{authReady ? t.redirecting : t.checking}</AuthStatus></MobileAuthCard>;
  }
  if (!verified) return <ProfileUnavailable />;
  return children(session);
}
