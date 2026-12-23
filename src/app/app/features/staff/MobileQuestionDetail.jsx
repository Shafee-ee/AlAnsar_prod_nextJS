"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ConfirmationDialog } from "@/components/hijri-admin/controls";
import { canAssignQuestion, canEditAssignedAnswer, canEditSubmittedAnswer, isRejectedAnswer } from "@/lib/qnaWorkflow";
import { clientUuid } from "@/lib/clientUuid";
import { ROLE } from "@/lib/roles";
import { useAppLanguage } from "../../AppLanguageContext";
import { AuthError, secondaryButton, useAuthAction } from "../auth/MobileAuthUI";
import AssignmentEditor from "./AssignmentEditor";
import StaffDashboardLayout from "./StaffDashboardLayout";
import {
  formatWorkflowDate, StaffLoad, staffInput, staffPanel, staffPrimary, staffQueueFilters, staffQueueHref,
  StatusLabel, useStaffWorkflow, workflowRequest,
} from "./StaffWorkflowUI";
import { staffCopy } from "./staffCopy";
import { staffPaths } from "./staffPaths";
import { useAssignmentDraft } from "./useAssignmentDraft";
import { ustaadCopy } from "./ustaadCopy";

const questionFields = ["questionCorrectedEn", "questionCorrectedKn"];
const answerFields = ["answerEn", "answerKn"];
const fieldLabels = {
  questionCorrectedEn: "correctedEn", questionCorrectedKn: "correctedKn", answerEn: "answerEn", answerKn: "answerKn",
};

function TextFields({ fields, values, setValues, t, busy }) {
  const id = useId();
  return fields.map((field) => (
    <div key={field} className="min-w-0">
      <label htmlFor={`${id}-${field}`} className="block text-sm font-semibold">{t[fieldLabels[field]]}</label>
      <textarea id={`${id}-${field}`} className={staffInput} rows={answerFields.includes(field) ? 5 : 3} disabled={busy} value={values[field]}
        onChange={(event) => {
          const value = event.target.value;
          setValues((current) => ({ ...current, [field]: value }));
        }} />
    </div>
  ));
}

function EditorialText({ q, t }) {
  return [
    ["correctedEn", q.correctedEn], ["correctedKn", q.correctedKn], ["answerEn", q.answerEn], ["answerKn", q.answerKn],
  ].filter(([, value]) => value).map(([label, value]) => (
    <div key={label}>
      <h3 className="text-sm font-semibold">{t[label]}</h3>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">{value}</p>
    </div>
  ));
}

export function WorkflowHistory({ user, id, language, t, view = "staff" }) {
  const [page, setPage] = useState(1);
  const resource = useStaffWorkflow(user, new URLSearchParams({ history: id, page: String(page), pageSize: "12" }).toString(), view);

  return <section className={staffPanel} aria-label={t.history}>
    <h2 className="text-base font-semibold text-[var(--mobile-brand)]">{t.history}</h2>
    <StaffLoad resource={resource} t={t}>{({ history, pagination }) => <>
      {!history.length && <p className="mt-2 text-sm" role="status">{t.noHistory}</p>}
      <ul className="divide-y divide-[#DCE4ED]">
        {history.map((event) => <li key={event.id} className="space-y-1 py-2 text-sm">
          <p className="font-medium">{t.events[event.event] || event.event}</p>
          <p className="text-xs text-[#42566E]">{formatWorkflowDate(event.createdAt, language)}</p>
          {event.details?.reason && <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{event.details.reason}</p>}
        </li>)}
      </ul>
      {pagination.totalPages > 1 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <button type="button" className={secondaryButton} disabled={page <= 1} onClick={() => setPage(page - 1)}>{t.previous}</button>
          <span className="text-sm">{t.page(page, pagination.totalPages)}</span>
          <button type="button" className={secondaryButton} disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>{t.next}</button>
        </div>
      )}
    </>}</StaffLoad>
  </section>;
}

