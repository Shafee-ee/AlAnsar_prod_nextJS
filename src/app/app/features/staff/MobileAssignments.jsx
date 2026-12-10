"use client";

import { useEffect, useId } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { USTAAD_QUEUES } from "@/lib/qnaWorkflow";
import { useAppLanguage } from "../../AppLanguageContext";
import { secondaryButton } from "../auth/MobileAuthUI";
import StaffDashboardLayout from "./StaffDashboardLayout";
import { formatWorkflowDate, queueShortcut, StaffLoad, staffInput, staffPanel, StatusLabel, useStaffWorkflow } from "./StaffWorkflowUI";
import { assignmentFilters, assignmentHref } from "./staffPaths";
import { staffCopy } from "./staffCopy";
import { ustaadCopy } from "./ustaadCopy";

export function UstaadEntries({ user, t, language }) {
  const u = ustaadCopy[language];
  const resource = useStaffWorkflow(user, "summary=true", "ustaad");
  return <>
    <StaffLoad resource={resource} t={{ ...t, denied: t.ustaadDenied }}>{({ counts }) => (
      <ul className="grid grid-cols-2 gap-2">
        {USTAAD_QUEUES.map((bucket) => (
          <li key={bucket} className="min-w-0 last:col-span-2">
            <Link className={queueShortcut + " p-3"}
              href={assignmentHref({ bucket })}>
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-bold">{counts[bucket]}</span>
                <span className="block break-words text-sm font-semibold leading-snug">{u.queues[bucket]}</span>
              </span>
              <ChevronRight size={17} className="shrink-0" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    )}</StaffLoad>
    <Link href={assignmentHref()} className={secondaryButton + " w-full"}>{u.all}</Link>
  </>;
}

function AssignmentRows({ data, user, t, u, language, filters }) {
  const { page, totalPages } = data.pagination;
  const scrollKey = `ustaad-queue-scroll:${user.uid}:${assignmentHref(filters)}`;
  useEffect(() => {
    try {
      const remembered = sessionStorage.getItem(scrollKey);
      if (remembered !== null) {
        sessionStorage.removeItem(scrollKey);
        window.scrollTo(0, Number(remembered));
      }
    } catch { /* The queue still works without tab storage. */ }
  }, [scrollKey]);
  return <>
    {!data.assignments.length && <p className="text-sm" role="status">{u.empty}</p>}
    <ul className="space-y-3">
      {data.assignments.map((q) => {
        const date = formatWorkflowDate(q.assignedAt, language);
        return <li key={q.id} className={staffPanel}>
          <StatusLabel q={q} t={t} />
          {q.status === "assigned" && q.answer_status === "draft" && <span className="ml-2 text-xs text-[#42566E]">{t.draft}</span>}
          <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words font-semibold [overflow-wrap:anywhere]">{q.question}</p>
          <p className="mt-2 text-xs text-[#42566E]">{date ? `${u.assigned} · ${date}` : u.dateUnavailable}</p>
          {q.hasRevision && <p className="mt-1 text-sm font-semibold text-amber-900">{u.revisionFlag}</p>}
          <Link href={assignmentHref(filters, q.id)} className={secondaryButton + " mt-3"} onClick={() => {
            try { sessionStorage.setItem(scrollKey, String(window.scrollY)); } catch { /* The link still works. */ }
          }}>{u.open}</Link>
        </li>;
      })}
    </ul>
    {(page > 1 || page < totalPages) && <nav aria-label={u.assignments} className="flex flex-wrap items-center justify-between gap-2">
      {page > 1 && <Link className={secondaryButton} href={assignmentHref({ ...filters, page: page - 1 })}>{t.previous}</Link>}
      <span className="text-sm">{t.page(page, Math.max(page, totalPages))}</span>
      {page < totalPages && <Link className={secondaryButton} href={assignmentHref({ ...filters, page: page + 1 })}>{t.next}</Link>}
    </nav>}
  </>;
}

function AssignmentQueue({ user, t, language, filters }) {
  const router = useRouter();
  const label = useId();
  const u = ustaadCopy[language];
  const { bucket, page } = filters;
  const params = new URLSearchParams({ bucket, page: String(page), pageSize: "12" });
  const resource = useStaffWorkflow(user, params.toString(), "ustaad");
  return <>
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-0 grow">
        <label htmlFor={label} className="block text-sm font-semibold">{u.filter}</label>
        <select id={label} className={staffInput} value={bucket} onChange={(event) => router.push(assignmentHref({ bucket: event.target.value }))}>
          <option value="">{u.all}</option>
          {USTAAD_QUEUES.map((value) => <option key={value} value={value}>{u.queues[value]}</option>)}
        </select>
      </div>
      <button type="button" className={secondaryButton + " min-h-12"} onClick={resource.refresh}>{t.refresh}</button>
    </div>
    <StaffLoad resource={resource} t={{ ...t, denied: t.ustaadDenied }}>
      {(data) => <AssignmentRows data={data} user={user} t={t} u={u} language={language} filters={filters} />}
    </StaffLoad>
  </>;
}

export default function MobileAssignments() {
  const { language } = useAppLanguage();
  const filters = assignmentFilters(useSearchParams());
  return <StaffDashboardLayout title={ustaadCopy[language].assignments} destination={assignmentHref(filters)} ustaadOnly>
    {({ user }) => <AssignmentQueue user={user} t={staffCopy[language]} language={language} filters={filters} />}
  </StaffDashboardLayout>;
}
