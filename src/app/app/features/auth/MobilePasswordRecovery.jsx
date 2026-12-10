"use client";

import { useSearchParams } from "next/navigation";
import PasswordRecovery from "@/components/PasswordRecovery";
import { useAuth } from "@/components/AuthProvider";
import { accountSecurityCopy } from "@/lib/accountSecurityCopy";
import { useAppLanguage } from "../../AppLanguageContext";
import { mobileAccountCopy } from "../account/mobileAccountCopy";
import { hasVerifiedMobileProfile, MobileAuthCard } from "./MobileAuthUI";
import { mobileAccountPaths, mobileReturnTo } from "./mobileAuthNavigation";

export default function MobilePasswordRecovery({ reset = false }) {
  const { language } = useAppLanguage();
  const t = accountSecurityCopy[language];
  const session = useAuth();
  const destination = mobileReturnTo(useSearchParams().get("returnTo"));
  const back = hasVerifiedMobileProfile(session) && destination === mobileAccountPaths.security
    ? { href: destination, label: mobileAccountCopy[language].backToSecurity } : undefined;
  return <MobileAuthCard title={reset ? t.reset : t.forgot} intro={reset ? null : t.requestIntro} back={back}>
    <PasswordRecovery language={language} mobile reset={reset} />
  </MobileAuthCard>;
}
