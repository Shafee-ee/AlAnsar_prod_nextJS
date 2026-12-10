"use client";

import { accountSecurityCopy } from "@/lib/accountSecurityCopy";
import { useLanguage } from "@/context/LanguageContext";
import PasswordRecovery from "./PasswordRecovery";

export default function WebsitePasswordRecovery({ reset = false }) {
  const { lang } = useLanguage();
  const t = accountSecurityCopy[lang];
  return <div className="min-h-[60vh] bg-gray-100 px-4 py-10">
    <section className="mx-auto max-w-md rounded-xl bg-white p-5 shadow-sm">
      <h1 className="text-2xl font-bold text-[#142C54]">{reset ? t.reset : t.forgot}</h1>
      {!reset && <p className="mt-2 text-sm text-[#42566E]">{t.requestIntro}</p>}
      <PasswordRecovery language={lang} reset={reset} />
    </section>
  </div>;
}
