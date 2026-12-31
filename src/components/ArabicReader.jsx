"use client";

import { ArrowLeft, ArrowRight, Bell, Bookmark, Copy, Minus, MoreHorizontal, Moon, Pencil, Plus, RotateCcw, Settings2, Share2, Sun, Trash2, Vibrate } from "lucide-react";
import { MobileBackButton } from "../app/app/components/MobilePrimitives";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { devotionalReaderText } from "@/lib/devotionalReaderText";
import { MobileBottomSheet } from "@/app/app/components/MobilePrimitives";
import { clearDevotionalCounterTarget, getDevotionalCounterProgress, getVerifiedRepetitionCounts, incrementDevotionalCounter, resetDevotionalCounter, setDevotionalCounterHaptics, setDevotionalCounterTarget, undoDevotionalCounter } from "@/lib/devotionalCounter";
import { deleteDevotionalReminder, localDevotionalDateKey, normalizeDevotionalReminder, readDevotionalReminders, setDevotionalReminderEnabled, upsertDevotionalReminder, writeDevotionalReminders } from "@/app/app/features/devotionals/devotionalReminders";
import { requestDevotionalReminderPermission } from "@/app/app/features/devotionals/devotionalReminderNative";
import RichTextContent from "@/components/rich-text/RichTextContent";
import MoulidBlocksContent from "@/components/devotionals/MoulidBlocksContent";
import { adaptiveDevotionalFontSize, isFullPageDevotionalCategory, isShortArabicPassage } from "@/lib/devotionalTypography";

