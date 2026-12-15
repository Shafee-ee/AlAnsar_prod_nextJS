"use client";

import { useEffect, useId, useRef, useState } from "react";

export const field = "mt-1 block min-h-12 w-full min-w-0 rounded-lg border border-slate-400 bg-white px-3 py-2 text-base text-slate-950";
export const secondary = "inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-slate-800 disabled:opacity-50";
export const primary = "inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
export const panel = "min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";

export { monthNames } from "@/lib/hijriDateLabel";

export function SearchSelect({ label, options, value, onChange, required = false }) {
  const id = useId();
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const matches = options.filter((option) => (option.search ?? option.label).toLowerCase().includes(term));
  const current = options.find((option) => option.value === value);
  const choices = current && !matches.includes(current) ? [current, ...matches] : matches;

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="font-medium">{label}</label>
      <input className={field} type="search" aria-label={`Search ${label.toLowerCase()}`} placeholder={`Search ${label.toLowerCase()}`}
        value={search} onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
      <select id={id} className={field} value={value} required={required} onChange={(event) => onChange(event.target.value)}>
        <option value="">{matches.length ? "Select an option" : "No matches"}</option>
        {choices.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  );
}

export function ConfirmationDialog({ question, onCancel, onConfirm, children, cancelLabel = "Cancel", mobile = false, confirmClassName = primary, confirmDisabled = false, cancelDisabled = false, busyLabel = "Processing…" }) {
  const dialog = useRef(null);
  const previousFocus = useRef(null);
  const id = useId();
  useEffect(() => {
    const element = dialog.current;
    previousFocus.current = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      previousFocus.current?.focus?.();
    };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={id} onCancel={(event) => {
      event.preventDefault();
      onCancel();
    }} className={`${mobile
      ? "fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-[430px] overflow-y-auto rounded-2xl border border-[#DCE4ED] bg-[#FCFCFD] p-5 text-[#142C54] shadow-xl backdrop:bg-[#071B32]/60"
      : "fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-slate-950 shadow-xl backdrop:bg-slate-950/60"}`}>
      <h3 id={id} className={`text-lg font-semibold ${mobile ? "text-[#104B84]" : ""}`}>{question.title}</h3>
      <p className={`mt-2 break-words text-sm leading-relaxed ${mobile ? "text-[#42566E]" : "text-slate-700"}`}>{question.message}</p>
      {children}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className={secondary} onClick={onCancel} autoFocus disabled={cancelDisabled}>{cancelLabel}</button>
        <button type="button" className={confirmClassName} onClick={onConfirm} disabled={confirmDisabled}>{confirmDisabled ? busyLabel : question.confirmLabel}</button>
      </div>
    </dialog>
  );
}
