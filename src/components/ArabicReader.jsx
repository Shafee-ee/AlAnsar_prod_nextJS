"use client";

import { ArrowLeft, ArrowRight, Bookmark, Copy, Minus, MoreHorizontal, Moon, Plus, RotateCcw, Share2, Sun, Vibrate } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { devotionalReaderText } from "@/lib/devotionalReaderText";
import { getDevotionalCounterProgress, getVerifiedRepetitionCounts, incrementDevotionalCounter, resetDevotionalCounter, setDevotionalCounterHaptics, setDevotionalCounterTarget, undoDevotionalCounter } from "@/lib/devotionalCounter";

export default function ArabicReader({ entry, categoryLabel, language, previous, next, onPrevious, onNext, state, updateState, isSaved, onToggleSaved, onBack }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const [counterOpen, setCounterOpen] = useState(false);
  const [targetDraft, setTargetDraft] = useState("");
  const fontSize = Number.isFinite(state.fontSize) ? state.fontSize : 26;
  const dark = state.background === "dark";
  const background = state.background === "sepia" ? "bg-[#F5EBD8] text-[#3D3022]" : dark ? "bg-[#101E2B] text-[#F6F0E4]" : "bg-[var(--mobile-surface)] text-[var(--mobile-text)]";
  const control = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-current/15 px-3 text-sm font-semibold";
  const savedLabel = language === "kn" ? (isSaved ? "ಉಳಿಸಲಾಗಿದೆ" : "ಉಳಿಸಿ") : (isSaved ? "Saved" : "Save");
  const copyText = useMemo(() => devotionalReaderText(entry, language), [entry, language]);
  const progressById = state.devotionalProgressById || {};
  const progress = getDevotionalCounterProgress(progressById, entry.contentId);
  const repetitionCounts = useMemo(() => getVerifiedRepetitionCounts(entry), [entry]);

  useEffect(() => setTargetDraft(progress.target === null ? "" : String(progress.target)), [entry.contentId, progress.target]);

  useEffect(() => {
    const speed = Number(state.autoScrollSpeed) || 0;
    if (speed <= 0) return undefined;
    const timer = window.setInterval(() => window.scrollBy({ top: speed * 0.45, behavior: "auto" }), 50);
    return () => window.clearInterval(timer);
  }, [state.autoScrollSpeed]);

  async function copyArabic() {
    try { await navigator.clipboard.writeText(copyText); setMessage(language === "kn" ? "ಅರಬಿ ಪಠ್ಯ ನಕಲಿಸಲಾಗಿದೆ." : "Arabic text copied."); }
    catch { setMessage(language === "kn" ? "ನಕಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ." : "Copy is unavailable on this device."); }
  }

  async function shareArabic() {
    const title = language === "kn" ? entry.headingKn : entry.headingEn;
    const text = `${title}\n\n${copyText}`;
    try {
      if (navigator.share) await navigator.share({ title, text });
      else await navigator.clipboard.writeText(text);
      setMessage(language === "kn" ? "ಹಂಚಿಕೊಳ್ಳಲು ಸಿದ್ಧವಾಗಿದೆ." : navigator.share ? "Shared." : "Title and Arabic text copied.");
    } catch (error) { if (error?.name !== "AbortError") setMessage(language === "kn" ? "ಹಂಚಿಕೊಳ್ಳಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ." : "Sharing is unavailable on this device."); }
  }

  async function countOnce() {
    const date = new Date();
    const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const next = incrementDevotionalCounter(progressById, entry.contentId, dateKey);
    await updateState({ devotionalProgressById: next });
    if (progress.hapticsEnabled) {
      try { const { Haptics, ImpactStyle } = await import("@capacitor/haptics"); await Haptics.impact({ style: ImpactStyle.Light }); }
      catch { try { navigator.vibrate?.(8); } catch {} }
    }
  }

  function savePersonalTarget(event) {
    event.preventDefault();
    const clean = targetDraft.trim();
    const target = clean ? Number(clean) : null;
    if (target !== null && (!/^\d+$/.test(clean) || !Number.isSafeInteger(target) || target <= 0)) return;
    void updateState({ devotionalProgressById: setDevotionalCounterTarget(progressById, entry.contentId, target) });
  }

  const counterAction = <button type="button" aria-expanded={counterOpen} aria-controls="devotional-counter" onClick={() => setCounterOpen((open) => !open)} className={`${control} border-current/15`}><Plus size={16} />{language === "kn" ? "ಎಣಿಕೆ" : "Counter"}<span className="tabular-nums">{progress.count}</span></button>;

  return <article className={`al-library-reader overflow-hidden rounded-2xl border border-[var(--mobile-border)] ${background}`}>
    <header className={`border-b border-current/10 px-4 py-3 ${focusMode ? "flex items-center justify-between" : ""}`}>
      {focusMode ? <><button type="button" className={`${control} border-current/15`} onClick={() => setFocusMode(false)}>{language === "kn" ? "ಗಮನ ಓದಿನಿಂದ ಹೊರಬನ್ನಿ" : "Exit focus"}</button><div className="flex items-center gap-2">{counterAction}<button type="button" aria-label={savedLabel} aria-pressed={isSaved} onClick={onToggleSaved} className="grid size-10 place-items-center rounded-full border border-current/20"><Bookmark size={19} fill={isSaved ? "currentColor" : "none"} /></button></div></> : <>
        <p className="text-xs font-semibold text-[var(--mobile-text-muted)]">{categoryLabel}</p>
        <div className="mt-1 flex items-start gap-2"><h1 className="min-w-0 flex-1 font-serif text-xl font-semibold leading-7">{language === "kn" ? entry.headingKn : entry.headingEn}</h1><button type="button" aria-label={savedLabel} aria-pressed={isSaved} onClick={onToggleSaved} className="grid size-10 shrink-0 place-items-center rounded-full border border-current/20"><Bookmark size={19} fill={isSaved ? "currentColor" : "none"} /></button></div>
      </>}
    </header>
    {!focusMode && <div className="flex items-center justify-between gap-2 border-b border-current/10 px-3 py-2"><button type="button" className={`${control} border-current/15`} onClick={onBack}><ArrowLeft size={16} />{language === "kn" ? "ಹಿಂದೆ" : "Back"}</button><div className="flex items-center gap-2">{counterAction}<details className="relative" open={moreOpen} onToggle={(event) => setMoreOpen(event.currentTarget.open)}><summary className={`${control} list-none [&::-webkit-details-marker]:hidden`}><MoreHorizontal size={18} />{language === "kn" ? "ಇನ್ನಷ್ಟು" : "More"}</summary><div className="absolute right-0 z-20 mt-2 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-3 text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)]">
        <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => void shareArabic()} className={`${control} border-[var(--mobile-border)]`}><Share2 size={16} />{language === "kn" ? "ಹಂಚಿ" : "Share"}</button><button type="button" onClick={() => void copyArabic()} className={`${control} border-[var(--mobile-border)]`}><Copy size={16} />{language === "kn" ? "ನಕಲಿಸಿ" : "Copy"}</button></div>
        <div className="mt-3 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{language === "kn" ? "ಅರಬಿ ಗಾತ್ರ" : "Arabic size"}</span><div className="flex items-center gap-1"><button type="button" aria-label={language === "kn" ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಕಡಿಮೆ ಮಾಡಿ" : "Decrease Arabic text size"} className="grid size-9 place-items-center rounded-lg border border-[var(--mobile-border)]" onClick={() => void updateState({ fontSize: Math.max(18, fontSize - 2) })}><Minus size={16} /></button><span className="min-w-8 text-center text-sm">{fontSize}</span><button type="button" aria-label={language === "kn" ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಹೆಚ್ಚಿಸಿ" : "Increase Arabic text size"} className="grid size-9 place-items-center rounded-lg border border-[var(--mobile-border)]" onClick={() => void updateState({ fontSize: Math.min(46, fontSize + 2) })}><Plus size={16} /></button></div></div>
        <div className="mt-3 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{language === "kn" ? "ಓದುವ ಬಣ್ಣ" : "Reading colour"}</span><div className="flex items-center gap-1"><button type="button" aria-label={language === "kn" ? "ತಿಳಿ ಹಿನ್ನೆಲೆ" : "Light background"} aria-pressed={state.background === "white"} onClick={() => void updateState({ background: "white", textColor: "ink" })} className={`grid size-9 place-items-center rounded-lg border ${state.background === "white" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}><Sun size={16} /></button><button type="button" aria-label={language === "kn" ? "ಸೆಪಿಯಾ ಹಿನ್ನೆಲೆ" : "Sepia background"} aria-pressed={state.background === "sepia"} onClick={() => void updateState({ background: "sepia", textColor: "warm" })} className={`grid size-9 place-items-center rounded-lg border ${state.background === "sepia" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}>◐</button><button type="button" aria-label={language === "kn" ? "ಕತ್ತಲೆ ಹಿನ್ನೆಲೆ" : "Dark background"} aria-pressed={state.background === "dark"} onClick={() => void updateState({ background: "dark", textColor: "soft" })} className={`grid size-9 place-items-center rounded-lg border ${state.background === "dark" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}><Moon size={16} /></button></div></div>
        <button type="button" onClick={() => { setFocusMode(true); setMoreOpen(false); }} className={`${control} mt-3 w-full border-[var(--mobile-border)]`}>{language === "kn" ? "ಗಮನ ಓದು" : "Focus reading"}</button>
        <div className="mt-3"><div className="flex items-center justify-between text-sm font-semibold"><label htmlFor="devotional-auto-scroll">{language === "kn" ? "ಸ್ವಯಂ ಸ್ಕ್ರೋಲ್" : "Auto-scroll"}</label><span>{Number(state.autoScrollSpeed) ? `${state.autoScrollSpeed}/5` : (language === "kn" ? "ಆಫ್" : "Off")}</span></div><input id="devotional-auto-scroll" type="range" min="0" max="5" step="1" value={Number(state.autoScrollSpeed) || 0} onChange={(event) => void updateState({ autoScrollSpeed: Number(event.target.value) })} className="mt-2 w-full accent-[var(--mobile-brand)]" /><p className="text-xs text-[var(--mobile-text-muted)]">{language === "kn" ? "ವೇಗ ಆಯ್ಕೆಮಾಡಿ; 0 ನಿಲ್ಲಿಸುತ್ತದೆ." : "Choose a speed; 0 stops scrolling."}</p></div>
      </div></details></div></div>}
    {counterOpen && <section id="devotional-counter" aria-label={language === "kn" ? "ದುಆ ಎಣಿಕೆ" : "Devotional counter"} className="border-b border-current/10 px-4 py-3 sm:px-7">
      <div className="mx-auto max-w-3xl rounded-xl border border-current/15 bg-current/[.035] p-3">
        <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold text-[var(--mobile-text-muted)]">{language === "kn" ? "ವೈಯಕ್ತಿಕ ಎಣಿಕೆ" : "Personal count"}</p><p aria-live="polite" className="mt-1 text-3xl font-semibold tabular-nums">{progress.count}</p></div><button type="button" onClick={() => void countOnce()} className="grid size-14 shrink-0 place-items-center rounded-full bg-[var(--mobile-brand)] text-white shadow-sm" aria-label={language === "kn" ? "ಎಣಿಕೆಗೆ ಸೇರಿಸಿ" : "Increment count"}><Plus size={27} /></button></div>
        <div className="mt-3 grid grid-cols-3 gap-2"><button type="button" disabled={progress.undoCount === null} onClick={() => void updateState({ devotionalProgressById: undoDevotionalCounter(progressById, entry.contentId) })} className={`${control} border-current/15 disabled:opacity-40`}><RotateCcw size={15} />{language === "kn" ? "ಹಿಂದಕ್ಕೆ" : "Undo"}</button><button type="button" onClick={() => void updateState({ devotionalProgressById: resetDevotionalCounter(progressById, entry.contentId) })} className={`${control} border-current/15`}><RotateCcw size={15} />{language === "kn" ? "ಮರುಹೊಂದಿಸಿ" : "Reset"}</button><button type="button" aria-pressed={progress.hapticsEnabled} onClick={() => void updateState({ devotionalProgressById: setDevotionalCounterHaptics(progressById, entry.contentId, !progress.hapticsEnabled) })} className={`${control} border-current/15 ${progress.hapticsEnabled ? "bg-[var(--mobile-selected)]" : ""}`}><Vibrate size={15} />{language === "kn" ? "ಸ್ಪರ್ಶ" : "Haptics"}</button></div>
        <form onSubmit={savePersonalTarget} className="mt-3 flex items-end gap-2"><label className="min-w-0 flex-1 text-xs font-semibold">{language === "kn" ? "ನನ್ನ ವೈಯಕ್ತಿಕ ಗುರಿ (ಐಚ್ಛಿಕ)" : "My personal target (optional)"}<input inputMode="numeric" pattern="[0-9]*" value={targetDraft} onChange={(event) => setTargetDraft(event.target.value)} placeholder={language === "kn" ? "ಗುರಿ ಇಲ್ಲ" : "No target"} className="mt-1 min-h-10 w-full rounded-lg border border-current/20 bg-transparent px-3 text-sm" /></label><button type="submit" className={`${control} border-current/15`}>{language === "kn" ? "ಉಳಿಸಿ" : "Save"}</button></form>
        {progress.target !== null && <p className="mt-2 text-xs text-[var(--mobile-text-muted)]">{language === "kn" ? `ವೈಯಕ್ತಿಕ ಗುರಿ ಪ್ರಗತಿ: ${progress.count} / ${progress.target}` : `Personal target progress: ${progress.count} / ${progress.target}`}</p>}
        {repetitionCounts.length > 0 && <p className="mt-2 text-xs text-[var(--mobile-text-muted)]">{language === "kn" ? `ಈ ಪಠ್ಯದಲ್ಲಿನ ಗುರುತಿಸಲಾದ ಪುನರಾವರ್ತನೆಗಳು: ${repetitionCounts.map((count) => `× ${count}`).join(", ")}` : `Repetition counts marked in this text: ${repetitionCounts.map((count) => `× ${count}`).join(", ")}`}</p>}
      </div>
    </section>}
    <div className={`px-4 py-8 sm:px-7 ${focusMode ? "min-h-[65dvh] py-12" : ""}`}>
      {Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length ? <StructuredContent blocks={entry.moulidBlocks} language={language} fontSize={fontSize} /> : <p dir="rtl" lang="ar" style={{ fontSize: `${fontSize}px` }} className="quran-arabic mx-auto max-w-3xl whitespace-pre-wrap text-right leading-[2.45]">{entry.textArabic}</p>}
      {entry.sourceReference && <p className="mx-auto mt-8 max-w-3xl border-t border-current/10 pt-4 text-xs opacity-75">{entry.sourceReference}</p>}
    </div>
    {message && <p aria-live="polite" className="border-t border-current/10 px-4 py-2 text-center text-xs">{message}</p>}
    <footer className="flex items-center justify-between gap-2 border-t border-current/10 p-3"><button type="button" disabled={!previous} onClick={onPrevious} className={`${control} disabled:opacity-40`}><ArrowLeft size={16} />{language === "kn" ? "ಹಿಂದಿನದು" : "Previous"}</button><button type="button" disabled={!next} onClick={onNext} className={`${control} disabled:opacity-40`}>{language === "kn" ? "ಮುಂದಿನದು" : "Next"}<ArrowRight size={16} /></button></footer>
  </article>;
}

