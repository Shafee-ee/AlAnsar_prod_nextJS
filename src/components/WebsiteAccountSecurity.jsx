"use client";

import { useState } from "react";
import { MailCheck } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useLanguage } from "@/context/LanguageContext";
import { accountSecurityCopy } from "@/lib/accountSecurityCopy";

export default function WebsiteAccountSecurity() {
  const { lang } = useLanguage();
  const t = accountSecurityCopy[lang];
  const { user, profile, loading, sendVerificationEmail, refreshSession } = useAuth();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const verified = user?.emailVerified === true;

  async function run(action, success) {
    setBusy(true); setMessage("");
    try { await action(); setMessage(success); } catch { setMessage(t.verificationFailed); } finally { setBusy(false); }
  }

  if (loading) return <main className="min-h-[60vh] bg-gray-100 px-4 py-10" />;
  if (!user) return <main className="min-h-[60vh] bg-gray-100 px-4 py-10"><section className="mx-auto max-w-md rounded-xl bg-white p-5 shadow-sm"><h1 className="text-2xl font-bold text-[#142C54]">{t.account}</h1><p className="mt-3 text-sm text-[#42566E]">Sign in to manage your account.</p></section></main>;

  return <main className="min-h-[60vh] bg-gray-100 px-4 py-10"><section className="mx-auto max-w-md rounded-xl bg-white p-5 shadow-sm">
    <h1 className="text-2xl font-bold text-[#142C54]">{t.account} &amp; security</h1>
    <p className="mt-2 break-all text-sm text-[#42566E]">{profile?.email || user.email}</p>
    <div className="mt-5 rounded-xl border border-[#DCE4ED] p-4">
      <div className="flex items-center gap-2 font-semibold text-[#142C54]"><MailCheck size={18} aria-hidden="true" />{t.verification}</div>
      <p className="mt-2 text-sm text-[#42566E]">{verified ? t.verified : t.unverified}</p>
      {!verified && <p className="mt-2 text-sm leading-5 text-[#42566E]">{t.verificationIntro}</p>}
      {message && <p role="status" className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{message}</p>}
      {!verified && <>
        <button type="button" disabled={busy} onClick={() => void run(sendVerificationEmail, t.verificationSent)} className="mt-3 min-h-11 w-full rounded-xl bg-white px-4 py-2 font-semibold text-[#104B84] ring-1 ring-[#B9CADD] disabled:opacity-50">{t.sendVerification}</button>
        <button type="button" disabled={busy} onClick={() => void run(refreshSession, t.verificationRefreshed)} className="mt-3 min-h-11 w-full rounded-xl bg-[#0C5598] px-4 py-2 font-semibold text-white disabled:opacity-50">{t.refreshVerification}</button>
      </>}
    </div>
  </section></main>;
}
