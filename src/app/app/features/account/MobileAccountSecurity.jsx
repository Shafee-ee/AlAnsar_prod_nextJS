"use client";

import { KeyRound, MailCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { accountSecurityCopy } from "@/lib/accountSecurityCopy";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileAuthCard } from "../auth/MobileAuthUI";
import { mobileAccountPaths, mobileAuthHref } from "../auth/mobileAuthNavigation";
import MobileAccountGate from "./MobileAccountGate";
import { mobileAccountCopy } from "./mobileAccountCopy";
import { SettingsLink } from "./MobileSettingsRows";
import { primaryButton, secondaryButton, useAuthAction } from "../auth/MobileAuthUI";

export default function MobileAccountSecurity() {
  const { language } = useAppLanguage();
  const t = mobileAccountCopy[language];
  const security = accountSecurityCopy[language];
  const { user, sendVerificationEmail, refreshSession } = useAuth();
  const { busy, run } = useAuthAction();
  const [message, setMessage] = useState("");
  const verified = user?.emailVerified === true;

  async function resend() {
    await run(async () => { try { await sendVerificationEmail(); setMessage(security.verificationSent); } catch { setMessage(security.verificationFailed); } });
  }
  async function refresh() {
    await run(async () => { try { await refreshSession(); setMessage(security.verificationRefreshed); } catch { setMessage(security.verificationFailed); } });
  }

  return <MobileAccountGate title={t.security} destination={mobileAccountPaths.security}>
    {() => <MobileAuthCard title={t.security} back={{ href: mobileAccountPaths.profile, label: t.backToProfile }}>
      <div className="mt-4 divide-y divide-[#DCE4ED] overflow-hidden rounded-xl border border-[#DCE4ED] bg-white">
        <div className="p-4">
          <div className="flex items-center gap-2 font-semibold text-[#142C54]"><MailCheck size={18} aria-hidden="true" />{security.verification}</div>
          <p className="mt-2 text-sm text-[#42566E]">{verified ? security.verified : security.unverified}</p>
          {!verified && <p className="mt-2 text-sm leading-5 text-[#42566E]">{security.verificationIntro}</p>}
          {message && <p role="status" className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{message}</p>}
          {!verified && <>
            <button type="button" className={secondaryButton + " mt-3 w-full"} disabled={busy} onClick={() => void resend()}>{security.sendVerification}</button>
            <button type="button" className={primaryButton + " mt-3"} disabled={busy} onClick={() => void refresh()}>{security.refreshVerification}</button>
          </>}
        </div>
        <SettingsLink href={mobileAuthHref("forgot-password", mobileAccountPaths.security)} icon={KeyRound} label={security.manage} />
        <SettingsLink href={mobileAccountPaths.deleteAccount} icon={Trash2} label={security.deleteAccount} className="text-red-800" />
      </div>
    </MobileAuthCard>}
  </MobileAccountGate>;
}
