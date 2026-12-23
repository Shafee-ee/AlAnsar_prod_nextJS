"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { STAFF_QUEUE_FILTER_STATUSES } from "@/lib/qnaWorkflow";
import { useAppLanguage } from "../../AppLanguageContext";
import { secondaryButton } from "../auth/MobileAuthUI";
import StaffDashboardLayout from "./StaffDashboardLayout";
import { formatWorkflowDate, QueueCounts, StaffLoad, staffPanel, staffQueueFilters, staffQueueHref, StatusLabel, useStaffWorkflow } from "./StaffWorkflowUI";
import { staffCopy } from "./staffCopy";
import { staffPaths } from "./staffPaths";
import MobileSelect from "../../components/MobileSelect";

function QueueResults({ data, user, t, language, filters }) {
  const { page, totalPages } = data.pagination;
  const listHref = staffQueueHref(filters);
  const scrollKey = `staff-qa-scroll:${user.uid}:${listHref}`;
  useEffect(() => {
    try {
      const remembered = sessionStorage.getItem(scrollKey);
      if (remembered !== null) {
        sessionStorage.removeItem(scrollKey);
        window.scrollTo(0, Number(remembered));
      }
    } catch { /* Storage can be unavailable in a restricted WebView. */ }
  }, [scrollKey]);

  return <>
    <QueueCounts t={t} counts={data.counts} />
    {data.questions.length === 0 && <p role="status">{t.empty}</p>}
    <ul className="space-y-3">
      {data.questions.map((q) => {
        const query = new URLSearchParams(new URL(listHref, "https://mobile.invalid").search);
        return <li key={q.id} className={staffPanel}>
          <StatusLabel q={q} t={t} />
          <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words font-semibold text-[#142C54]">{q.question}</p>
          <p className="mt-2 text-xs text-[#42566E]">{formatWorkflowDate(q.createdAt, language)}</p>
          <p className="mt-1 break-words text-sm text-[#42566E]">{q.assigneeUid ? `${t.assignee} · ${q.assigneeName || t.unnamed}` : t.unassigned}</p>
          {q.status === "rejected" && q.answer_status !== "rejected" && q.rejectionReason && <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-red-50 p-2 text-xs text-red-900">{t.rejectReason} · {q.rejectionReason}</p>}
          <Link href={`${staffPaths.qa}/${encodeURIComponent(q.id)}${query.size ? `?${query}` : ""}`}
            className={secondaryButton + " mt-3"} onClick={() => {
              try { sessionStorage.setItem(scrollKey, String(window.scrollY)); } catch { /* The link still works. */ }
            }}>{t.open}</Link>
        </li>;
      })}
    </ul>
    {(page > 1 || page < totalPages) && <nav aria-label={t.qa} className="flex flex-wrap items-center justify-between gap-2">
      {page > 1 && <Link className={secondaryButton} href={staffQueueHref({ ...filters, page: page - 1 })}>{t.previous}</Link>}
      <span className="text-sm">{t.page(page, Math.max(page, totalPages))}</span>
      {page < totalPages && <Link className={secondaryButton} href={staffQueueHref({ ...filters, page: page + 1 })}>{t.next}</Link>}
    </nav>}
  </>;
}

function Queue({ user, t, language, filters }) {
  const router = useRouter();
  const { status, page } = filters;
  const params = new URLSearchParams({ status, page: String(page), pageSize: "12" });
  const resource = useStaffWorkflow(user, params.toString());

  return <>
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 grow text-sm font-semibold">{t.filter}
        <MobileSelect label={t.filter} value={status} onChange={(value) => router.push(staffQueueHref({ status: value }))}
          className="mt-1" options={[{ value: "", label: t.all }, ...STAFF_QUEUE_FILTER_STATUSES.map((value) => ({ value, label: t.statuses[value] }))]} />
      </label>
      <button type="button" className={secondaryButton + " min-h-12"} onClick={resource.refresh}>{t.refresh}</button>
    </div>
    <StaffLoad resource={resource} t={t}>
      {(data) => <QueueResults data={data} user={user} t={t} language={language} filters={filters} />}
    </StaffLoad>
  </>;
}

export default function MobileQuestionQueue() {
  const filters = staffQueueFilters(useSearchParams());
  const { language } = useAppLanguage();
  return <StaffDashboardLayout title={staffCopy[language].qa} destination={staffQueueHref(filters)} adminOnly>
    {({ user }, t) => <Queue user={user} t={t} filters={filters} language={language} />}
  </StaffDashboardLayout>;
}
