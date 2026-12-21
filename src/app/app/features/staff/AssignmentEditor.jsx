"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ConfirmationDialog } from "@/components/hijri-admin/controls";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { clientUuid } from "@/lib/clientUuid";
import { canEditAssignedAnswer } from "@/lib/qnaWorkflow";
import { AuthError, secondaryButton } from "../auth/MobileAuthUI";
import { staffInput, staffPanel, staffPrimary, workflowRequest } from "./StaffWorkflowUI";

const fields = {
  questionCorrectedEn: "correctedEn", questionCorrectedKn: "correctedKn", answerEn: "answerEn", answerKn: "answerKn",
};

function answerValues(q) {
  return {
    questionCorrectedEn: q.correctedEn, questionCorrectedKn: q.correctedKn,
    answerEn: q.answerEn, answerKn: q.answerKn, answerLanguage: q.answerLanguage ?? "",
  };
}

function AnswerText({ values, t }) {
  return <dl className="space-y-3">
    {Object.entries(fields).filter(([field]) => values[field]).map(([field, label]) => (
      <div key={field}>
        <dt className="text-sm font-semibold text-[#142C54]">{t[label]}</dt>
        <dd className="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{values[field]}</dd>
      </div>
    ))}
  </dl>;
}

function AnswerFields({ values, onChange, disabled, t, u }) {
  const id = useId();
  return <>
    {Object.entries(fields).map(([field, label]) => {
      const isAnswer = field.startsWith("answer");
      return <div key={field} className="min-w-0">
        <label htmlFor={`${id}-${field}`} className="block text-sm font-semibold">{t[label]}</label>
        <textarea id={`${id}-${field}`} className={staffInput + " resize-y scroll-mb-24"} rows={isAnswer ? 7 : 3}
          lang={field.endsWith("Kn") ? "kn" : "en"} value={values[field]} disabled={disabled}
          onChange={(event) => onChange(field, event.target.value)} />
      </div>;
    })}
    <div>
      <label htmlFor={`${id}-language`} className="block text-sm font-semibold">{u.answerLanguage}</label>
      <select id={`${id}-language`} className={staffInput} value={values.answerLanguage}
        disabled={disabled} onChange={(event) => onChange("answerLanguage", event.target.value)}>
        <option value="">{u.languageOptional}</option>
        <option value="en">English</option>
        <option value="kn" lang="kn">ಕನ್ನಡ</option>
      </select>
    </div>
  </>;
}

