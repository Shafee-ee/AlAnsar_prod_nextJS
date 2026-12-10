"use client";

import { KeyRound, Trash2 } from "lucide-react";
import { accountSecurityCopy } from "@/lib/accountSecurityCopy";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileAuthCard } from "../auth/MobileAuthUI";
import { mobileAccountPaths, mobileAuthHref } from "../auth/mobileAuthNavigation";
import MobileAccountGate from "./MobileAccountGate";
import { mobileAccountCopy } from "./mobileAccountCopy";
import { SettingsLink } from "./MobileSettingsRows";

export default function MobileAccountSecurity() {
  const { language } = useAppLanguage();
  const t = mobileAccountCopy[language];
  const security = accountSecurityCopy[language];

  return <MobileAccountGate title={t.security} destination={mobileAccountPaths.security}>
    {() => <MobileAuthCard title={t.security} back={{ href: mobileAccountPaths.profile, label: t.backToProfile }}>
      <div className="mt-4 divide-y divide-[#DCE4ED] overflow-hidden rounded-xl border border-[#DCE4ED] bg-white">
        <SettingsLink href={mobileAuthHref("forgot-password", mobileAccountPaths.security)} icon={KeyRound} label={security.manage} />
        <SettingsLink href={mobileAccountPaths.deleteAccount} icon={Trash2} label={security.deleteAccount} className="text-red-800" />
      </div>
    </MobileAuthCard>}
  </MobileAccountGate>;
}