function ReviewActions({ q, assignees, currentUid, t, busy, direct, onAction }) {
  const reasonId = useId();
  const assigneeId = useId();
  const [values, setValues] = useState({
    questionCorrectedEn: q.correctedEn, questionCorrectedKn: q.correctedKn, answerEn: q.answerEn, answerKn: q.answerKn,
  });
  const [reason, setReason] = useState("");
  const [target, setTarget] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  const [validation, setValidation] = useState("");
  const pending = q.status === "pending_review";
  const submitted = q.status === "answer_submitted";
  const approvedUnassigned = q.accountWorkflow === true && q.status === "approved" && !q.assigneeUid;
  const editable = canEditSubmittedAnswer(q);
  const assignable = canAssignQuestion(q);
  const assignmentAction = q.assigneeUid ? "reassign" : "assign";

  function prepare(action) {
    setValidation("");
    let payload = { action };
    if (action === "return-to-review") {
      payload = { ...payload };
    } else if (["save-question", "approve-question"].includes(action)) {
      const { questionCorrectedEn, questionCorrectedKn } = values;
      if (!questionCorrectedEn.trim() || !questionCorrectedKn.trim()) {
        setValidation("requiredQuestion");
        return;
      }
      payload = { ...payload, questionCorrectedEn, questionCorrectedKn };
    } else if (["edit-submission", "publish"].includes(action)) {
      if (!Object.values(values).every((value) => value.trim())) {
        setValidation("requiredAnswer");
        return;
      }
      payload = { ...payload, ...values };
    } else if (action === "assign" || action === "reassign") {
      if (!target) return;
      payload = { action: "assign", assigneeUid: target };
    } else {
      if (!reason.trim()) {
        setValidation("requiredReason");
        return;
      }
      payload = { ...payload, reason: reason.trim() };
    }
    if (!t.confirmations[action]) {
      onAction(payload);
      return;
    }
    const message = action === "publish" && q.emailOnPublish
      ? `${t.confirmations.publish} ${t.publishEmail}` : t.confirmations[action];
    setConfirmation({ title: t.actions[action], confirmLabel: t.confirm, message, payload });
  }

  const button = (action, prominent = false, disabled = false) => (
    <button type="button" className={prominent ? staffPrimary : secondaryButton}
      disabled={busy || disabled} onClick={() => prepare(action)}>{t.actions[action]}</button>
  );

  return <>
    <div className={`${staffPanel} space-y-3`}>
      {!direct && (pending || editable
        ? <TextFields fields={pending ? questionFields : [...questionFields, ...answerFields]} values={values} setValues={setValues} busy={busy} t={t} />
        : <EditorialText q={q} t={t} />)}
      {(pending || submitted || approvedUnassigned) && (
        <div>
          <label htmlFor={reasonId} className="block text-sm font-semibold">{pending || approvedUnassigned ? t.rejectReason : t.reason}</label>
          <textarea id={reasonId} className={staffInput} value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} rows={3} />
        </div>
      )}
      {pending && <div className="flex flex-wrap gap-2">
        {button("approve-question", true)}{button("save-question")}{button("reject-question")}
      </div>}
      {editable && !direct && <div className="flex flex-wrap gap-2">
        {submitted && button("publish", true)}{button("edit-submission")}
        {submitted && <>{button("request-revision")}{button("reject-answer")}</>}
      </div>}
      {approvedUnassigned && <div className="flex flex-wrap gap-2">
        {button("return-to-review")}{button("reject-question", false, !reason.trim())}
      </div>}
      {assignable && (assignees.length ? (
        <div className="space-y-2">
          <label htmlFor={assigneeId} className="block text-sm font-semibold">{t.assignTo}</label>
          <select id={assigneeId} className={staffInput} value={target} onChange={(event) => setTarget(event.target.value)} disabled={busy}>
            <option value="">{t.choose}</option>
            {assignees.map(({ uid, name }) => (
              <option key={uid} value={uid} disabled={uid === q.assigneeUid && ["assigned", "revision_requested"].includes(q.status)}>
                {uid === currentUid ? t.self : name || `${t.unnamed} · ${uid.slice(-6)}`}
              </option>
            ))}
          </select>
          {button(assignmentAction, true, !target)}
        </div>
      ) : <p className="text-sm">{t.noAssignees}</p>)}
      <AuthError>{t[validation]}</AuthError>
    </div>
    {confirmation && (
      <ConfirmationDialog mobile question={confirmation} cancelLabel={t.cancel} onCancel={() => setConfirmation(null)} onConfirm={() => {
        setConfirmation(null);
        onAction(confirmation.payload);
      }} />
    )}
  </>;
}

