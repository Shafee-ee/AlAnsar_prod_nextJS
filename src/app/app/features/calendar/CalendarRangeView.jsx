"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, LoaderCircle, RefreshCw } from "lucide-react";
import { hijriDateLabel } from "@/lib/hijriDateLabel";
import { calendarStatusItems, calendarTitle, formatGregorianDate } from "./calendarPresentation";
import HijriCalendarGrid from "./HijriCalendarGrid";
import CalendarReminderManager from "./CalendarReminderManager.jsx";
import { readCalendarReminders } from "./calendarReminders.js";

const copy = {
  en: { back: "Back", calendar: "Islamic Calendar", currentDate: "Current Hijri date", gregorian: "Gregorian", hijri: "Hijri", previous: "Previous month", next: "Next month", today: "Today", loading: "Loading calendar…", refreshing: "Updating calendar…", error: "The calendar is unavailable.", retry: "Try again", empty: "No calendar dates are available.", gregorianDate: "Gregorian date", estimated: "Estimated dates may vary with local moon sightings." },
  kn: { back: "ಹಿಂದೆ", calendar: "ಇಸ್ಲಾಮಿಕ್ ಕ್ಯಾಲೆಂಡರ್", currentDate: "ಪ್ರಸ್ತುತ ಹಿಜ್ರಿ ದಿನಾಂಕ", gregorian: "ಗ್ರೆಗೋರಿಯನ್", hijri: "ಹಿಜ್ರಿ", previous: "ಹಿಂದಿನ ತಿಂಗಳು", next: "ಮುಂದಿನ ತಿಂಗಳು", today: "ಇಂದು", loading: "ಕ್ಯಾಲೆಂಡರ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ…", refreshing: "ಕ್ಯಾಲೆಂಡರ್ ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ…", error: "ಕ್ಯಾಲೆಂಡರ್ ಲಭ್ಯವಿಲ್ಲ.", retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", empty: "ಕ್ಯಾಲೆಂಡರ್ ದಿನಾಂಕಗಳು ಲಭ್ಯವಿಲ್ಲ.", gregorianDate: "ಗ್ರೆಗೋರಿಯನ್ ದಿನಾಂಕ", estimated: "ಸ್ಥಳೀಯ ಚಂದ್ರದರ್ಶನದ ಪ್ರಕಾರ ಅಂದಾಜು ದಿನಾಂಕಗಳು ಬದಲಾಗಬಹುದು." },
};

function StatusLegend({ data, language }) {
  const statuses = calendarStatusItems(data, language);
  const indicator = { estimated: "bg-[#C58A28]", confirmed: "bg-[#218656]", historical: "bg-[#8B99A8]", provisional: "bg-[#6C8EAC]", "length-provisional": "bg-[#8B99A8]" };
  return <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] leading-4 text-[#52677C]" aria-label={language === "kn" ? "ಸ್ಥಿತಿ" : "Calendar status"}>
    {statuses.map(({ key, label }) => <span key={key} className="inline-flex items-center gap-1 whitespace-nowrap"><span className={`size-1.5 shrink-0 rounded-full ${indicator[key] || indicator.provisional}`} aria-hidden="true" />{label}</span>)}
  </div>;
}

export default function CalendarRangeView({ data, current, cityName, city, resolveFastingTiming, mode, language = "en", loading, refreshing, error, retry, onBack, onPrevious, onNext, onModeChange, onToday, canPrevious = true, canNext = true }) {
  const t = copy[language] ?? copy.en;
  const title = data ? calendarTitle(data, mode, language) : t.calendar;
  const [selectedDate, setSelectedDate] = useState("");
  const [openReminderRequest, setOpenReminderRequest] = useState(0);
  const [reminders, setReminders] = useState(() => ({ version: 1, reminders: [] }));
  useEffect(() => {
    if (!data?.days?.length) return;
    setSelectedDate((selected) => data.days.some((day) => day?.gregorianDate === selected) ? selected : (data.current?.gregorianDate || data.days.find((day) => day?.gregorianDate)?.gregorianDate || ""));
  }, [data]);
  useEffect(() => {
    const refresh = () => setReminders(readCalendarReminders());
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("alansar:calendar-reminders-changed", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("alansar:calendar-reminders-changed", refresh);
    };
  }, []);
  const selectedDay = useMemo(() => data?.days?.find((day) => day?.gregorianDate === selectedDate) || null, [data, selectedDate]);
  const reminderDates = useMemo(() => new Set(reminders.reminders.map((reminder) => reminder.date)), [reminders]);
  function selectCalendarDate(date) {
    setSelectedDate(date);
    setOpenReminderRequest((request) => request + 1);
  }
  return (
    <main className="min-h-[calc(100dvh-150px)] min-w-0 overflow-hidden bg-gradient-to-b from-[#0B477F] via-[#E8EFF5] via-45 to-[#F6F8FA] px-[14px] pb-10 text-[#27364A]">
      <header className="flex items-center gap-3 pb-3 pt-2 text-white">
        <button type="button" onClick={onBack} aria-label={t.back} className="grid size-10 shrink-0 place-items-center rounded-full border border-white/35 active:bg-white/20"><ArrowLeft size={19} /></button>
        <div className="min-w-0"><h1 className="truncate font-serif text-[25px] font-semibold leading-8">{t.calendar}</h1><p className="truncate text-xs text-white/85">{cityName}</p></div>
      </header>

      {loading && !data ? <CalendarMessage loading text={t.loading} /> : error && !data ? <CalendarMessage error text={error.message || t.error} retry={retry} retryLabel={t.retry} /> : !data ? <CalendarMessage text={t.empty} /> : (
        <div className="space-y-3">
          {error && <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-[#E7CACA] bg-[#FFF7F7] px-3 py-2 text-xs text-[#8A3434]"><span>{error.message || t.error}</span><button type="button" onClick={retry} className="min-h-9 shrink-0 rounded-full border border-[#C87B7B] px-3 font-semibold">{t.retry}</button></div>}
          <section className="rounded-[23px] border border-[#DCE4ED] border-t-[#E8C77D] bg-[#FCFCFD] p-3 shadow-[0_9px_24px_rgba(20,44,84,0.14)]">
            <div className="flex items-center justify-end">{refreshing && <RefreshCw size={17} className="shrink-0 animate-spin text-[var(--mobile-interactive)]" aria-label={t.refreshing} />}</div>
            <div className="grid grid-cols-2 gap-2"><div className="min-w-0 rounded-xl bg-[var(--mobile-selected)] px-3 py-2"><span className="block text-[10px] font-semibold uppercase tracking-wide text-[#52677C]">{t.currentDate}</span><strong className="mt-0.5 block break-words font-serif text-base leading-5 text-[var(--mobile-brand)]">{current ? hijriDateLabel({ hijriDay: current.hijriDay, hijriMonth: current.hijriMonth, hijriYear: current.hijriYear }, language) : "—"}</strong></div><div className="min-w-0 rounded-xl bg-[#F3F7FB] px-3 py-2"><span className="block text-[10px] font-semibold uppercase tracking-wide text-[#52677C]">{t.gregorianDate}</span><strong className="mt-0.5 block break-words text-sm leading-5 text-[#142C54]">{formatGregorianDate(current?.gregorianDate, language)}</strong></div></div>
            <div className="mt-2"><StatusLegend data={data} language={language} />{data.source.kind === "estimated" && <p className="mt-2 text-[11px] leading-4 text-[#7A5A20]">{t.estimated}</p>}</div>
          </section>

          <section aria-label={t.calendar} className="rounded-[23px] border border-[#DCE4ED] bg-[#FCFCFD] p-2.5 shadow-[0_6px_18px_rgba(20,44,84,0.11)]">
            <div className="flex items-center justify-between gap-1 pb-2"><button type="button" onClick={onPrevious} disabled={!canPrevious || loading} aria-label={t.previous} className="grid size-10 place-items-center rounded-full border border-[#DCE4ED] text-[var(--mobile-brand)] active:bg-[var(--mobile-selected)] disabled:cursor-not-allowed disabled:text-[#AAB5C0]"><ChevronLeft size={19} /></button><h2 className="min-w-0 truncate text-center font-serif text-lg font-bold text-[var(--mobile-brand)]">{title}</h2><button type="button" onClick={onNext} disabled={!canNext || loading} aria-label={t.next} className="grid size-10 place-items-center rounded-full border border-[#DCE4ED] text-[var(--mobile-brand)] active:bg-[var(--mobile-selected)] disabled:cursor-not-allowed disabled:text-[#AAB5C0]"><ChevronRight size={19} /></button></div>
            <div className="mb-2 flex items-center justify-between gap-2"><div role="group" aria-label={language === "kn" ? "ಕ್ಯಾಲೆಂಡರ್ ವೀಕ್ಷಣೆ" : "Calendar view"} className="grid grid-cols-2 overflow-hidden rounded-lg border border-[#DCE4ED] text-[11px] font-semibold"><button type="button" onClick={() => onModeChange("gregorian")} disabled={!data || loading} aria-pressed={mode === "gregorian"} className={`min-h-9 px-2 ${mode === "gregorian" ? "bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "bg-white text-[#425D76]"} disabled:cursor-not-allowed disabled:opacity-60`}>{t.gregorian}</button><button type="button" onClick={() => onModeChange("hijri")} disabled={!data || loading} aria-pressed={mode === "hijri"} className={`min-h-9 px-2 ${mode === "hijri" ? "bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "bg-white text-[#425D76]"} disabled:cursor-not-allowed disabled:opacity-60`}>{t.hijri}</button></div><button type="button" onClick={onToday} disabled={!data || loading} className="min-h-9 rounded-lg border border-[#DCE4ED] px-3 text-[11px] font-semibold text-[var(--mobile-brand)] active:bg-[var(--mobile-selected)] disabled:cursor-not-allowed disabled:opacity-60">{t.today}</button></div>
            <HijriCalendarGrid data={data} mode={mode} language={language} selectedDate={selectedDate} reminderDates={reminderDates} onSelectDate={selectCalendarDate} />
          </section>
          {selectedDay && city && <CalendarReminderManager selectedDay={selectedDay} city={city} language={language} state={reminders} setState={setReminders} resolveFastingTiming={resolveFastingTiming} openRequest={openReminderRequest} />}
        </div>
      )}
    </main>
  );
}

function CalendarMessage({ loading, error, text, retry, retryLabel }) {
  return <div role={error ? "alert" : "status"} className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-[23px] border border-[#DCE4ED] bg-[#FCFCFD] p-5 text-center text-sm text-[#425D76] shadow-[0_9px_24px_rgba(20,44,84,0.12)]">{loading && <LoaderCircle size={22} className="animate-spin text-[var(--mobile-interactive)]" aria-hidden="true" />}<span>{text}</span>{error && <button type="button" onClick={retry} className="min-h-11 rounded-full bg-[var(--mobile-interactive)] px-4 font-semibold text-[var(--mobile-on-brand)]">{retryLabel}</button>}</div>;
}
