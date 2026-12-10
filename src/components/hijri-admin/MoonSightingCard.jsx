"use client";

import { useEffect, useRef } from "react";
import { hijriDateLabel, hijriMonthLabel } from "@/lib/hijriDateLabel";
import { panel, secondary } from "./controls";
import { mobileCalendarCopy } from "./mobileCopy";

const status = { pending: "Awaiting confirmation", confirmed: "Sighting confirmed", defaulted: "Completing 30 days" };

export function datePreview(day29, offset, language) {
  const date = new Date(`${day29}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return new Intl.DateTimeFormat(language === "kn" ? "kn-IN" : "en-GB", { dateStyle: "long", timeZone: "UTC" }).format(date);
}

export default function MoonSightingCard({ authority, cities, busy, ask, showHistory, mobileLanguage, focused, children }) {
  const { calendar, current, setupIssue } = authority;
  const t = mobileCalendarCopy[mobileLanguage];
  const card = useRef(null);
  useEffect(() => {
    if (!focused) return;
    const frame = requestAnimationFrame(() => {
      card.current?.scrollIntoView({ block: "start" });
      card.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focused]);
  const nextMonth = current && hijriMonthLabel(current.hijriMonth % 12 + 1,
    current.hijriYear + (current.hijriMonth === 12 ? 1 : 0), mobileLanguage);
  const day29 = current?.reminders.day29.civilDate;
  const confirmed = current?.month.decisionStatus === "confirmed";
  const open = current?.reminders.day29.due;
  const earlyStart = day29 && datePreview(day29, 1, mobileLanguage);
  const day29Opening = current?.reminders.day29.opensAt;
  const openingTime = t && Number.isFinite(day29Opening) && new Intl.DateTimeFormat(
    mobileLanguage === "kn" ? "kn-IN" : "en-GB", { timeStyle: "short", timeZone: calendar.timeZone },
  ).format(day29Opening);
  const projectedStart = day29 && datePreview(day29, current.month.expectedLength - 28, mobileLanguage);

  function review() {
    ask({ title: t?.dialogTitle ?? "Confirm moon sighting?",
      message: t?.dialogMessage(nextMonth, calendar.authorityName, earlyStart, calendar.timeZone) ?? `1 ${nextMonth} will begin at the ${calendar.authorityName} rollover on ${earlyStart} (${calendar.timeZone}).`,
      confirmLabel: t?.save ?? "Save sighting",
      payload: { action: "confirm", calendarId: calendar.id, revision: calendar.revision, month: current.month.id.split(":")[1] } });
  }

  return (
    <section ref={card} tabIndex={focused ? -1 : undefined} aria-label={focused ? calendar.authorityName : undefined}
      className={t ? "min-w-0 space-y-3 rounded-2xl border border-[#DCE4ED] bg-white p-3.5 focus:outline-[#0C5598]" : panel}>
      <header>
        <h3 className={`break-words text-lg font-semibold ${t ? "text-[#142C54]" : "text-slate-950"}`}>{calendar.authorityName}</h3>
        <p className="mt-1 break-words text-sm text-slate-700">{t?.cities ?? "Cities"} · {cities.map(({ name }) => name).join(", ") || (t?.noCities ?? "Setup required")}</p>
      </header>
      {current ? <>
        <dl className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 rounded-lg bg-slate-50 p-3 sm:p-4">
          <div><dt className="text-sm text-slate-700">{t?.current ?? "Current Hijri date"}</dt>
            <dd className="mt-1 font-semibold text-slate-950">{hijriDateLabel(current, mobileLanguage)}</dd></div>
          <div><dt className="text-sm text-slate-700">{t?.upcoming ?? "Upcoming month"}</dt><dd className="mt-1 font-semibold text-slate-950">{nextMonth}</dd></div>
        </dl>
        <button type="button" role="switch" aria-checked={confirmed} disabled={busy || !open} onClick={review}
          className={t && open
            ? "flex min-h-12 w-full items-center justify-between gap-3 rounded-xl bg-[#0C5598] px-3 py-2 text-left text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C5598] disabled:opacity-60"
            : "flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border border-slate-300 px-3 py-2 text-left text-sm font-semibold text-slate-950 enabled:hover:border-blue-800 disabled:bg-slate-50 disabled:text-slate-600"}>
          {t?.action ?? "Moon sighting confirmed"}
          <span aria-hidden="true" className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 ${confirmed ? "justify-end bg-blue-800" : "bg-slate-500"}`}>
            <span className="size-5 rounded-full bg-white" />
          </span>
        </button>
        <div className="space-y-1 text-sm text-slate-700">
          <p className="font-semibold text-slate-950">{(t ?? status)[current.month.decisionStatus]}</p>
          {t ? <>
            {!confirmed && <p>{open ? t.open : t.closed}</p>}
            <dl className="space-y-1">
              <div><dt className="inline">{t.confirmationDate} · </dt><dd className="inline font-semibold">{datePreview(day29, 0, mobileLanguage)}{openingTime && ` · ${openingTime}`}</dd></div>
              <div><dt className="inline">{t.confirmedStart} · </dt><dd className="inline font-semibold">{earlyStart}</dd></div>
              <div><dt className="inline">{t.automaticStart} · </dt><dd className="inline font-semibold">{datePreview(day29, 2, mobileLanguage)}</dd></div>
            </dl>
            {!confirmed && <p>{t.automatic}</p>}
          </> : <>
            <p>1 {nextMonth} begins at rollover on <strong>{projectedStart}</strong>{open ? " without a confirmed sighting." : "."}</p>
            {open && <p>With a confirmed sighting · <strong>{earlyStart}</strong></p>}
          </>}
          <p className="break-words">{calendar.timeZone}</p>
        </div>
      </> : <p role="status" className="break-words">{t?.setupIssue ?? `Setup required · ${setupIssue}`}</p>}
      <button type="button" className={secondary} disabled={busy} aria-expanded={t ? Boolean(children) : undefined} onClick={showHistory}>{t?.history ?? "Confirmation history"}</button>
      {children}
    </section>
  );
}