function QuestionDetail({ user, role, id, t, language, onRejected }) {
  const resource = useStaffWorkflow(user, new URLSearchParams({ questionId: id }).toString());
  const authAction = useAuthAction();
  const { busy, run } = authAction;
  const lastOperation = useRef(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const question = resource.data?.question;
  const direct = role === ROLE.SUPERADMIN && question?.assigneeUid === user.uid && canEditAssignedAnswer(question);
  const u = ustaadCopy[language];
  const local = useAssignmentDraft(user.uid, id, u.leave, direct && error !== "denied", "superadmin");
  if (error === "denied") return <AuthError>{t.denied}</AuthError>;

  function refresh(success = "") {
    setError("");
    setMessage(success);
    resource.refresh();
  }

  function submit(q, payload) {
    void run(async () => {
      setMessage("");
      setError("");
      const request = { ...payload, questionId: q.id, expectedVersion: q.version };
      const key = JSON.stringify(request);
      if (lastOperation.current?.key !== key) lastOperation.current = { key, id: clientUuid() };
      try {
        await workflowRequest(user, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...request, operationId: lastOperation.current.id }),
        });
        lastOperation.current = null;
        if (payload.action === "reject-question") onRejected();
        else refresh("saved");
      } catch (failure) {
        setError([401, 403].includes(failure.status) ? "denied" : failure.status === 409 ? "conflict" : "actionError");
      }
    });
  }

  return <>
    {message && <p className="text-sm text-[#216044]" role="status">{t[message]}</p>}
    {busy && <p className="text-sm" role="status">{t.saving}</p>}
    <AuthError>{t[error]}</AuthError>
    <StaffLoad resource={resource} t={t}>{({ question: q, assignees }) => <>
      <section className={`${staffPanel} space-y-2`}>
        <StatusLabel q={q} t={t} />
        {q.answer_status === "draft" && <p className="text-xs text-[#42566E]">{t.draft}</p>}
        <p className="text-xs text-[#42566E]">{formatWorkflowDate(q.createdAt, language)}</p>
        <p className="break-words text-sm text-[#42566E]">{q.assigneeUid
          ? role === ROLE.SUPERADMIN && q.assigneeUid === user.uid ? t.assignedToYou : `${t.assignee} · ${q.assigneeName || t.unnamed}`
          : t.unassigned}</p>
        <h2 className="pt-1 text-sm font-semibold">{t.original}</h2>
        <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{q.question}</p>
        {q.reviewComment && ["revision_requested", "rejected"].includes(q.status) && (
          <p className="whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">{isRejectedAnswer(q) ? t.rejectReason : t.revision} · {q.reviewComment}</p>
        )}
        {q.rejectionReason && q.status === "rejected" && !isRejectedAnswer(q) && (
          <p className="whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">{t.rejectReason} · {q.rejectionReason}</p>
        )}
        {q.status === "published" && q.publishedId && (
          <Link className={secondaryButton + " mt-1"} href={`/qna/${encodeURIComponent(q.publishedId)}?lang=${language}`}>{t.publicAnswer}</Link>
        )}
        {!direct && <button type="button" className={secondaryButton + " mt-1"} disabled={busy} onClick={() => {
          setError("");
          resource.refresh();
        }}>{t.refresh}</button>}
      </section>
      {direct && <AssignmentEditor q={q} user={user} t={t} u={u} local={local} authAction={authAction} direct
        editorial={canEditSubmittedAnswer(q)} onDenied={() => setError("denied")}
        refresh={(success) => refresh({ saved: "draftSaved", edited: "saved", submitted: "answerPublished" }[success])} />}
      <ReviewActions key={`review:${q.id}:${q.version}`} q={q} assignees={assignees} currentUid={user.uid} busy={busy} t={t} direct={direct} onAction={(payload) => submit(q, payload)} />
      <WorkflowHistory key={`history:${q.id}:${q.version}`} user={user} id={id} language={language} t={t} />
    </>}</StaffLoad>
  </>;
}

export default function MobileQuestionDetail({ id }) {
  const router = useRouter();
  const filters = staffQueueFilters(useSearchParams());
  const { language } = useAppLanguage();
  const t = staffCopy[language];
  const back = staffQueueHref(filters);
  const query = back.slice(staffPaths.qa.length);
  return <StaffDashboardLayout title={t.detail} destination={`${staffPaths.qa}/${encodeURIComponent(id)}${query}`}
    back={back} backLabel={t.backQueue} adminOnly>
    {({ user, role }) => <QuestionDetail key={id} id={id} user={user} role={role} t={t} language={language} onRejected={() => router.replace(back)} />}
  </StaffDashboardLayout>;
}