function StructuredContent({ blocks, language, fontSize }) {
  let previousChapter = null;
  return <div className="mx-auto max-w-3xl space-y-7" style={{ fontSize: `${fontSize}px` }}>{blocks.map((block, index) => {
    const showChapter = block.chapterNumber !== undefined && block.chapterNumber !== previousChapter;
    if (block.chapterNumber !== undefined) previousChapter = block.chapterNumber;
    const chapterHeading = language === "kn" ? block.chapterHeadingKn : block.chapterHeadingEn;
    return <section key={`${block.chapterNumber ?? "block"}-${block.sectionId ?? index}-${index}`} className="space-y-4">
      {showChapter && <h2 className="border-b border-current/15 pb-2 text-center font-serif text-[0.72em] font-semibold">{chapterHeading || (language === "kn" ? `ಅಧ್ಯಾಯ ${block.chapterNumber}` : `Chapter ${block.chapterNumber}`)}</h2>}
      {block.type === "prose" ? <div className="space-y-4">{(block.rows || []).some((row) => row.arabic) ? block.rows.filter((row) => row.arabic).map((row, rowIndex) => <p key={row.sourceRowId || rowIndex} dir="rtl" lang="ar" className="quran-arabic whitespace-pre-wrap text-right leading-[2.35]">{row.arabic}{row.repeatCount > 1 && <RepeatMark count={row.repeatCount} language={language} />}</p>) : <p dir="rtl" lang="ar" className="quran-arabic whitespace-pre-wrap text-right leading-[2.35]">{block.text}</p>}</div> : <div className="space-y-2">{block.rows.map((row, rowIndex) => <div key={row.sourceRowId || rowIndex} dir="rtl" className={`grid grid-cols-2 gap-3 rounded-xl px-3 py-3 text-right leading-[2.3] ${row.chorus ? "bg-[#8B1E24] text-white" : "bg-current/[.035]"}`}><p className="quran-arabic whitespace-pre-wrap">{row.right}</p><p className="quran-arabic whitespace-pre-wrap">{row.left}</p>{(row.repeatCount > 1 || row.chorus) && <span className="col-span-2 flex justify-start gap-2 text-xs font-sans">{row.repeatCount > 1 && <RepeatMark count={row.repeatCount} language={language} />}{row.chorus && <span className="rounded-full bg-black/10 px-2 py-0.5">{language === "kn" ? "ಪಲ್ಲವಿ" : "Chorus"}</span>}</span>}</div>)}</div>}
    </section>;
  })}</div>;
}

function RepeatMark({ count, language }) { return <span className="ml-2 inline-flex align-middle rounded-full bg-current/10 px-2 py-0.5 font-sans text-[0.55em] font-semibold leading-5">× {count}{language === "kn" ? " ಬಾರಿ" : ""}</span>; }
