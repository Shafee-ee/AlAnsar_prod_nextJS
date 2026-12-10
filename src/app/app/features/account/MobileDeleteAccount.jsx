"use client";

import { useState } from "react";
import Link from "next/link";
import { EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";
import { accountSecurityCopy } from "@/lib/accountSecurityCopy";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { ROLE } from "@/lib/roles";
import { useAppLanguage } from "../../AppLanguageContext";
import { AuthError, AuthField, MobileAuthCard, useAuthAction, secondaryButton } from "../auth/MobileAuthUI";
import { mobileAccountPaths } from "../auth/mobileAuthNavigation";
import { rememberMobileSession } from "../auth/mobileSessionHint";
import MobileAccountGate from "./MobileAccountGate";
import { mobileAccountCopy } from "./mobileAccountCopy";

function DeletionForm({ session, t, onAccepted }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState(false);
  const { busy, run } = useAuthAction();

  function submit(event) {
    event.preventDefault();
    if (!password || confirmation !== "DELETE") return;
    void run(async () => {
      setError(false);
      try {
        const { user } = session;
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
        await user.getIdToken(true);
        const response = await authenticatedFetch("/api/auth/account-deletion", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirm: confirmation }),
        }, user);
        const data = await response.json();
        if (!response.ok || !["pending", "complete"].includes(data.state)) throw new Error("Deletion request was not accepted");
        setPassword("");
        rememberMobileSession(false);
        onAccepted(data.state);
        await session.logout().catch(() => {});
      } catch {
        setError(true);
      }
    });
  }

  return <form onSubmit={submit} className="mt-5 space-y-4">
    <AuthField label={t.currentPassword} passwordControl autoComplete="current-password" required
      value={password} disabled={busy} onChange={(e) => setPassword(e.target.value)} />
    <AuthField label={t.deleteConfirmation} type="text" autoComplete="off" spellCheck={false}
      value={confirmation} disabled={busy} onChange={(e) => setConfirmation(e.target.value)} required />
    <AuthError>{error && t.deleteError}</AuthError>
    <button type="submit" className="min-h-12 w-full rounded-xl bg-red-800 px-4 text-sm font-semibold text-white disabled:opacity-50"
      disabled={busy || !password || confirmation !== "DELETE"}>{busy ? t.deleting : t.deleteAccount}</button>
  </form>;
}

export default function MobileDeleteAccount({ enabled }) {
  const { language } = useAppLanguage();
  const t = accountSecurityCopy[language];
  const [result, setResult] = useState(null);
  if (result) return <MobileAuthCard title={t.deleteAccount}>
    <p role="status" className="mt-4 text-sm">{result === "complete" ? t.deleted : t.deletionPending}</p>
    <Link href="/app/login" className={secondaryButton + " mt-4"}>{t.signIn}</Link>
  </MobileAuthCard>;

  return <MobileAccountGate title={t.deleteAccount} destination={mobileAccountPaths.deleteAccount}>{(session) => (
    <MobileAuthCard title={t.deleteAccount} intro={t.consequences}
      back={{ href: mobileAccountPaths.security, label: mobileAccountCopy[language].backToSecurity }}>
      {session.role !== ROLE.USER ? <AuthError>{t.staffRestricted}</AuthError>
        : !enabled ? <p role="status" className="mt-4 text-sm">{t.deleteUnavailable}</p>
          : <DeletionForm session={session} t={t} onAccepted={setResult} />}
    </MobileAuthCard>
  )}</MobileAccountGate>;
}
