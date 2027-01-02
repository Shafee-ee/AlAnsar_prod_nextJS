"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileSurface } from "../../components/MobilePrimitives";
import { buildQuranMushafPages, quranMushafPageIndexForEntryId } from "../../../../lib/quranMushafPages.js";
import { quranReaderHref } from "../../../../lib/quranReaderNavigation.js";
import { addLocalDays, adjustQuranGoal, countCompletedGoalPages, createGoalPreview, continueGoalPage, dailyGoalProgress, endQuranGoal, inclusiveGoalDays, localDateKey, normalizeQuranJourney, startQuranGoal } from "../../../../lib/quranReadingGoals.js";

const PLAN_OPTIONS = ["ramadan", "15-days", "30-days", "60-days", "90-days", "own-pace"];

function translated(language, en, kn) { return language === "kn" ? kn : en; }

function planName(kind, language) {
  const names = {
    ramadan: ["Ramadan reading plan", "ರಮಝಾನ್ ಓದುವ ಯೋಜನೆ"],
    "15-days": ["Complete in 15 days", "15 ದಿನಗಳಲ್ಲಿ ಪೂರ್ಣಗೊಳಿಸಿ"],
    "30-days": ["Complete in 30 days", "30 ದಿನಗಳಲ್ಲಿ ಪೂರ್ಣಗೊಳಿಸಿ"],
    "60-days": ["Complete in 60 days", "60 ದಿನಗಳಲ್ಲಿ ಪೂರ್ಣಗೊಳಿಸಿ"],
    "90-days": ["Complete in 90 days", "90 ದಿನಗಳಲ್ಲಿ ಪೂರ್ಣಗೊಳಿಸಿ"],
    "own-pace": ["Read at my own pace", "ನನ್ನ ವೇಗದಲ್ಲಿ ಓದಿ"],
  };
  return (names[kind] || names["own-pace"])[language === "kn" ? 1 : 0];
}

function dateLabel(value, language) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(language === "kn" ? "kn-IN" : "en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(year, month - 1, day, 12));
}