export default function AssignmentEditor({ q, user, t, u, refresh, local, onDenied, authAction, direct = false, editorial = false }) {
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState("");
  const { draft, keep, clearSaved, storageFailed } = local;
  const { busy, run } = authAction;
  const pendingTranslation = useRef(null);
  useEffect(() => () => pendingTranslation.current?.abort(), []);

  const saved = answerValues(q);
  const values = draft?.values ?? saved;
  const stale = draft && draft.version !== q.version;
  const editable = canEditAssignedAnswer(q);
  const conflict = error === "conflict";
  const retryPublication = direct && editable && stale && draft.operation?.action === "submit-answer" && !conflict;
  const submitLabel = direct ? t.publishAnswer : u.submit;

  function change(field, value) {
    const next = { ...values, [field]: value };
    const dirty = Object.keys(saved).some((name) => next[name] !== saved[name]);
    keep(dirty ? { version: q.version, values: next } : null);
    setError("");
  }

  function save(action) {
    void run(async () => {
      setError("");
      const operation = draft?.operation?.action === action
        ? draft.operation : { action, id: clientUuid() };
      const version = retryPublication && action === "submit-answer" ? draft.version : q.version;
      keep({ version, values, operation });
      try {
        await workflowRequest(user, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...values, action, questionId: q.id, expectedVersion: version, operationId: operation.id }),
        }, "", direct ? "staff" : "ustaad");
        clearSaved(operation.id);
        refresh(action === "save-answer" ? "saved" : action === "edit-submission" ? "edited" : "submitted");
      } catch (failure) {
        if (failure.status === 401 || failure.status === 403) onDenied();
        else setError(failure.status === 409 ? "conflict" : action === "save-answer" ? "saveError" : direct ? "actionError" : "submitError");
      }
    });
  }

  function translate() {
    const source = values.answerLanguage === "en" ? "answerEn" : "answerKn";
    const target = source === "answerEn" ? "answerKn" : "answerEn";
    if (!["en", "kn"].includes(values.answerLanguage) || !values[source].trim()) {
      setError("translateSource");
      return;
    }
    if (values[target].trim()) {
      setError("translateTarget");
      return;
    }
    void run(async () => {
      setError("");
      const controller = new AbortController();
      pendingTranslation.current = controller;
      try {
        const response = await authenticatedFetch("/api/translate", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
          body: JSON.stringify({ text: values[source], sourceLang: values.answerLanguage }),
        }, user);
        if (!response.ok) throw new Error("Translation failed");
        const { translated } = await response.json();
        if (typeof translated !== "string" || !translated.trim()) throw new Error("Translation unavailable");
        if (!controller.signal.aborted) change(target, translated);
      } catch {
        if (!controller.signal.aborted) setError("translateError");
      } finally { pendingTranslation.current = null; }
    });
  }

  function review(action) {
    if (!Object.keys(fields).every((field) => values[field].trim())) {
      setError("requiredAnswer");
      return;
    }
    setError("");
    if (action === "edit-submission") save(action);
    else setDialog("submit");
  }

  return <section className={`${staffPanel} space-y-3`}>
    {editable && <h2 className="font-semibold text-[var(--mobile-brand)]">{u.editor}</h2>}
    {draft && <p role="status" className="text-sm text-[#42566E]">{u.dirty} {storageFailed ? u.storageUnavailable : u.tabDraft}</p>}
    {error && <AuthError>{u[error] ?? t[error]}</AuthError>}
    {busy && <p role="status" className="text-sm">{u.submitting}</p>}
    {editable && !stale ? <>
      <AnswerFields values={values} onChange={change} disabled={busy || conflict} t={t} u={u} />
      <button type="button" className={secondaryButton} disabled={busy || conflict} onClick={translate}>{u.translate}</button>
      <p className="text-xs text-[#42566E]">{direct ? t.publishTranslateHint : u.translateHint}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondaryButton} disabled={busy || conflict} onClick={() => save("save-answer")}>{u.save}</button>
        <button type="button" className={staffPrimary} disabled={busy || conflict} onClick={() => review("submit-answer")}>{submitLabel}</button>
        {editorial && <button type="button" className={secondaryButton} disabled={busy || conflict}
          onClick={() => review("edit-submission")}>{t.actions["edit-submission"]}</button>}
      </div>
    </> : <>
      {draft && <h3 className="text-sm font-semibold">{u.serverCopy}</h3>}
      <AnswerText values={saved} t={t} />
      {draft && <>
        {stale && <p role="alert" className="text-sm text-amber-950">{u.stale}</p>}
        <h3 className="border-t pt-3 text-sm font-semibold">{u.localCopy}</h3>
        <AnswerText values={values} t={t} />
        <div className="flex flex-wrap gap-2">
          {retryPublication && <button type="button" className={secondaryButton} disabled={busy}
            onClick={() => review("submit-answer")}>{t.retryPublication}</button>}
          {editable && <button type="button" className={staffPrimary} disabled={busy} onClick={() => {
            keep({ version: q.version, values });
            setError("");
          }}>{u.useLocal}</button>}
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => setDialog("discard")}>{u.discard}</button>
        </div>
      </>}
    </>}
    <button type="button" className={secondaryButton} disabled={busy} onClick={() => refresh("")}>{t.refresh}</button>
    {dialog && <ConfirmationDialog mobile
      question={dialog === "submit"
        ? {
          title: direct ? t.confirmPublishAnswer : u.confirmSubmit,
          confirmLabel: submitLabel,
          message: direct
            ? [t.confirmations.publish, q.emailOnPublish && t.publishEmail].filter(Boolean).join(" ")
            : u.submitMessage,
        }
        : { title: u.confirmDiscard, confirmLabel: u.discard, message: u.discardMessage }}
      cancelLabel={t.cancel} onCancel={() => setDialog("")} onConfirm={() => {
        if (dialog === "submit") save("submit-answer");
        else { keep(null); setError(""); }
        setDialog("");
      }} />}
  </section>;
}

