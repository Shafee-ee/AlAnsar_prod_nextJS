"use client";

import { calendarCellView, WEEKDAY_LABELS } from "./calendarPresentation";

export default function HijriCalendarGrid({ data, mode, language = "en", selectedDate = "", reminderDates = new Set(), onSelectDate = () => {} }) {
  const weekdays = WEEKDAY_LABELS[language] ?? WEEKDAY_LABELS.en;
  const weeks = data?.weeks ?? [];
  return (
    <div role="grid" aria-label={language === "kn" ? "ಹಿಜ್ರಿ ಕ್ಯಾಲೆಂಡರ್" : "Hijri calendar"} className="min-w-0 overflow-hidden rounded-2xl border border-[#DCE4ED] bg-white">
      <div role="row" className="grid grid-cols-7 border-b border-[#DCE4ED] bg-[#F3F7FB]">
        {weekdays.map((weekday) => <div key={weekday} role="columnheader" className="min-w-0 whitespace-nowrap px-0.5 py-2 text-center text-[11px] font-bold leading-4 text-[#425D76]">{weekday}</div>)}
      </div>
      {weeks.map((week, weekIndex) => (
        <div key={`week-${weekIndex}`} role="row" className="grid grid-cols-7 border-b border-[#E8EDF2] last:border-b-0">
          {week.map((day, dayIndex) => {
            const view = calendarCellView(day, mode, language);
            return view ? (
              <div key={day.gregorianDate} role="gridcell" aria-label={view.ariaLabel} className={`relative min-w-0 h-[104px] overflow-hidden border-r border-[#E8EDF2] last:border-r-0 ${view.highlighted ? "bg-[#FFF8E8]" : "bg-white"} ${view.isToday ? "bg-[var(--mobile-selected)]" : ""} ${view.unavailable ? "bg-[#F4F6F8] text-[#7A8795]" : ""}`}>
                <button type="button" onClick={() => onSelectDate(day.gregorianDate)} aria-pressed={selectedDate === day.gregorianDate} className={`relative flex h-full w-full min-w-0 flex-col items-center overflow-hidden px-0.5 py-1.5 text-center ${selectedDate === day.gregorianDate ? "ring-2 ring-inset ring-[var(--mobile-interactive)]" : ""}`}>
                <span className={`block truncate font-serif text-[18px] font-bold leading-6 ${view.isToday ? "text-[var(--mobile-interactive)]" : "text-[#142C54]"}`}>{view.primary}</span>
                {mode === "gregorian" ? <><span className="block text-[11px] font-semibold leading-4 text-[#52677C]">{view.secondary}</span><span data-calendar-hijri-month="true" className="block break-words text-[10px] font-medium leading-3 text-[#52677C]">{view.monthName}</span></> : <span className="block whitespace-nowrap text-[10px] font-medium leading-4 text-[#52677C]">{view.secondary}</span>}
                {!view.unavailable && <span className={`absolute right-1 top-1 block size-1.5 rounded-full ${view.status === "estimated" ? "bg-[#C58A28]" : view.monthStartConfirmed ? "bg-[#218656]" : view.status === "historical" ? "bg-[#8B99A8]" : "bg-[#6C8EAC]"}`} aria-label={view.statusLabel} />}
                {view.unavailable && <span className="absolute right-1 top-1 block size-1.5 rounded-full bg-[#8B99A8]" aria-label={view.statusLabel} />}
                {reminderDates.has(day.gregorianDate) && <span className="absolute bottom-1 block size-1.5 rounded-full bg-[var(--mobile-interactive)]" aria-label={language === "kn" ? "ಜ್ಞಾಪನೆಗಳಿವೆ" : "Has reminders"} />}
                </button>
              </div>
            ) : <div key={`empty-${weekIndex}-${dayIndex}`} role="gridcell" aria-hidden="true" className="min-h-[67px] border-r border-[#E8EDF2] bg-[#FAFBFC] last:border-r-0" />;
          })}
        </div>
      ))}
    </div>
  );
}