export default function QuranJourneySection({ dataset, state, updateState }) {
  const { language } = useAppLanguage();
  const kn = language === "kn";
  const router = useRouter();
  const journey = useMemo(() => normalizeQuranJourney(state.quranJourney), [state.quranJourney]);
  const pageCount = countCompletedGoalPages(journey);
  const pages = useMemo(() => dataset ? buildQuranMushafPages(dataset) : [], [dataset]);
  const currentIndex = quranMushafPageIndexForEntryId(pages, state.entryId);
  const currentPage = currentIndex >= 0 ? pages[currentIndex]?.number || 1 : 1;
  const continuePage = continueGoalPage(journey, currentPage);
  const [today, setToday] = useState("");
  useEffect(() => { setToday(localDateKey()); }, []);
  const daily = dailyGoalProgress(journey, today);
  const [dialog, setDialog] = useState(null);
  const [kind, setKind] = useState("ramadan");
  const [ramadanDays, setRamadanDays] = useState(30);
  const [ownPages, setOwnPages] = useState(1);
  const [dueDate, setDueDate] = useState(addLocalDays(today, 29));
  const [showHistory, setShowHistory] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  function openCreate(adjusting = false) {
    const goal = journey.activeGoal;
    const selectedKind = adjusting && goal ? goal.kind : "ramadan";
    const start = adjusting && goal ? goal.startedOn : today;
    const selectedDays = adjusting && goal?.kind === "ramadan" ? goal.planDays : 30;
    setKind(selectedKind);
    setRamadanDays(selectedDays);
    setOwnPages(adjusting && goal?.kind === "own-pace" ? goal.pagesPerDay : 1);
    setDueDate(adjusting && goal ? goal.dueDate : addLocalDays(start, selectedKind === "15-days" ? 14 : selectedKind === "60-days" ? 59 : selectedKind === "90-days" ? 89 : selectedKind === "ramadan" ? 29 : 29));
    setDialog(adjusting ? "adjust" : "create");
  }

  const startDate = dialog === "adjust" && journey.activeGoal ? journey.activeGoal.startedOn : today;
  const presetDays = kind === "15-days" ? 15 : kind === "30-days" ? 30 : kind === "60-days" ? 60 : kind === "90-days" ? 90 : ramadanDays;
  const previewDue = kind === "own-pace" ? startDate : (kind === "ramadan" || dialog === "adjust" ? dueDate : addLocalDays(startDate, presetDays - 1));
  const preview = dialog === "adjust" && journey.activeGoal
    ? { ...journey.activeGoal, dueDate: previewDue, pagesPerDay: kind === "own-pace" ? ownPages : undefined }
    : createGoalPreview({ kind, startDate, dueDate: previewDue, planDays: presetDays, pagesPerDay: ownPages });
  const adjustmentDays = inclusiveGoalDays(today, previewDue);
  const previewTarget = dialog === "adjust" && journey.activeGoal
    ? kind === "own-pace" ? ownPages : Math.ceil(Math.max(0, 604 - pageCount) / Math.max(1, adjustmentDays))
    : preview?.initialDailyTarget;

  async function saveGoal() {
    if (!preview) return;
    const next = dialog === "adjust"
      ? adjustQuranGoal(journey, kind === "own-pace" ? { pagesPerDay: ownPages } : { dueDate: previewDue })
      : startQuranGoal(journey, preview);
    await updateState({ quranJourney: next });
    setDialog(null);
  }

  function continueReading() {
    const target = pages.find((page) => page.number === continuePage)?.ayahs[0];
    if (target) router.push(quranReaderHref(target.surah, target.number));
  }

  async function finishGoal() {
    await updateState({ quranJourney: endQuranGoal(journey) });
    setDialog(null);
    setConfirmEnd(false);
  }

  return <>
    <MobileSurface className="mx-3 mt-3 p-3 sm:mx-4" aria-label={kn ? "ನನ್ನ ಕುರ್‌ಆನ್ ಪ್ರಯಾಣ" : "My Quran journey"}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">{translated(language, "My Quran journey", "ನನ್ನ ಕುರ್‌ಆನ್ ಪ್ರಯಾಣ")}</h2>
          {journey.activeGoal ? <>
            <p className="mt-1 text-xs text-[var(--mobile-text-secondary)]">{planName(journey.activeGoal.kind, language)}</p>
            <div className="mt-2 flex items-baseline justify-between gap-2 text-xs"><span>{translated(language, `${pageCount} of 604 distinct pages`, `604 ಪುಟಗಳಲ್ಲಿ ${pageCount} ವಿಭಿನ್ನ ಪುಟಗಳು`)}</span><span className="font-semibold tabular-nums">{pageCount ? Math.max(1, Math.round(pageCount / 604 * 100)) : 0}%</span></div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--mobile-surface-secondary)]"><div className="h-full rounded-full bg-[var(--mobile-quran-accent)]" style={{ width: `${pageCount ? Math.max(0.5, pageCount / 604 * 100) : 0}%` }} /></div>
            <p className="mt-2 text-xs text-[var(--mobile-text-secondary)]">
              {daily.target > 0
                ? translated(language, `Today: ${daily.completed} of ${daily.target} pages`, `ಇಂದು: ${daily.target} ಪುಟಗಳಲ್ಲಿ ${daily.completed} ಪುಟಗಳು`)
                : translated(language, "All pages are confirmed.", "ಎಲ್ಲಾ ಪುಟಗಳು ದೃಢೀಕರಿಸಲ್ಪಟ್ಟಿವೆ.")}
              {daily.overdue && <span className="block">{translated(language, `Today's target is adjusted to ${daily.target} pages based on what remains.`, `ಉಳಿದಿರುವ ಓದಿನ ಆಧಾರದಲ್ಲಿ ಇಂದಿನ ಗುರಿಯನ್ನು ${daily.target} ಪುಟಗಳಿಗೆ ಸರಿಹೊಂದಿಸಲಾಗಿದೆ.`)}</span>}
            </p>
            {journey.activeGoal.kind !== "own-pace" && <p className="mt-1 text-[11px] text-[var(--mobile-text-muted)]">{translated(language, `Finish by ${dateLabel(journey.activeGoal.dueDate, language)}`, `${dateLabel(journey.activeGoal.dueDate, language)}ರೊಳಗೆ ಪೂರ್ಣಗೊಳಿಸಿ`)}</p>}
          </> : journey.recentCompletionId ? <p className="mt-1 text-xs text-[var(--mobile-text-secondary)]">{translated(language, `Completed all 604 pages on ${dateLabel(journey.completionHistory.find((item) => item.id === journey.recentCompletionId)?.completedOn || today, language)}.`, `${dateLabel(journey.completionHistory.find((item) => item.id === journey.recentCompletionId)?.completedOn || today, language)}ರಂದು ಎಲ್ಲಾ 604 ಪುಟಗಳು ಪೂರ್ಣಗೊಂಡವು.`)}</p>
            : <p className="mt-1 text-xs text-[var(--mobile-text-secondary)]">{translated(language, "Set a reading plan that suits your pace.", "ನಿಮ್ಮ ವೇಗಕ್ಕೆ ತಕ್ಕ ಓದುವ ಯೋಜನೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.")}</p>}
        </div>
      </div>
      {journey.activeGoal ? <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={continueReading} disabled={!continuePage} className="min-h-10 rounded-lg bg-[var(--mobile-interactive)] px-3 text-xs font-semibold text-[var(--mobile-on-brand)] disabled:opacity-50">{translated(language, `Continue reading · Page ${continuePage || 604}`, `ಓದುವುದನ್ನು ಮುಂದುವರಿಸಿ · ಪುಟ ${continuePage || 604}`)}</button>
        <button type="button" onClick={() => openCreate(true)} className="min-h-10 rounded-lg px-2 text-xs font-semibold text-[var(--mobile-quran-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{translated(language, "Adjust goal", "ಗುರಿ ಬದಲಾಯಿಸಿ")}</button>
        <button type="button" onClick={() => setConfirmEnd(true)} className="min-h-10 rounded-lg px-2 text-xs text-[var(--mobile-text-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{translated(language, "End goal", "ಗುರಿ ಮುಗಿಸಿ")}</button>
      </div> : <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => openCreate(false)} className="min-h-10 rounded-lg bg-[var(--mobile-interactive)] px-3 text-xs font-semibold text-[var(--mobile-on-brand)]">{journey.recentCompletionId ? translated(language, "Start another reading", "ಮತ್ತೊಂದು ಓದು ಪ್ರಾರಂಭಿಸಿ") : translated(language, "Start reading goal", "ಓದುವ ಗುರಿ ಪ್ರಾರಂಭಿಸಿ")}</button>
        {journey.recentCompletionId && <span role="status" className="text-xs text-[var(--mobile-quran-accent)]">{translated(language, "604 pages confirmed", "604 ಪುಟಗಳು ದೃಢೀಕರಿಸಲ್ಪಟ್ಟಿವೆ")}</span>}
      </div>}
      {journey.completionHistory.length > 0 && <div className="mt-2 border-t border-[var(--mobile-divider)] pt-2">
        <button type="button" aria-expanded={showHistory} onClick={() => setShowHistory((value) => !value)} className="min-h-9 text-xs font-semibold text-[var(--mobile-quran-accent)]">{translated(language, "Reading history", "ಓದಿನ ಇತಿಹಾಸ")} · {journey.completionHistory.length}</button>
        {showHistory && <ul className="space-y-1 text-xs text-[var(--mobile-text-secondary)]">{[...journey.completionHistory].reverse().map((item) => <li key={item.id}>{planName(item.kind, language)} · {dateLabel(item.completedOn, language)} · {item.pageCount}/604</li>)}</ul>}
      </div>}
    </MobileSurface>

    {(dialog || confirmEnd) && <div className="fixed inset-0 z-[150] flex items-end justify-center bg-black/50 p-2 sm:items-center" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setDialog(null); setConfirmEnd(false); } }}>
      <section role="dialog" aria-modal="true" aria-labelledby="quran-goal-dialog-title" className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-page)] p-4 pb-[calc(var(--mobile-safe-bottom)+1rem)] text-[var(--mobile-text)] shadow-2xl">
        <h2 id="quran-goal-dialog-title" className="text-base font-semibold">{confirmEnd ? translated(language, "End this reading goal?", "ಈ ಓದುವ ಗುರಿಯನ್ನು ಮುಗಿಸುವುದೇ?") : dialog === "adjust" ? translated(language, "Adjust reading goal", "ಓದುವ ಗುರಿಯನ್ನು ಬದಲಾಯಿಸಿ") : translated(language, "Choose a reading goal", "ಓದುವ ಗುರಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ")}</h2>
        {confirmEnd ? <>
          <p className="mt-2 text-sm text-[var(--mobile-text-secondary)]">{translated(language, "Confirmed pages will be kept in this journey. You can start a new goal at any time.", "ದೃಢೀಕರಿಸಿದ ಪುಟಗಳು ಈ ಪ್ರಯಾಣದಲ್ಲಿ ಉಳಿಯುತ್ತವೆ. ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಹೊಸ ಗುರಿ ಪ್ರಾರಂಭಿಸಬಹುದು.")}</p>
          <div className="mt-4 flex gap-2"><button type="button" onClick={() => setConfirmEnd(false)} className="min-h-11 flex-1 rounded-lg border border-[var(--mobile-border)]">{translated(language, "Keep goal", "ಗುರಿ ಮುಂದುವರಿಸಿ")}</button><button type="button" onClick={() => void finishGoal()} className="min-h-11 flex-1 rounded-lg bg-[var(--mobile-interactive)] font-semibold text-[var(--mobile-on-brand)]">{translated(language, "End goal", "ಗುರಿ ಮುಗಿಸಿ")}</button></div>
        </> : <>
          {dialog !== "adjust" && <div className="mt-3 grid grid-cols-2 gap-2">{PLAN_OPTIONS.map((option) => <button key={option} type="button" aria-pressed={kind === option} onClick={() => { setKind(option); if (option === "ramadan") setDueDate(addLocalDays(today, ramadanDays - 1)); }} className={`min-h-11 rounded-lg border px-2 text-left text-xs font-medium ${kind === option ? "border-[var(--mobile-quran-accent)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}>{planName(option, language)}</button>)}</div>}
          {dialog === "adjust" && <p className="mt-2 text-sm font-medium">{planName(kind, language)}</p>}
          {kind === "ramadan" && dialog !== "adjust" && <div className="mt-3 space-y-3">
            <fieldset><legend className="text-xs font-medium">{translated(language, "Plan length", "ಯೋಜನೆಯ ಅವಧಿ")}</legend><div className="mt-1 flex gap-2">{[29, 30].map((days) => <button key={days} type="button" aria-pressed={ramadanDays === days} onClick={() => { setRamadanDays(days); setDueDate(addLocalDays(startDate, days - 1)); }} className={`min-h-10 flex-1 rounded-lg border text-xs ${ramadanDays === days ? "border-[var(--mobile-quran-accent)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}>{days} {translated(language, "days", "ದಿನಗಳು")}</button>)}</div></fieldset>
            <label className="block text-xs">{translated(language, "Finish date", "ಪೂರ್ಣಗೊಳಿಸುವ ದಿನಾಂಕ")}<input type="date" min={dialog === "adjust" ? today : startDate} value={dueDate} onChange={(event) => { setDueDate(event.target.value); if (dialog !== "adjust") setRamadanDays(inclusiveGoalDays(startDate, event.target.value)); }} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-sm" /></label>
          </div>}
          {dialog === "adjust" && kind !== "own-pace" && <label className="mt-3 block text-xs">{translated(language, "New completion date", "ಹೊಸ ಪೂರ್ಣಗೊಳಿಸುವ ದಿನಾಂಕ")}<input type="date" min={today} value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-sm" /></label>}
          {kind === "own-pace" && <label className="mt-3 block text-xs">{translated(language, "Pages to read each day", "ಪ್ರತಿದಿನ ಓದುವ ಪುಟಗಳು")}<input type="number" min="1" max="604" value={ownPages} onChange={(event) => setOwnPages(Number(event.target.value))} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-sm" /></label>}
          {preview && (kind === "own-pace" || inclusiveGoalDays(startDate, previewDue) > 0) ? <p className="mt-3 rounded-xl bg-[var(--mobile-surface-secondary)] px-3 py-3 text-sm">{translated(language, `Daily target: about ${previewTarget} pages.`, `ದೈನಂದಿನ ಗುರಿ: ಸುಮಾರು ${previewTarget} ಪುಟಗಳು.`)}{kind !== "own-pace" && <span className="mt-1 block text-xs text-[var(--mobile-text-secondary)]">{translated(language, `Finish by ${dateLabel(previewDue, language)}.`, `${dateLabel(previewDue, language)}ರೊಳಗೆ ಪೂರ್ಣಗೊಳಿಸಿ.`)}</span>}</p> : <p role="alert" className="mt-3 text-xs text-[var(--mobile-error)]">{translated(language, "Choose a valid plan date and daily target.", "ಮಾನ್ಯ ಯೋಜನಾ ದಿನಾಂಕ ಮತ್ತು ದೈನಂದಿನ ಗುರಿ ಆಯ್ಕೆಮಾಡಿ.")}</p>}
          <div className="mt-4 flex gap-2"><button type="button" onClick={() => setDialog(null)} className="min-h-11 flex-1 rounded-lg border border-[var(--mobile-border)]">{translated(language, "Cancel", "ರದ್ದುಮಾಡಿ")}</button><button type="button" disabled={!preview || (kind !== "own-pace" && inclusiveGoalDays(startDate, previewDue) < 1)} onClick={() => void saveGoal()} className="min-h-11 flex-1 rounded-lg bg-[var(--mobile-interactive)] font-semibold text-[var(--mobile-on-brand)] disabled:opacity-50">{dialog === "adjust" ? translated(language, "Save changes", "ಬದಲಾವಣೆ ಉಳಿಸಿ") : translated(language, "Start goal", "ಗುರಿ ಪ್ರಾರಂಭಿಸಿ")}</button></div>
        </>}
      </section>
    </div>}
  </>;
}
