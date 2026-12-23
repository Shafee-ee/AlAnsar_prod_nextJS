"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { isRejectedAnswer, STAFF_QUEUE_COUNTS, STAFF_QUEUE_FILTER_STATUSES } from "@/lib/qnaWorkflow";
import { AuthError, AuthStatus, secondaryButton } from "../auth/MobileAuthUI";
import { staffPaths } from "./staffPaths";

export const staffPanel = "min-w-0 rounded-2xl border border-[#DCE4ED] bg-white p-3.5";
export const staffInput = "mt-1 block min-h-12 w-full min-w-0 rounded-xl border border-[#B9CADD] bg-white px-3 py-2 text-base text-[#142C54]";
export const staffPrimary = "inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--mobile-interactive)] px-4 py-2 text-center text-sm font-semibold text-[var(--mobile-on-brand)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";
export const queueShortcut = "flex h-full min-h-14 min-w-0 items-center gap-1.5 rounded-xl bg-[var(--mobile-brand-tint)] text-[var(--mobile-brand)] hover:bg-[#E1EFFC] active:bg-[#D6E9FA] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]";

export async function workflowRequest(user, options, query = "", view = "staff") {
  const response = await authenticatedFetch(`/api/workflow?view=${view}&${query}`, options, user);
  if (!response.ok) {
    const error = new Error("Workflow request failed");
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export function useStaffWorkflow(user, query, view = "staff") {
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => {
    setResult(null);
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    workflowRequest(user, { signal: controller.signal }, query, view).then((data) => {
      if (!controller.signal.aborted) setResult({ query, view, user, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ query, view, user, error: error.status || 500 });
    });
    return () => controller.abort();
  }, [query, revision, user, view]);

  return { ...(result?.query === query && result.user === user && result.view === view ? result : {}), refresh };
}

export function staffQueueHref({ status, page = 1 }) {
  const params = new URLSearchParams();
  if (STAFF_QUEUE_FILTER_STATUSES.includes(status)) params.set("status", status);
  if (page > 1) params.set("page", page);
  return params.size ? `${staffPaths.qa}?${params}` : staffPaths.qa;
}

export function staffQueueFilters(params) {
  const status = params.get("status");
  const page = Number(params.get("page"));
  return { status: STAFF_QUEUE_FILTER_STATUSES.includes(status) ? status : "", page: Number.isSafeInteger(page) && page > 0 ? page : 1 };
}

export function StaffLoad({ resource, t, children }) {
  if (resource.error) {
    const denied = [401, 403].includes(resource.error);
    return <>
      <AuthError>{denied ? t.denied : resource.error === 404 ? t.missing : t.error}</AuthError>
      {!denied && <button type="button" className={secondaryButton + " mt-3"} onClick={resource.refresh}>{t.retry}</button>}
    </>;
  }
  if (!resource.data) return <AuthStatus>{t.loading}</AuthStatus>;
  return children(resource.data);
}

export function QueueCounts({ counts, t }) {
  return <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
    {[...STAFF_QUEUE_COUNTS, "rejected"].map((status) => (
      <li key={status} className="min-w-0">
        <Link href={staffQueueHref({ status })} className={queueShortcut + " px-2 py-1.5"}>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium leading-snug text-[#344B63] [overflow-wrap:anywhere]">{t.counts[status]}</span>
            <span className="block text-lg font-bold">{counts[status]}</span>
          </span>
          <ChevronRight size={12} className="shrink-0" aria-hidden="true" />
        </Link>
      </li>
    ))}
  </ul>;
}

export function StatusLabel({ q, t }) {
  return <span className="inline-block rounded-lg bg-[var(--mobile-selected)] px-2 py-1 text-xs font-semibold text-[var(--mobile-brand)]">
    {isRejectedAnswer(q) ? t.rejectedAnswer : (t.statuses[q.status] ?? t.all)}
  </span>;
}

export function formatWorkflowDate(value, language) {
  if (!value) return "";
  const date = typeof value._seconds === "number" ? new Date(value._seconds * 1000) : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat(language === "kn" ? "kn-IN" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