export default function ArabicReader({ entry, categoryLabel, topicLabel, position, language, previous, next, onPrevious, onNext, state, updateState, isSaved, onToggleSaved, onBack }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const [counterVisible, setCounterVisible] = useState(false);
  const [counterSettingsOpen, setCounterSettingsOpen] = useState(false);
  const [targetDraft, setTargetDraft] = useState("");
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [reminderState, setReminderState] = useState({ version: 1, reminders: [] });
  const [reminderDraft, setReminderDraft] = useState(null);
  const [reminderStatus, setReminderStatus] = useState("");
  const readingContentRef = useRef(null);
  const fontSize = Number.isFinite(state.fontSize) ? state.fontSize : 26;
  const isMoulidReader = entry.categoryId === "moulid" || (Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length > 0);
  const isFullPageReader = isFullPageDevotionalCategory(entry.categoryId) && !isMoulidReader;
  const renderedArabicFontSize = isFullPageReader ? adaptiveDevotionalFontSize(fontSize, entry.textArabic) : fontSize;
  const shortArabicPassage = isFullPageReader && isShortArabicPassage(entry.textArabic);
  const dark = state.background === "dark";
  const background = state.background === "sepia" ? "bg-[#F5EBD8] text-[#3D3022]" : dark ? "bg-[#101E2B] text-[#F6F0E4]" : "bg-[var(--mobile-surface)] text-[var(--mobile-text)]";
  const control = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-current/15 px-3 text-sm font-semibold";
  const savedLabel = language === "kn" ? (isSaved ? "ಉಳಿಸಲಾಗಿದೆ" : "ಉಳಿಸಿ") : (isSaved ? "Saved" : "Save");
  const copyText = useMemo(() => devotionalReaderText(entry, language), [entry, language]);
  const progressById = state.devotionalProgressById || {};
  const progress = getDevotionalCounterProgress(progressById, entry.contentId);
  const repetitionCounts = useMemo(() => getVerifiedRepetitionCounts(entry), [entry]);
  const entryReminders = useMemo(() => reminderState.reminders.filter((reminder) => reminder.contentId === entry.contentId), [entry.contentId, reminderState]);

  useEffect(() => setTargetDraft(progress.target === null ? "" : String(progress.target)), [entry.contentId, progress.target]);

  useLayoutEffect(() => {
    if (readingContentRef.current) readingContentRef.current.scrollTop = 0;
    setMoreOpen(false);
    setMessage("");
  }, [entry.contentId]);

  useEffect(() => {
    const refresh = () => setReminderState(readDevotionalReminders());
    refresh();
    window.addEventListener("alansar:devotional-reminders-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => { window.removeEventListener("alansar:devotional-reminders-changed", refresh); window.removeEventListener("storage", refresh); };
  }, []);

  useEffect(() => {
    const speed = Number(state.autoScrollSpeed) || 0;
    if (speed <= 0) return undefined;
    const timer = window.setInterval(() => {
      const target = isFullPageReader ? readingContentRef.current : window;
      target?.scrollBy({ top: speed * 0.45, behavior: "auto" });
    }, 50);
    return () => window.clearInterval(timer);
  }, [isFullPageReader, state.autoScrollSpeed]);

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
    setTargetDraft(target === null ? "" : String(target));
  }

  async function clearPersonalTarget() {
    setTargetDraft("");
    await updateState({ devotionalProgressById: clearDevotionalCounterTarget(progressById, entry.contentId) });
  }

  async function resetCounter() {
    await updateState({ devotionalProgressById: resetDevotionalCounter(progressById, entry.contentId) });
    setCounterSettingsOpen(false);
  }

  function openCounterSettings() {
    setTargetDraft(progress.target === null ? "" : String(progress.target));
    setCounterSettingsOpen(true);
  }

  function createReminderDraft(reminder = null) {
    const now = new Date();
    const cleanTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    setReminderDraft(reminder ? { ...reminder } : {
      id: globalThis.crypto?.randomUUID?.() || `dvrem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      contentId: entry.contentId, headingEn: entry.headingEn, headingKn: entry.headingKn,
      frequency: "daily", kind: "clock", enabled: true, time: cleanTime, prayer: "Fajr", offsetMinutes: 0,
      date: localDevotionalDateKey(), weekday: now.getDay(), createdAt: Date.now(),
    });
  }

  async function saveReminder(event) {
    event.preventDefault();
    if (!reminderDraft) return;
    const cleaned = { ...reminderDraft, headingEn: entry.headingEn, headingKn: entry.headingKn };
    const normalized = normalizeDevotionalReminder(cleaned);
    if (!normalized) { setReminderStatus(language === "kn" ? "ಜ್ಞಾಪನೆ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ." : "Check the reminder details."); return; }
    let permission = { available: false, permission: "unavailable" };
    try { permission = await requestDevotionalReminderPermission(); } catch { permission = { available: true, permission: "unavailable" }; }
    const next = upsertDevotionalReminder(reminderState, normalized);
    const saved = writeDevotionalReminders(next);
    if (!saved) { setReminderStatus(language === "kn" ? "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಲಿಲ್ಲ." : "Could not save on this device."); return; }
    setReminderState(saved);
    window.dispatchEvent(new CustomEvent("alansar:devotional-reminders-changed"));
    window.dispatchEvent(new CustomEvent("alansar:devotional-reminder-permission-changed"));
    setReminderDraft(null);
    setReminderStatus(permission.permission === "granted" ? (language === "kn" ? "ಉಳಿಸಲಾಗಿದೆ" : "Saved") : permission.permission === "unavailable" ? (language === "kn" ? "ಉಳಿಸಲಾಗಿದೆ · ಸ್ಥಳೀಯ ಅಧಿಸೂಚನೆಗಳು ಲಭ್ಯವಿಲ್ಲ" : "Saved · local notifications unavailable") : (language === "kn" ? "ಉಳಿಸಲಾಗಿದೆ · ಅಧಿಸೂಚನೆ ಅನುಮತಿ ಅಗತ್ಯ" : "Saved · notification permission needed"));
  }

  function mutateReminders(next) {
    const saved = writeDevotionalReminders(next);
    if (!saved) { setReminderStatus(language === "kn" ? "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಲಿಲ್ಲ." : "Could not save on this device."); return; }
    setReminderState(saved);
    window.dispatchEvent(new CustomEvent("alansar:devotional-reminders-changed"));
  }

  function updateReminderDraft(changes) { setReminderDraft((current) => current ? { ...current, ...changes } : current); }
  function setPrayerOffset(direction, amount = Math.abs(Number(reminderDraft?.offsetMinutes) || 0)) {
    const entered = Math.min(120, Math.max(0, Number(amount) || 0));
    const value = direction !== "at" && entered === 0 ? 5 : entered;
    updateReminderDraft({ offsetMinutes: direction === "before" ? -value : direction === "after" ? value : 0 });
  }

  const prayerNames = language === "kn"
    ? [["Fajr", "ಫಜ್ರ್"], ["Dhuhr", "ದುಹರ್"], ["Asr", "ಅಸರ್"], ["Maghrib", "ಮಗ್ರಿಬ್"], ["Isha", "ಇಶಾ"]]
    : [["Fajr", "Fajr"], ["Dhuhr", "Dhuhr"], ["Asr", "Asr"], ["Maghrib", "Maghrib"], ["Isha", "Isha"]];
  const weekdayNames = language === "kn" ? ["ಭಾನುವಾರ", "ಸೋಮವಾರ", "ಮಂಗಳವಾರ", "ಬುಧವಾರ", "ಗುರುವಾರ", "ಶುಕ್ರವಾರ", "ಶನಿವಾರ"] : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  const counterAction = <button type="button" aria-expanded={counterVisible} aria-controls="devotional-counter" onClick={() => setCounterVisible((visible) => !visible)} className={`${control} border-current/15`}><Plus size={16} />{language === "kn" ? "ಎಣಿಕೆ" : "Counter"}<span className="tabular-nums">{progress.count}{progress.target !== null ? ` / ${progress.target}` : ""}</span></button>;

  const readerSurface = state.background === "sepia" ? "#F5EBD8" : dark ? "#101E2B" : "var(--mobile-surface)";

  return <article style={isFullPageReader ? { "--reader-surface": readerSurface } : undefined} className={`al-library-reader relative ${isFullPageReader ? "al-fullpage-reader al-markazi-reader flex h-full min-h-0 flex-col overflow-hidden" : "rounded-2xl border border-[var(--mobile-border)]"} ${background}`}>
    {isFullPageReader ? <header className="flex min-h-14 items-center gap-2 bg-[var(--mobile-brand)] px-2.5 pt-[var(--mobile-safe-top)] text-[var(--mobile-on-brand)] shadow-sm">
      <button type="button" onClick={onBack} aria-label={language === "kn" ? "ಹಿಂದೆ" : "Back"} className="grid size-10 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><ArrowLeft size={20} aria-hidden="true" /></button>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{categoryLabel}</span>
      <button type="button" aria-label={savedLabel} aria-pressed={isSaved} onClick={onToggleSaved} className="grid size-10 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><Bookmark size={19} fill={isSaved ? "currentColor" : "none"} /></button>
    </header> : <header className={`border-b border-current/10 px-4 py-3 ${focusMode ? "space-y-2" : ""}`}>
      {focusMode ? <><div className="flex items-center gap-2"><MobileBackButton onClick={onBack} label={language === "kn" ? "ಹಿಂದೆ" : "Back"} /><button type="button" className={`${control} border-current/15`} onClick={() => setFocusMode(false)}>{language === "kn" ? "ಗಮನ ಓದಿನಿಂದ ಹೊರಬನ್ನಿ" : "Exit focus"}</button></div><div className="flex items-center justify-end gap-2"><button type="button" aria-label={language === "kn" ? "ಜ್ಞಾಪನೆಗಳು" : "Remind me"} onClick={() => { setReminderDraft(null); setReminderStatus(""); setRemindersOpen(true); }} className="grid size-10 place-items-center rounded-full border border-current/20"><Bell size={18} /></button>{counterAction}<button type="button" aria-label={savedLabel} aria-pressed={isSaved} onClick={onToggleSaved} className="grid size-10 place-items-center rounded-full border border-current/20"><Bookmark size={19} fill={isSaved ? "currentColor" : "none"} /></button></div></> : <>
        <p className="text-xs font-semibold text-[var(--mobile-text-muted)]">{categoryLabel}</p>
        <div className="mt-1 flex items-start gap-2"><h1 className="min-w-0 flex-1 font-serif text-xl font-semibold leading-7">{language === "kn" ? entry.headingKn : entry.headingEn}</h1><button type="button" aria-label={savedLabel} aria-pressed={isSaved} onClick={onToggleSaved} className="grid size-10 shrink-0 place-items-center rounded-full border border-current/20"><Bookmark size={19} fill={isSaved ? "currentColor" : "none"} /></button></div>
      </>}
    </header>}
    {isFullPageReader && !focusMode && <section className="shrink-0 px-4 pb-3 pt-5 text-center sm:pt-7">
      {topicLabel && <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--library-muted)]">{topicLabel}</p>}
      <h1 className="mx-auto max-w-3xl px-2 font-serif text-[25px] font-semibold leading-tight sm:text-3xl">{language === "kn" ? entry.headingKn : entry.headingEn}</h1>
      <div aria-hidden="true" className="mx-auto mt-4 flex max-w-40 items-center justify-center gap-2 text-[var(--library-accent)]"><span className="h-px flex-1 bg-current/30" /><span className="size-1.5 rotate-45 border border-current" /><span className="h-px flex-1 bg-current/30" /></div>
    </section>}
    {isFullPageReader && <div className="relative z-20 flex shrink-0 items-center justify-center gap-2 border-b border-current/10 bg-[var(--reader-surface)] px-4 pb-2 pt-1 backdrop-blur">
      {counterAction}
      <details className="relative" open={moreOpen} onToggle={(event) => setMoreOpen(event.currentTarget.open)}>
        <summary className={`${control} list-none [&::-webkit-details-marker]:hidden`}><MoreHorizontal size={18} />{language === "kn" ? "ಇನ್ನಷ್ಟು" : "More"}</summary>
        <div className="absolute right-0 z-50 mt-2 max-h-[min(24rem,calc(100dvh-22rem))] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-3 text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)]">
          <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => void shareArabic()} className={`${control} border-[var(--mobile-border)]`}><Share2 size={16} />{language === "kn" ? "ಹಂಚಿ" : "Share"}</button><button type="button" onClick={() => void copyArabic()} className={`${control} border-[var(--mobile-border)]`}><Copy size={16} />{language === "kn" ? "ನಕಲಿಸಿ" : "Copy"}</button></div>
          <button type="button" onClick={() => { setMoreOpen(false); setReminderDraft(null); setReminderStatus(""); setRemindersOpen(true); }} className={`${control} mt-2 w-full border-[var(--mobile-border)]`}><Bell size={16} />{language === "kn" ? "ಜ್ಞಾಪಿಸಿ" : "Remind me"}{entryReminders.length > 0 && <span className="text-xs text-[var(--mobile-text-muted)]">{entryReminders.length}</span>}</button>
          <div className="mt-3 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{language === "kn" ? "ಅರಬಿ ಗಾತ್ರ" : "Arabic size"}</span><div className="flex items-center gap-1"><button type="button" aria-label={language === "kn" ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಕಡಿಮೆ ಮಾಡಿ" : "Decrease Arabic text size"} className="grid size-9 place-items-center rounded-lg border border-[var(--mobile-border)]" onClick={() => void updateState({ fontSize: Math.max(18, fontSize - 2) })}><Minus size={16} /></button><span className="min-w-8 text-center text-sm">{fontSize}</span><button type="button" aria-label={language === "kn" ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಹೆಚ್ಚಿಸಿ" : "Increase Arabic text size"} className="grid size-9 place-items-center rounded-lg border border-[var(--mobile-border)]" onClick={() => void updateState({ fontSize: Math.min(46, fontSize + 2) })}><Plus size={16} /></button></div></div>
          <div className="mt-3 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{language === "kn" ? "ಓದುವ ಬಣ್ಣ" : "Reading colour"}</span><div className="flex items-center gap-1"><button type="button" aria-label={language === "kn" ? "ತಿಳಿ ಹಿನ್ನೆಲೆ" : "Light background"} aria-pressed={state.background === "white"} onClick={() => void updateState({ background: "white", textColor: "ink" })} className={`grid size-9 place-items-center rounded-lg border ${state.background === "white" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}><Sun size={16} /></button><button type="button" aria-label={language === "kn" ? "ಸೆಪಿಯಾ ಹಿನ್ನೆಲೆ" : "Sepia background"} aria-pressed={state.background === "sepia"} onClick={() => void updateState({ background: "sepia", textColor: "warm" })} className={`grid size-9 place-items-center rounded-lg border ${state.background === "sepia" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}>◐</button><button type="button" aria-label={language === "kn" ? "ಕತ್ತಲೆ ಹಿನ್ನೆಲೆ" : "Dark background"} aria-pressed={state.background === "dark"} onClick={() => void updateState({ background: "dark", textColor: "soft" })} className={`grid size-9 place-items-center rounded-lg border ${state.background === "dark" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}><Moon size={16} /></button></div></div>
          <button type="button" onClick={() => { setFocusMode((active) => !active); setMoreOpen(false); }} className={`${control} mt-3 w-full border-[var(--mobile-border)]`}>{focusMode ? (language === "kn" ? "ಗಮನ ಓದಿನಿಂದ ಹೊರಬನ್ನಿ" : "Exit focus") : (language === "kn" ? "ಗಮನ ಓದು" : "Focus reading")}</button>
          <div className="mt-3"><div className="flex items-center justify-between text-sm font-semibold"><label htmlFor="devotional-auto-scroll">{language === "kn" ? "ಸ್ವಯಂ ಸ್ಕ್ರೋಲ್" : "Auto-scroll"}</label><span>{Number(state.autoScrollSpeed) ? `${state.autoScrollSpeed}/5` : (language === "kn" ? "ಆಫ್" : "Off")}</span></div><input id="devotional-auto-scroll" type="range" min="0" max="5" step="1" value={Number(state.autoScrollSpeed) || 0} onChange={(event) => void updateState({ autoScrollSpeed: Number(event.target.value) })} className="mt-2 w-full accent-[var(--mobile-brand)]" /><p className="text-xs text-[var(--mobile-text-muted)]">{language === "kn" ? "ವೇಗ ಆಯ್ಕೆಮಾಡಿ; 0 ನಿಲ್ಲಿಸುತ್ತದೆ." : "Choose a speed; 0 stops scrolling."}</p></div>
        </div>
      </details>
    </div>}
    {!isFullPageReader && !focusMode && <div className="flex items-center justify-between gap-2 border-b border-current/10 px-3 py-2"><MobileBackButton onClick={onBack} label={language === "kn" ? "ಹಿಂದೆ" : "Back"} /><div className="flex items-center gap-2"><span className="mr-1 text-xs opacity-75">{position}</span>{counterAction}<details className="relative" open={moreOpen} onToggle={(event) => setMoreOpen(event.currentTarget.open)}><summary className={`${control} list-none [&::-webkit-details-marker]:hidden`}><MoreHorizontal size={18} />{language === "kn" ? "ಇನ್ನಷ್ಟು" : "More"}</summary><div className="absolute right-0 z-20 mt-2 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-3 text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)]">
        <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => void shareArabic()} className={`${control} border-[var(--mobile-border)]`}><Share2 size={16} />{language === "kn" ? "ಹಂಚಿ" : "Share"}</button><button type="button" onClick={() => void copyArabic()} className={`${control} border-[var(--mobile-border)]`}><Copy size={16} />{language === "kn" ? "ನಕಲಿಸಿ" : "Copy"}</button></div>
        <button type="button" onClick={() => { setMoreOpen(false); setReminderDraft(null); setReminderStatus(""); setRemindersOpen(true); }} className={`${control} mt-2 w-full border-[var(--mobile-border)]`}><Bell size={16} />{language === "kn" ? "ಜ್ಞಾಪಿಸಿ" : "Remind me"}{entryReminders.length > 0 && <span className="text-xs text-[var(--mobile-text-muted)]">{entryReminders.length}</span>}</button>
        <div className="mt-3 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{language === "kn" ? "ಅರಬಿ ಗಾತ್ರ" : "Arabic size"}</span><div className="flex items-center gap-1"><button type="button" aria-label={language === "kn" ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಕಡಿಮೆ ಮಾಡಿ" : "Decrease Arabic text size"} className="grid size-9 place-items-center rounded-lg border border-[var(--mobile-border)]" onClick={() => void updateState({ fontSize: Math.max(18, fontSize - 2) })}><Minus size={16} /></button><span className="min-w-8 text-center text-sm">{fontSize}</span><button type="button" aria-label={language === "kn" ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಹೆಚ್ಚಿಸಿ" : "Increase Arabic text size"} className="grid size-9 place-items-center rounded-lg border border-[var(--mobile-border)]" onClick={() => void updateState({ fontSize: Math.min(46, fontSize + 2) })}><Plus size={16} /></button></div></div>
        <div className="mt-3 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{language === "kn" ? "ಓದುವ ಬಣ್ಣ" : "Reading colour"}</span><div className="flex items-center gap-1"><button type="button" aria-label={language === "kn" ? "ತಿಳಿ ಹಿನ್ನೆಲೆ" : "Light background"} aria-pressed={state.background === "white"} onClick={() => void updateState({ background: "white", textColor: "ink" })} className={`grid size-9 place-items-center rounded-lg border ${state.background === "white" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}><Sun size={16} /></button><button type="button" aria-label={language === "kn" ? "ಸೆಪಿಯಾ ಹಿನ್ನೆಲೆ" : "Sepia background"} aria-pressed={state.background === "sepia"} onClick={() => void updateState({ background: "sepia", textColor: "warm" })} className={`grid size-9 place-items-center rounded-lg border ${state.background === "sepia" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}>◐</button><button type="button" aria-label={language === "kn" ? "ಕತ್ತಲೆ ಹಿನ್ನೆಲೆ" : "Dark background"} aria-pressed={state.background === "dark"} onClick={() => void updateState({ background: "dark", textColor: "soft" })} className={`grid size-9 place-items-center rounded-lg border ${state.background === "dark" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}><Moon size={16} /></button></div></div>
        <button type="button" onClick={() => { setFocusMode(true); setMoreOpen(false); }} className={`${control} mt-3 w-full border-[var(--mobile-border)]`}>{language === "kn" ? "ಗಮನ ಓದು" : "Focus reading"}</button>
        <div className="mt-3"><div className="flex items-center justify-between text-sm font-semibold"><label htmlFor="devotional-auto-scroll">{language === "kn" ? "ಸ್ವಯಂ ಸ್ಕ್ರೋಲ್" : "Auto-scroll"}</label><span>{Number(state.autoScrollSpeed) ? `${state.autoScrollSpeed}/5` : (language === "kn" ? "ಆಫ್" : "Off")}</span></div><input id="devotional-auto-scroll" type="range" min="0" max="5" step="1" value={Number(state.autoScrollSpeed) || 0} onChange={(event) => void updateState({ autoScrollSpeed: Number(event.target.value) })} className="mt-2 w-full accent-[var(--mobile-brand)]" /><p className="text-xs text-[var(--mobile-text-muted)]">{language === "kn" ? "ವೇಗ ಆಯ್ಕೆಮಾಡಿ; 0 ನಿಲ್ಲಿಸುತ್ತದೆ." : "Choose a speed; 0 stops scrolling."}</p></div>
      </div></details></div></div>}
    <div ref={isFullPageReader ? readingContentRef : undefined} className={`${isFullPageReader ? "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 pt-4 sm:px-8" : "px-4 py-8 sm:px-7"} ${focusMode && !isFullPageReader ? "min-h-[65dvh] py-12" : ""} ${counterVisible && isFullPageReader ? "pb-20" : ""}`}>
      {message && isFullPageReader && <p aria-live="polite" className="mx-auto mb-4 max-w-3xl border-b border-current/10 px-2 py-2 text-center text-xs">{message}</p>}
      {isFullPageReader ? <div className="mx-auto max-w-3xl">
        <RichTextContent document={entry.richTextArabic} text={entry.textArabic} direction="rtl" language="ar" fontSize={`${renderedArabicFontSize}px`} style={shortArabicPassage ? { fontWeight: 600 } : undefined} className="quran-arabic text-right leading-[2.55]" />
        {entry.textEnglish && <section aria-label="English translation" lang="en" className="mt-9 border-t border-current/15 pt-5 text-left leading-relaxed"><h2 className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-65">English translation</h2><RichTextContent document={entry.richTextEnglish} text={entry.textEnglish} direction="ltr" language="en" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
        {entry.textKannada && <section aria-label="Kannada translation" lang="kn" className="mt-8 border-t border-current/15 pt-5 text-left leading-relaxed"><h2 className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-65">ಕನ್ನಡ ಅನುವಾದ</h2><RichTextContent document={entry.richTextKannada} text={entry.textKannada} direction="ltr" language="kn" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
        {entry.sourceReference && <p className="mt-8 border-t border-current/10 pt-4 text-xs leading-relaxed opacity-75">{entry.sourceReference}</p>}
      </div> : <>
        {Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length ? <MoulidBlocksContent blocks={entry.moulidBlocks} language={language} fontSize={fontSize} /> : <div className="mx-auto max-w-3xl">
          <RichTextContent document={entry.richTextArabic} text={entry.textArabic} direction="rtl" language="ar" fontSize={`${fontSize}px`} className="quran-arabic text-right leading-[2.45]" />
          {language === "en" && entry.textEnglish && <section aria-label="English translation" className="mt-8 border-t border-current/15 pt-5 text-left leading-relaxed opacity-90"><h2 className="mb-2 text-sm font-semibold opacity-75">English translation</h2><RichTextContent document={entry.richTextEnglish} text={entry.textEnglish} direction="ltr" language="en" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
          {language === "kn" && entry.textKannada && <section aria-label="Kannada translation" className="mt-8 border-t border-current/15 pt-5 text-left leading-relaxed opacity-90"><h2 className="mb-2 text-sm font-semibold opacity-75">ಕನ್ನಡ ಅನುವಾದ</h2><RichTextContent document={entry.richTextKannada} text={entry.textKannada} direction="ltr" language="kn" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
        </div>}
        {Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length && language === "en" && entry.textEnglish && <section aria-label="English translation" className="mx-auto mt-8 max-w-3xl border-t border-current/15 px-1 pt-5 text-left leading-relaxed opacity-90"><h2 className="mb-2 text-sm font-semibold opacity-75">English translation</h2><RichTextContent document={entry.richTextEnglish} text={entry.textEnglish} direction="ltr" language="en" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
        {Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length && language === "kn" && entry.textKannada && <section aria-label="Kannada translation" className="mx-auto mt-8 max-w-3xl border-t border-current/15 px-1 pt-5 text-left leading-relaxed opacity-90"><h2 className="mb-2 text-sm font-semibold opacity-75">ಕನ್ನಡ ಅನುವಾದ</h2><RichTextContent document={entry.richTextKannada} text={entry.textKannada} direction="ltr" language="kn" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
        {entry.sourceReference && <p className="mx-auto mt-8 max-w-3xl border-t border-current/10 pt-4 text-xs opacity-75">{entry.sourceReference}</p>}
      </>}
    </div>
    {message && !isFullPageReader && <p aria-live="polite" className="border-t border-current/10 px-4 py-2 text-center text-xs">{message}</p>}
    {isFullPageReader ? <nav aria-label={language === "kn" ? "ಬರಹ ನ್ಯಾವಿಗೇಶನ್" : "Entry navigation"} className="z-30 shrink-0 border-t border-current/10 bg-[var(--reader-surface)] px-2 pb-[var(--mobile-safe-bottom)] pt-2 text-current shadow-[0_-3px_16px_rgba(0,0,0,0.08)]">
      <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1">
        <button type="button" disabled={!previous} onClick={onPrevious} className="flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl px-1 text-xs font-semibold disabled:opacity-40 sm:gap-2 sm:px-3 sm:text-sm"><ArrowLeft size={16} className="shrink-0" />{language === "kn" ? "ಹಿಂದಿನದು" : "Previous"}</button>
        <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-[var(--library-muted)]" aria-live="polite">{position}</span>
        <button type="button" disabled={!next} onClick={onNext} className="flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl px-1 text-xs font-semibold disabled:opacity-40 sm:gap-2 sm:px-3 sm:text-sm">{language === "kn" ? "ಮುಂದಿನದು" : "Next"}<ArrowRight size={16} className="shrink-0" /></button>
      </div>
    </nav> : <footer className="flex items-center justify-between gap-2 border-t border-current/10 p-3"><button type="button" disabled={!previous} onClick={onPrevious} className={`${control} disabled:opacity-40`}><ArrowLeft size={16} />{language === "kn" ? "ಹಿಂದಿನದು" : "Previous"}</button><button type="button" disabled={!next} onClick={onNext} className={`${control} disabled:opacity-40`}>{language === "kn" ? "ಮುಂದಿನದು" : "Next"}<ArrowRight size={16} /></button></footer>}
    {counterVisible && <div id="devotional-counter" className={`fixed inset-x-0 ${isFullPageReader ? "bottom-[var(--reader-navigation-height)] z-40" : "bottom-[var(--app-nav-clearance)] z-30"} mx-auto max-w-3xl px-3 pb-2`}>
      <div className="relative flex min-h-[68px] items-center gap-2 rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 py-2 text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)]">
        <div className="min-w-0 flex-1">
          <div aria-live="polite" className="truncate text-base font-semibold tabular-nums">{progress.count}{progress.target !== null ? ` / ${progress.target}` : ""}</div>
          {progress.target !== null && <div role="progressbar" aria-label={language === "kn" ? "ವೈಯಕ್ತಿಕ ಗುರಿ ಪ್ರಗತಿ" : "Personal target progress"} aria-valuemin={0} aria-valuemax={progress.target} aria-valuenow={Math.min(progress.count, progress.target)} className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--mobile-border)]"><div className="h-full rounded-full bg-[var(--mobile-brand)] transition-[width]" style={{ width: `${Math.min(100, progress.count / progress.target * 100)}%` }} /></div>}
        </div>
        <button type="button" onClick={() => void countOnce()} className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--mobile-brand)] text-[var(--mobile-on-brand)] active:scale-[.97]" aria-label={language === "kn" ? "ಎಣಿಕೆಗೆ ಸೇರಿಸಿ" : "Increment count"}><Plus size={27} /></button>
        <button type="button" disabled={progress.undoCount === null} onClick={() => void updateState({ devotionalProgressById: undoDevotionalCounter(progressById, entry.contentId) })} className="grid size-10 shrink-0 place-items-center rounded-xl text-[var(--mobile-text-secondary)] disabled:opacity-35" aria-label={language === "kn" ? "ಹಿಂದಿನ ಎಣಿಕೆ ಹಿಂತೆಗೆದುಕೊಳ್ಳಿ" : "Undo last count"}><RotateCcw size={19} /></button>
        <button type="button" onClick={openCounterSettings} className="grid size-10 shrink-0 place-items-center rounded-xl text-[var(--mobile-text-secondary)]" aria-label={language === "kn" ? "ಎಣಿಕೆ ಸೆಟ್ಟಿಂಗ್‌ಗಳು" : "Counter settings"}><Settings2 size={19} /></button>
      </div>
    </div>}
    <MobileBottomSheet open={counterSettingsOpen} title={language === "kn" ? "ಎಣಿಕೆ ಸೆಟ್ಟಿಂಗ್‌ಗಳು" : "Counter settings"} onClose={() => setCounterSettingsOpen(false)}>
      <form onSubmit={savePersonalTarget} className="flex items-end gap-2">
        <label className="min-w-0 flex-1 text-sm font-semibold">{language === "kn" ? "ವೈಯಕ್ತಿಕ ಗುರಿ" : "Personal target"}<input type="text" inputMode="numeric" pattern="[0-9]*" value={targetDraft} onChange={(event) => setTargetDraft(event.target.value)} placeholder={language === "kn" ? "ಇಲ್ಲ" : "None"} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-base" /></label>
        <button type="submit" className="min-h-11 rounded-xl bg-[var(--mobile-brand)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)]">{language === "kn" ? "ಉಳಿಸಿ" : "Save"}</button>
      </form>
      <button type="button" disabled={!targetDraft && progress.target === null} onClick={() => void clearPersonalTarget()} className="mt-1 min-h-9 px-1 text-sm font-semibold text-[var(--mobile-brand)] underline disabled:cursor-default disabled:opacity-45">{language === "kn" ? "ಗುರಿ ತೆರವುಗೊಳಿಸಿ" : "Clear target"}</button>
      {repetitionCounts.length > 0 && <p className="mt-2 text-xs text-[var(--mobile-text-muted)]">{language === "kn" ? `ಪಠ್ಯದ ಪುನರಾವರ್ತನೆಗಳು ${repetitionCounts.map((count) => `×${count}`).join(" · ")}` : `Text repetitions ${repetitionCounts.map((count) => `×${count}`).join(" · ")}`}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={progress.hapticsEnabled} onClick={() => void updateState({ devotionalProgressById: setDevotionalCounterHaptics(progressById, entry.contentId, !progress.hapticsEnabled) })} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--mobile-border)] px-3 text-sm font-semibold ${progress.hapticsEnabled ? "bg-[var(--mobile-selected)]" : ""}`}><Vibrate size={17} />{language === "kn" ? "ಸ್ಪರ್ಶ" : "Haptics"}</button>
        <button type="button" onClick={() => void resetCounter()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--mobile-border)] px-3 text-sm font-semibold"><RotateCcw size={17} />{language === "kn" ? "ಮರುಹೊಂದಿಸಿ" : "Reset"}</button>
      </div>
      <button type="button" onClick={() => { setCounterSettingsOpen(false); setCounterVisible(false); }} className="mt-2 min-h-10 w-full rounded-xl px-3 text-sm font-semibold text-[var(--mobile-text-secondary)]">{language === "kn" ? "ಎಣಿಕೆ ಮರೆಮಾಡಿ" : "Hide counter"}</button>
    </MobileBottomSheet>
    <MobileBottomSheet open={remindersOpen} title={language === "kn" ? "ಜ್ಞಾಪನೆ" : "Reminder"} onClose={() => { setRemindersOpen(false); setReminderDraft(null); }}>
      {reminderDraft ? <form onSubmit={(event) => void saveReminder(event)} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold">{language === "kn" ? "ಮರುಕಳಿಕೆ" : "Repeat"}<select value={reminderDraft.frequency} onChange={(event) => updateReminderDraft({ frequency: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-sm"><option value="once">{language === "kn" ? "ಒಮ್ಮೆ" : "Once"}</option><option value="daily">{language === "kn" ? "ಪ್ರತಿದಿನ" : "Daily"}</option><option value="weekly">{language === "kn" ? "ವಾರಕ್ಕೊಮ್ಮೆ" : "Weekly"}</option></select></label>
          <label className="text-xs font-semibold">{language === "kn" ? "ಸಮಯದ ಪ್ರಕಾರ" : "Timing"}<select value={reminderDraft.kind} onChange={(event) => updateReminderDraft({ kind: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-sm"><option value="clock">{language === "kn" ? "ಗಡಿಯಾರದ ಸಮಯ" : "Clock time"}</option><option value="prayer">{language === "kn" ? "ನಮಾಝ್ ಸಮಯ" : "Prayer time"}</option></select></label>
        </div>
        {reminderDraft.frequency === "once" && <label className="block text-xs font-semibold">{language === "kn" ? "ದಿನಾಂಕ" : "Date"}<input type="date" value={reminderDraft.date || ""} onChange={(event) => updateReminderDraft({ date: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-sm" /></label>}
        {reminderDraft.frequency === "weekly" && <label className="block text-xs font-semibold">{language === "kn" ? "ವಾರದ ದಿನ" : "Day of week"}<select value={reminderDraft.weekday} onChange={(event) => updateReminderDraft({ weekday: Number(event.target.value) })} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-sm">{weekdayNames.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>}
        {reminderDraft.kind === "clock" ? <label className="block text-xs font-semibold">{language === "kn" ? "ಸಮಯ" : "Time"}<input type="time" value={reminderDraft.time || ""} onChange={(event) => updateReminderDraft({ time: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-base" /></label> : <div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold">{language === "kn" ? "ನಮಾಝ್" : "Prayer"}<select value={reminderDraft.prayer} onChange={(event) => updateReminderDraft({ prayer: event.target.value })} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-sm">{prayerNames.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="text-xs font-semibold">{language === "kn" ? "ಸಂಬಂಧ" : "Relative to prayer"}<select value={reminderDraft.offsetMinutes < 0 ? "before" : reminderDraft.offsetMinutes > 0 ? "after" : "at"} onChange={(event) => setPrayerOffset(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-sm"><option value="before">{language === "kn" ? "ಮೊದಲು" : "Before"}</option><option value="at">{language === "kn" ? "ಸಮಯಕ್ಕೆ" : "At prayer"}</option><option value="after">{language === "kn" ? "ನಂತರ" : "After"}</option></select></label>{reminderDraft.offsetMinutes !== 0 && <label className="col-span-2 text-xs font-semibold">{language === "kn" ? "ನಿಮಿಷಗಳು" : "Minutes"}<input type="number" min="1" max="120" step="5" value={Math.abs(reminderDraft.offsetMinutes)} onChange={(event) => setPrayerOffset(reminderDraft.offsetMinutes < 0 ? "before" : "after", event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-sm" /></label>}</div>}
        <div className="grid grid-cols-2 gap-2 pt-1"><button type="button" onClick={() => setReminderDraft(null)} className="min-h-11 rounded-xl border border-[var(--mobile-border)] px-3 text-sm font-semibold">{language === "kn" ? "ಹಿಂದೆ" : "Back"}</button><button type="submit" className="min-h-11 rounded-xl bg-[var(--mobile-brand)] px-3 text-sm font-semibold text-[var(--mobile-on-brand)]">{language === "kn" ? "ಉಳಿಸಿ" : "Save"}</button></div>
      </form> : <>
        {entryReminders.length > 0 && <ul className="space-y-2">{entryReminders.map((reminder) => <li key={reminder.id} className="flex min-h-12 items-center gap-2 rounded-xl border border-[var(--mobile-border)] px-2"><button type="button" aria-label={reminder.enabled ? (language === "kn" ? "ಜ್ಞಾಪನೆಯನ್ನು ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಿ" : "Disable reminder") : (language === "kn" ? "ಜ್ಞಾಪನೆಯನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಿ" : "Enable reminder")} aria-pressed={reminder.enabled} onClick={() => mutateReminders(setDevotionalReminderEnabled(reminderState, reminder.id, !reminder.enabled))} className={`grid size-9 shrink-0 place-items-center rounded-lg ${reminder.enabled ? "bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "text-[var(--mobile-text-muted)]"}`}><Bell size={17} /></button><span className={`min-w-0 flex-1 truncate text-xs font-semibold ${reminder.enabled ? "" : "text-[var(--mobile-text-muted)]"}`}>{reminder.frequency === "once" ? (language === "kn" ? "ಒಮ್ಮೆ" : "Once") : reminder.frequency === "daily" ? (language === "kn" ? "ಪ್ರತಿದಿನ" : "Daily") : weekdayNames[reminder.weekday]} · {reminder.kind === "clock" ? reminder.time : `${prayerNames.find(([value]) => value === reminder.prayer)?.[1] || reminder.prayer} ${reminder.offsetMinutes > 0 ? "+" : ""}${reminder.offsetMinutes}m`}</span><button type="button" aria-label={language === "kn" ? "ಜ್ಞಾಪನೆ ಸಂಪಾದಿಸಿ" : "Edit reminder"} onClick={() => createReminderDraft(reminder)} className="grid size-9 place-items-center rounded-lg"><Pencil size={16} /></button><button type="button" aria-label={language === "kn" ? "ಜ್ಞಾಪನೆ ಅಳಿಸಿ" : "Delete reminder"} onClick={() => mutateReminders(deleteDevotionalReminder(reminderState, reminder.id))} className="grid size-9 place-items-center rounded-lg text-[var(--mobile-text-secondary)]"><Trash2 size={16} /></button></li>)}</ul>}
        {entryReminders.length === 0 && <div className="py-2" />}
        <button type="button" onClick={() => createReminderDraft()} className="mt-2 min-h-11 w-full rounded-xl bg-[var(--mobile-brand)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)]">{language === "kn" ? "ಜ್ಞಾಪನೆ ಸೇರಿಸಿ" : "Add reminder"}</button>
        {reminderStatus && <p aria-live="polite" className="pt-1 text-xs text-[var(--mobile-text-muted)]">{reminderStatus}</p>}
      </>}
    </MobileBottomSheet>
  </article>;
}
