"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, ClipboardList, Moon, UsersRound } from "lucide-react";
import { HijriCalendarManager } from "@/components/HijriCalendarAdmin";
import { isAdminRole, ROLE } from "@/lib/roles";
import { useAppLanguage } from "../../AppLanguageContext";
import { UstaadEntries } from "./MobileAssignments";
import StaffDashboardLayout from "./StaffDashboardLayout";
import { staffCopy } from "./staffCopy";
import { staffPaths } from "./staffPaths";
import { useStaffWorkflow, QueueCounts, StaffLoad } from "./StaffWorkflowUI";

function AdminEntries({ user, role, t }) {
  const summary = useStaffWorkflow(user, "summary=true");
  return <>
    <section className="rounded-2xl border border-[#DCE4ED] bg-white p-3">
      <h2><Link href={staffPaths.qa} className="flex min-h-12 items-center gap-2 rounded-lg text-lg font-semibold text-[var(--mobile-brand)] focus-visible:outline-2">
        <ClipboardList size={20} aria-hidden="true" /><span className="flex-1">{t.qa}</span><ChevronRight size={19} aria-hidden="true" />
      </Link></h2>
      <StaffLoad resource={summary} t={t}>{({ counts }) => <QueueCounts counts={counts} t={t} />}</StaffLoad>
    </section>
    <Link href={staffPaths.moon} className="flex min-h-14 items-center gap-2 rounded-2xl border border-[#DCE4ED] bg-white px-3 text-lg font-semibold text-[var(--mobile-brand)] focus-visible:outline-2">
      <Moon size={20} aria-hidden="true" /><span className="flex-1">{t.moon}</span><ChevronRight size={19} aria-hidden="true" />
    </Link>
    {role === ROLE.SUPERADMIN && <Link href={staffPaths.accounts} className="flex min-h-14 items-center gap-2 rounded-2xl border border-[#DCE4ED] bg-white px-3 text-lg font-semibold text-[var(--mobile-brand)] focus-visible:outline-2">
      <UsersRound size={20} aria-hidden="true" /><span className="flex-1">{t.accounts}</span><ChevronRight size={19} aria-hidden="true" />
    </Link>}
  </>;
}

export default function MobileStaffDashboard() {
  return <StaffDashboardLayout back={null}>{({ role, user }, t, language) =>
    isAdminRole(role) ? <>
      <AdminEntries user={user} role={role} t={t} />
      {role === ROLE.SUPERADMIN && <p className="text-sm text-[#42566E]">{t.websiteAdministration}</p>}
    </>
      : <UstaadEntries user={user} t={t} language={language} />
  }</StaffDashboardLayout>;
}

export function MobileMoonSighting() {
  const { language } = useAppLanguage();
  const authority = useSearchParams().get("authority");
  const destination = authority ? `${staffPaths.moon}?${new URLSearchParams({ authority })}` : staffPaths.moon;
  return <StaffDashboardLayout title={staffCopy[language].moon} destination={destination} adminOnly>
    {({ user }) => <HijriCalendarManager user={user} mobileLanguage={language} focusAuthority={authority} hideTitle />}
  </StaffDashboardLayout>;
}
