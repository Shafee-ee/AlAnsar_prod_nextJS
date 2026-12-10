"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAppLanguage } from "../../AppLanguageContext";
import { AuthError, secondaryButton, useAuthAction } from "../auth/MobileAuthUI";
import AssignmentEditor from "./AssignmentEditor";
import { WorkflowHistory } from "./MobileQuestionDetail";
import StaffDashboardLayout from "./StaffDashboardLayout";
import {
  formatWorkflowDate, StaffLoad, staffPanel, StatusLabel, useStaffWorkflow,
} from "./StaffWorkflowUI";
import { staffCopy } from "./staffCopy";
import { assignmentFilters, assignmentHref } from "./staffPaths";
import { useAssignmentDraft } from "./useAssignmentDraft";
import { ustaadCopy } from "./ustaadCopy";

function AssignmentSummary({ q, t, u, language }) {
  const date = formatWorkflowDate(q.assignedAt, language);
  return <section className={`${staffPanel} space-y-2`}>
    <StatusLabel q={q} t={t} />
    {q.status === "assigned" && q.answer_status === "draft" && <span className="ml-2 text-xs text-[#42566E]">{t.draft}</span>}
    <p className="text-xs text-[#42566E]">{date ? `${u.assigned} · ${date}` : u.dateUnavailable}</p>
    <h2 className="text-sm font-semibold text-[#142C54]">{t.original}</h2>
    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{q.question}</p>
    {q.instruction && (
      <aside className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
        <h3 className="text-sm font-semibold">{q.hasRevision ? u.revision : u.instructions}</h3>
        <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{q.instruction}</p>
      </aside>
    )}
    {q.status === "answer_submitted" && <p className="text-sm text-[#42566E]">{u.pending}</p>}
    {q.status === "published" && <p className="text-sm text-[#42566E]">{u.complete}</p>}
    {q.status === "published" && q.publishedId && (
      <Link className={secondaryButton} href={`/qna/${encodeURIComponent(q.publishedId)}?lang=${language}`}>{t.publicAnswer}</Link>
    )}
  </section>;
}

function AssignmentDetail({ user, id, language, t, u }) {
  const resource = useStaffWorkflow(user, new URLSearchParams({ questionId: id }).toString(), "ustaad");
  const [message, setMessage] = useState("");
  const [blocked, setBlocked] = useState(false);
  const authAction = useAuthAction();
  const local = useAssignmentDraft(user.uid, id, u.leave, !blocked && !resource.error);

  function refresh(success) {
    setMessage(success);
    resource.refresh();
  }

  if (blocked) return <AuthError>{u.unavailable}</AuthError>;
  return <>
    {message && !local.draft && <p role="status" className="text-sm text-[#216044]">{u[message]}</p>}
    <StaffLoad resource={resource} t={{ ...t, denied: u.unavailable, missing: u.unavailable }}>{({ assignment: q }) => <>
      <AssignmentSummary q={q} t={t} u={u} language={language} />
      <AssignmentEditor q={q} user={user} t={t} u={u} refresh={refresh} local={local} authAction={authAction} onDenied={() => setBlocked(true)} />
      <WorkflowHistory user={user} id={id} language={language} t={{ ...t, denied: u.unavailable }} view="ustaad" />
    </>}</StaffLoad>
  </>;
}

export default function MobileAssignmentDetail({ id }) {
  const filters = assignmentFilters(useSearchParams());
  const { language } = useAppLanguage();
  const u = ustaadCopy[language];
  return <StaffDashboardLayout title={u.detail} destination={assignmentHref(filters, id)} back={assignmentHref(filters)}
    backLabel={u.back} ustaadOnly>
    {({ user }, t) => <AssignmentDetail key={id} user={user} id={id} t={t} u={u} language={language} />}
  </StaffDashboardLayout>;
}
