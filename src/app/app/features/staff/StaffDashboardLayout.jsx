"use client";

import { isAdminRole, ROLE } from "@/lib/roles";
import { useAppLanguage } from "../../AppLanguageContext";
import MobileAccountGate from "../account/MobileAccountGate";
import { mobileAccountCopy } from "../account/mobileAccountCopy";
import { useMobileAuthCopy } from "../auth/MobileAuthUI";
import { staffCopy } from "./staffCopy";
import { staffPaths } from "./staffPaths";
import { MobileBackButton } from "../../components/MobilePrimitives";

export default function StaffDashboardLayout({ title, destination = staffPaths.home, back = staffPaths.home, backLabel, adminOnly, ustaadOnly, children }) {
  const { profile } = useMobileAuthCopy();
  const { language } = useAppLanguage();
  const t = staffCopy[language];
  const account = mobileAccountCopy[language];

  return <MobileAccountGate title={profile} destination={destination} staffOnly>{(session) => (
    <section key={`${session.user.uid}:${session.role}`} aria-labelledby="staff-dashboard-heading"
      className={`min-h-[calc(100dvh-155px)] bg-[linear-gradient(180deg,#0B477F,#1C649D_50%,#8CB1CA)] px-[14px] pb-6 text-[#27364A] ${back ? "" : "pt-3"}`}>
      {back && <MobileBackButton href={back} label={backLabel ?? t.backDashboard} />}
      <div className="rounded-[23px] border border-[#DCE4ED] border-t-[#E8C77D] bg-[#FCFCFD] p-4 shadow-[0_9px_24px_rgba(20,44,84,0.16)]">
        <h1 id="staff-dashboard-heading" className="font-serif text-[28px] font-semibold leading-tight text-[var(--mobile-brand)]">{title ?? account.staffTitle[session.role]}</h1>
        <div className="mt-4 space-y-4">
          {adminOnly && !isAdminRole(session.role) || ustaadOnly && session.role !== ROLE.USTAAD
            ? <p role="status">{ustaadOnly ? t.ustaadDenied : t.denied}</p> : children(session, t, language)}
        </div>
      </div>
    </section>
  )}</MobileAccountGate>;
}
