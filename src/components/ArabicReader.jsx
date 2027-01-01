"use client";

import { ArrowLeft, ArrowRight, Bell, Bookmark, Copy, Minus, MoreHorizontal, Moon, Pencil, Plus, Repeat2, RotateCcw, Share2, Sun, Trash2, Type, Vibrate, X } from "lucide-react";
import { MobileBackButton } from "../app/app/components/MobilePrimitives";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { devotionalReaderText, hasDevotionalTranslation } from "@/lib/devotionalReaderText";
import { clearDevotionalCounterTarget, getDevotionalCounterProgress, getVerifiedRepetitionCounts, incrementDevotionalCounter, resetDevotionalCounter, setDevotionalCounterHaptics, setDevotionalCounterTarget, undoDevotionalCounter } from "@/lib/devotionalCounter";
import { deleteDevotionalReminder, localDevotionalDateKey, normalizeDevotionalReminder, readDevotionalReminders, setDevotionalReminderEnabled, upsertDevotionalReminder, writeDevotionalReminders } from "@/app/app/features/devotionals/devotionalReminders";
import { requestDevotionalReminderPermission } from "@/app/app/features/devotionals/devotionalReminderNative";
import RichTextContent from "@/components/rich-text/RichTextContent";
import MoulidBlocksContent from "@/components/devotionals/MoulidBlocksContent";
import { adaptiveDevotionalFontSize, isFullPageDevotionalCategory, isShortArabicPassage } from "@/lib/devotionalTypography";

export default function ArabicReader({ entry, categoryLabel, topicLabel, position, language, previous, next, onPrevious, onNext, state, updateState, isSaved, onToggleSaved, onBack }) {
  const [activePanel, setActivePanel] = useState(null);
  const [message, setMessage] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const [targetDraft, setTargetDraft] = useState("");
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [reminderState, setReminderState] = useState({ version: 1, reminders: [] });
  const [reminderDraft, setReminderDraft] = useState(null);
  const [reminderStatus, setReminderStatus] = useState("");
  const [goToPageOpen, setGoToPageOpen] = useState(false);
  const [readerPage, setReaderPage] = useState(1);
  const [readerPageCount, setReaderPageCount] = useState(1);
  const readingContentRef = useRef(null);
  const pendingReadingRatioRef = useRef(null);
  const positionSaveTimerRef = useRef(null);
  const pendingPositionRef = useRef(null);
  const pendingWindowScrollRef = useRef(null);
  const fontSize = Number.isFinite(state.fontSize) ? state.fontSize : 26;
  const isMoulidReader = entry.categoryId === "moulid";
  const hasStructuredBlocks = Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length > 0;
  const isFullPageReader = isMoulidReader || (isFullPageDevotionalCategory(entry.categoryId) && !hasStructuredBlocks);
  const renderedArabicFontSize = isFullPageReader ? adaptiveDevotionalFontSize(fontSize, entry.textArabic) : fontSize;
  const shortArabicPassage = isFullPageReader && isShortArabicPassage(entry.textArabic);
  const dark = state.background === "dark";
  const background = state.background === "sepia" ? "bg-[#F5EBD8] text-[#3D3022]" : dark ? "bg-[#101E2B] text-[#F6F0E4]" : "bg-[var(--mobile-surface)] text-[var(--mobile-text)]";
  const control = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-current/15 px-3 text-sm font-semibold";
  const savedLabel = language === "kn" ? (isSaved ? "ಉಳಿಸಲಾಗಿದೆ" : "ಉಳಿಸಿ") : (isSaved ? "Saved" : "Save");
  const copyText = useMemo(() => devotionalReaderText(entry, language), [entry, language]);
  const hasEnglishTranslation = hasDevotionalTranslation(entry, "en");
  const hasKannadaTranslation = hasDevotionalTranslation(entry, "kn");
  const progressById = state.devotionalProgressById || {};
  const progress = getDevotionalCounterProgress(progressById, entry.contentId);
  const repetitionCounts = useMemo(() => getVerifiedRepetitionCounts(entry), [entry]);
  const entryReminders = useMemo(() => reminderState.reminders.filter((reminder) => reminder.contentId === entry.contentId), [entry.contentId, reminderState]);

  useEffect(() => setTargetDraft(progress.target === null ? "" : String(progress.target)), [entry.contentId, progress.target]);

  useLayoutEffect(() => {
    if (readingContentRef.current) {
      const pane = readingContentRef.current;
      const saved = state.moulidReadingPositions?.[entry.contentId];
      const ratio = pendingReadingRatioRef.current ?? (isMoulidReader && Number.isFinite(saved) ? saved : 0);
      pane.scrollTop = Math.max(0, (pane.scrollHeight - pane.clientHeight) * ratio);
      pendingReadingRatioRef.current = null;
    }
    setMessage("");
  }, [entry.contentId, fontSize, isMoulidReader]);

  useLayoutEffect(() => {
    if (pendingWindowScrollRef.current === null) return;
    window.scrollTo({ top: pendingWindowScrollRef.current, behavior: "auto" });
    pendingWindowScrollRef.current = null;
  }, [fontSize]);

  useLayoutEffect(() => {
    setActivePanel(null);
    setRemindersOpen(false);
    setReminderDraft(null);
  }, [entry.contentId]);

  useLayoutEffect(() => {
    if (!isMoulidReader || !readingContentRef.current) return;
    const pane = readingContentRef.current;
    const updatePage = () => {
      const pageHeight = Math.max(1, pane.clientHeight);
      const count = Math.max(1, Math.ceil(pane.scrollHeight / pageHeight));
      const page = Math.min(count, Math.floor(pane.scrollTop / pageHeight) + 1);
      setReaderPageCount(count);
      setReaderPage(page);
    };
    updatePage();
    const observer = new ResizeObserver(updatePage);
    observer.observe(pane);
    if (pane.firstElementChild) observer.observe(pane.firstElementChild);
    return () => observer.disconnect();
  }, [entry.contentId, entry.moulidBlocks, fontSize, isMoulidReader]);

  function setMoulidPage(page) {
    const pane = readingContentRef.current;
    if (!pane || !isMoulidReader) return;
    const pageHeight = Math.max(1, pane.clientHeight);
    pane.scrollTo({ top: Math.min(readerPageCount - 1, Math.max(0, page - 1)) * pageHeight, behavior: "smooth" });
    setGoToPageOpen(false);
  }

  function changeFontSize(value) {
    const pane = readingContentRef.current;
    if (isFullPageReader && pane) pendingReadingRatioRef.current = pane.scrollTop / Math.max(1, pane.scrollHeight - pane.clientHeight);
    else pendingWindowScrollRef.current = window.scrollY;
    void updateState({ fontSize: value });
  }

  useEffect(() => () => {
    window.clearTimeout(positionSaveTimerRef.current);
    const position = pendingPositionRef.current;
    if (isMoulidReader && position != null) {
      void updateState({ moulidReadingPositions: { ...(state.moulidReadingPositions || {}), [entry.contentId]: position } });
      pendingPositionRef.current = null;
    }
  }, [entry.contentId, isMoulidReader, state.moulidReadingPositions, updateState]);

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
  }

  function togglePanel(panel) {
    if (panel === "reminder") {
      if (activePanel === "reminder") {
        setRemindersOpen(false);
        setReminderDraft(null);
        setActivePanel(null);
      } else {
        setActivePanel("reminder");
        setReminderDraft(null);
        setReminderStatus("");
        setRemindersOpen(true);
      }
      return;
    }
    setRemindersOpen(false);
    setReminderDraft(null);
    setActivePanel((current) => current === panel ? null : panel);
    if (panel === "recitations") setTargetDraft(progress.target === null ? "" : String(progress.target));
  }

  function closePanel() {
    setActivePanel(null);
    setRemindersOpen(false);
    setReminderDraft(null);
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

  const readerSurface = state.background === "sepia" ? "#F5EBD8" : dark ? "#101E2B" : "var(--mobile-surface)";

  const toolbarItems = [
    { id: "recitations", icon: <Repeat2 size={18} aria-hidden="true" />, label: language === "kn" ? "ಪಠಣಗಳು" : "Recitations" },
    { id: "textSize", icon: <Type size={18} aria-hidden="true" />, label: language === "kn" ? "ಪಠ್ಯದ ಗಾತ್ರ" : "Text size" },
    { id: "reminder", icon: <Bell size={18} aria-hidden="true" />, label: language === "kn" ? "ಜ್ಞಾಪನೆ" : "Reminder" },
    { id: "more", icon: <MoreHorizontal size={18} aria-hidden="true" />, label: language === "kn" ? "ಇನ್ನಷ್ಟು" : "More" },
  ];

  const panelClass = "shrink-0 max-h-[min(18rem,36dvh)] overflow-y-auto overscroll-contain border-b border-current/10 bg-[var(--reader-surface)] px-3 py-3 text-[var(--mobile-text)]";
  const panelButtonClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--mobile-border)] px-3 text-sm font-semibold";

  const recitationsPanel = activePanel === "recitations" && <section id="devotional-recitation-panel" aria-label={language === "kn" ? "ಪಠಣ ಎಣಿಕೆ" : "Recitation counter"} className={panelClass}>
    <div className="mx-auto max-w-3xl">
      <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><h2 className="text-base font-semibold">{language === "kn" ? "ಈ ದುಆದ ಪಠಣಗಳು" : "Recitations of this dua"}</h2><p className="mt-0.5 break-words text-sm leading-5 text-[var(--mobile-text-secondary)]">{language === "kn" ? entry.headingKn : entry.headingEn}</p></div><button type="button" onClick={closePanel} aria-label={language === "kn" ? "ಪಠಣ ಫಲಕ ಮುಚ್ಚಿ" : "Close recitations panel"} className="grid size-10 shrink-0 place-items-center rounded-full border border-[var(--mobile-border)]"><X size={18} /></button></div>
      <div className="mt-2 flex flex-col items-center"><div aria-live="polite" className="font-serif text-4xl font-bold tabular-nums">{progress.count}{progress.target !== null && <span className="text-2xl text-[var(--mobile-text-secondary)]"> / {progress.target}</span>}</div>{progress.target !== null && <div role="progressbar" aria-label={language === "kn" ? "ವೈಯಕ್ತಿಕ ಗುರಿ ಪ್ರಗತಿ" : "Personal target progress"} aria-valuemin={0} aria-valuemax={progress.target} aria-valuenow={Math.min(progress.count, progress.target)} className="mt-1 h-1.5 w-full max-w-64 overflow-hidden rounded-full bg-[var(--mobile-border)]"><div className="h-full rounded-full bg-[var(--mobile-brand)] transition-[width]" style={{ width: `${Math.min(100, progress.count / progress.target * 100)}%` }} /></div>}
        <button type="button" onClick={() => void countOnce()} className="mt-3 inline-flex min-h-14 w-full max-w-80 items-center justify-center gap-2 rounded-2xl bg-[var(--mobile-brand)] px-4 text-base font-semibold text-[var(--mobile-on-brand)] shadow-sm active:scale-[.99]" aria-label={language === "kn" ? "ಪ್ರತಿ ಪಠಣದ ನಂತರ ಟ್ಯಾಪ್ ಮಾಡಿ" : "Tap after each recitation"}><Plus size={21} aria-hidden="true" />{language === "kn" ? "ಪ್ರತಿ ಪಠಣದ ನಂತರ ಟ್ಯಾಪ್ ಮಾಡಿ" : "Tap after each recitation"}</button>
      </div>
      {repetitionCounts.length > 0 && <p className="mt-2 text-center text-xs text-[var(--mobile-text-muted)]">{language === "kn" ? `ಪಠ್ಯದಲ್ಲಿ ಸೂಚಿಸಿದ ಪುನರಾವರ್ತನೆಗಳು ${repetitionCounts.map((count) => `×${count}`).join(" · ")}` : `Repetitions specified in text ${repetitionCounts.map((count) => `×${count}`).join(" · ")}`}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2"><button type="button" disabled={progress.undoCount === null} onClick={() => void updateState({ devotionalProgressById: undoDevotionalCounter(progressById, entry.contentId) })} className={`${panelButtonClass} disabled:opacity-40`}><RotateCcw size={16} />{language === "kn" ? "ಹಿಂದಕ್ಕೆ" : "Undo"}</button><button type="button" onClick={() => void resetCounter()} className={panelButtonClass}><Trash2 size={16} />{language === "kn" ? "ಮರುಹೊಂದಿಸಿ" : "Reset"}</button></div>
      <form onSubmit={savePersonalTarget} className="mt-3 flex items-end gap-2"><label className="min-w-0 flex-1 text-xs font-semibold">{language === "kn" ? "ವೈಯಕ್ತಿಕ ಗುರಿ (ಐಚ್ಛಿಕ)" : "Personal target (optional)"}<input type="text" inputMode="numeric" pattern="[0-9]*" value={targetDraft} onChange={(event) => setTargetDraft(event.target.value)} placeholder={language === "kn" ? "ಗುರಿ ಇಲ್ಲ" : "No target"} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-base" /></label><button type="submit" className="min-h-11 rounded-xl bg-[var(--mobile-brand)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)]">{language === "kn" ? "ಉಳಿಸಿ" : "Save"}</button>{progress.target !== null && <button type="button" onClick={() => void clearPersonalTarget()} aria-label={language === "kn" ? "ವೈಯಕ್ತಿಕ ಗುರಿ ತೆರವುಗೊಳಿಸಿ" : "Clear personal target"} className="grid size-11 shrink-0 place-items-center rounded-xl border border-[var(--mobile-border)]"><X size={17} /></button>}</form>
      <button type="button" aria-pressed={progress.hapticsEnabled} onClick={() => void updateState({ devotionalProgressById: setDevotionalCounterHaptics(progressById, entry.contentId, !progress.hapticsEnabled) })} className={`mt-2 inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-semibold ${progress.hapticsEnabled ? "text-[var(--mobile-brand)]" : "text-[var(--mobile-text-secondary)]"}`}><Vibrate size={17} />{language === "kn" ? "ಸ್ಪರ್ಶ ಪ್ರತಿಕ್ರಿಯೆ" : "Haptic feedback"}<span className="text-xs">{progress.hapticsEnabled ? (language === "kn" ? "ಆನ್" : "On") : (language === "kn" ? "ಆಫ್" : "Off")}</span></button>
    </div>
  </section>;

  const textSizePanel = activePanel === "textSize" && <section id="devotional-text-size-panel" aria-label={language === "kn" ? "ಪಠ್ಯದ ಗಾತ್ರ" : "Text size"} className={panelClass}><div className="mx-auto flex max-w-3xl items-center gap-3"><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">{language === "kn" ? "ಅರಬಿ ಪಠ್ಯದ ಗಾತ್ರ" : "Arabic text size"}</h2><p className="text-xs text-[var(--mobile-text-secondary)]">{language === "kn" ? "ನಿಮ್ಮ ಗಾತ್ರದ ಆಯ್ಕೆ ಉಳಿಸಲಾಗುತ್ತದೆ." : "Your size preference is saved."}</p></div><button type="button" aria-label={language === "kn" ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಕಡಿಮೆ ಮಾಡಿ" : "Decrease Arabic text size"} disabled={fontSize <= 18} className="grid size-11 place-items-center rounded-xl border border-[var(--mobile-border)] disabled:opacity-40" onClick={() => changeFontSize(Math.max(18, fontSize - 2))}><Minus size={17} /></button><span className="min-w-10 text-center text-sm font-semibold tabular-nums">{fontSize}</span><button type="button" aria-label={language === "kn" ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಹೆಚ್ಚಿಸಿ" : "Increase Arabic text size"} disabled={fontSize >= 46} className="grid size-11 place-items-center rounded-xl border border-[var(--mobile-border)] disabled:opacity-40" onClick={() => changeFontSize(Math.min(46, fontSize + 2))}><Plus size={17} /></button><button type="button" onClick={closePanel} aria-label={language === "kn" ? "ಪಠ್ಯದ ಗಾತ್ರದ ಫಲಕ ಮುಚ್ಚಿ" : "Close text size panel"} className="grid size-10 shrink-0 place-items-center rounded-full"><X size={18} /></button></div></section>;

  const morePanel = activePanel === "more" && <section id="devotional-more-panel" aria-label={language === "kn" ? "ಇನ್ನಷ್ಟು ಓದುವ ನಿಯಂತ್ರಣಗಳು" : "More reading controls"} className={panelClass}><div className="mx-auto max-w-3xl">
    <div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => void shareArabic()} className={panelButtonClass}><Share2 size={16} />{language === "kn" ? "ದುಆ ಹಂಚಿ" : "Share dua"}</button><button type="button" onClick={() => void copyArabic()} className={panelButtonClass}><Copy size={16} />{language === "kn" ? "ದುಆ ನಕಲಿಸಿ" : "Copy dua"}</button></div>
    <div className="mt-3 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{language === "kn" ? "ಓದುವ ಹಿನ್ನೆಲೆ" : "Reading background"}</span><div className="flex items-center gap-1"><button type="button" aria-label={language === "kn" ? "ತಿಳಿ ಹಿನ್ನೆಲೆ" : "Light background"} aria-pressed={state.background === "white"} onClick={() => void updateState({ background: "white", textColor: "ink" })} className={`grid size-10 place-items-center rounded-lg border ${state.background === "white" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}><Sun size={16} /></button><button type="button" aria-label={language === "kn" ? "ಸೆಪಿಯಾ ಹಿನ್ನೆಲೆ" : "Sepia background"} aria-pressed={state.background === "sepia"} onClick={() => void updateState({ background: "sepia", textColor: "warm" })} className={`grid size-10 place-items-center rounded-lg border ${state.background === "sepia" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}>◐</button><button type="button" aria-label={language === "kn" ? "ಕತ್ತಲೆ ಹಿನ್ನೆಲೆ" : "Dark background"} aria-pressed={state.background === "dark"} onClick={() => void updateState({ background: "dark", textColor: "soft" })} className={`grid size-10 place-items-center rounded-lg border ${state.background === "dark" ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)]"}`}><Moon size={16} /></button></div></div>
    <button type="button" onClick={() => { setFocusMode((active) => !active); closePanel(); }} className={`${panelButtonClass} mt-3 w-full`}>{focusMode ? (language === "kn" ? "ಗಮನ ಓದಿನಿಂದ ಹೊರಬನ್ನಿ" : "Exit focus mode") : (language === "kn" ? "ಗಮನ ಓದು" : "Focus mode")}</button>
    <div className="mt-3"><div className="flex items-center justify-between text-sm font-semibold"><label htmlFor="devotional-auto-scroll">{language === "kn" ? "ಸ್ವಯಂ ಸ್ಕ್ರೋಲ್" : "Auto-scroll"}</label><span>{Number(state.autoScrollSpeed) ? `${state.autoScrollSpeed}/5` : (language === "kn" ? "ಆಫ್" : "Off")}</span></div><input id="devotional-auto-scroll" type="range" min="0" max="5" step="1" value={Number(state.autoScrollSpeed) || 0} onChange={(event) => void updateState({ autoScrollSpeed: Number(event.target.value) })} className="mt-2 w-full accent-[var(--mobile-brand)]" /><p className="text-xs text-[var(--mobile-text-muted)]">{language === "kn" ? "ವೇಗ ಆಯ್ಕೆಮಾಡಿ; 0 ನಿಲ್ಲಿಸುತ್ತದೆ." : "Choose a speed; 0 stops scrolling."}</p></div>
  </div></section>;

  const reminderPanel = activePanel === "reminder" && remindersOpen && <section id="devotional-reminder-panel" aria-labelledby="devotional-reminder-title" className={panelClass}><div className="mx-auto max-w-3xl"><header className="mb-3 flex items-center gap-3"><h2 id="devotional-reminder-title" className="min-w-0 flex-1 text-base font-semibold">{language === "kn" ? "ಜ್ಞಾಪನೆ" : "Reminder"}</h2><button type="button" onClick={closePanel} aria-label={language === "kn" ? "ಜ್ಞಾಪನೆ ಫಲಕ ಮುಚ್ಚಿ" : "Close reminder panel"} className="grid size-10 shrink-0 place-items-center rounded-full border border-[var(--mobile-border)]"><X size={18} /></button></header>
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
    </div></section>;

  function rememberMoulidPosition(event) {
    if (!isMoulidReader) return;
    const pane = event.currentTarget;
    const ratio = pane.scrollTop / Math.max(1, pane.scrollHeight - pane.clientHeight);
    const pageHeight = Math.max(1, pane.clientHeight);
    const count = Math.max(1, Math.ceil(pane.scrollHeight / pageHeight));
    setReaderPageCount(count);
    setReaderPage(Math.min(count, Math.floor(pane.scrollTop / pageHeight) + 1));
    pendingPositionRef.current = ratio;
    window.clearTimeout(positionSaveTimerRef.current);
    positionSaveTimerRef.current = window.setTimeout(() => {
      const current = state.moulidReadingPositions || {};
      const position = pendingPositionRef.current;
      if (position != null && current[entry.contentId] !== position) void updateState({ moulidReadingPositions: { ...current, [entry.contentId]: position } });
      pendingPositionRef.current = null;
    }, 180);
  }

  return <article style={{ "--reader-surface": readerSurface }} className={`al-library-reader relative ${isFullPageReader ? "al-fullpage-reader al-markazi-reader flex h-full min-h-0 flex-col overflow-hidden" : "rounded-2xl border border-[var(--mobile-border)]"} ${background}`}>
    {isFullPageReader ? <header className="flex min-h-14 items-center gap-2 bg-[var(--mobile-brand)] px-2.5 pt-[var(--mobile-safe-top)] text-[var(--mobile-on-brand)] shadow-sm">
      <button type="button" onClick={onBack} aria-label={language === "kn" ? "ಹಿಂದೆ" : "Back"} className="grid size-10 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><ArrowLeft size={20} aria-hidden="true" /></button>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{categoryLabel}</span>
      <button type="button" aria-label={savedLabel} aria-pressed={isSaved} onClick={onToggleSaved} className="grid size-10 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><Bookmark size={19} fill={isSaved ? "currentColor" : "none"} /></button>
    </header> : <header className={`border-b border-current/10 px-4 py-3 ${focusMode ? "space-y-2" : ""}`}>
      {focusMode ? <><div className="flex items-center gap-2"><MobileBackButton onClick={onBack} label={language === "kn" ? "ಹಿಂದೆ" : "Back"} /><button type="button" className={`${control} border-current/15`} onClick={() => setFocusMode(false)}>{language === "kn" ? "ಗಮನ ಓದಿನಿಂದ ಹೊರಬನ್ನಿ" : "Exit focus"}</button><button type="button" aria-label={savedLabel} aria-pressed={isSaved} onClick={onToggleSaved} className="grid size-10 place-items-center rounded-full border border-current/20"><Bookmark size={19} fill={isSaved ? "currentColor" : "none"} /></button></div></> : <>
        <p className="text-xs font-semibold text-[var(--mobile-text-muted)]">{categoryLabel}</p>
        <div className="mt-1 flex items-start gap-2"><h1 className="min-w-0 flex-1 font-serif text-xl font-semibold leading-7">{language === "kn" ? entry.headingKn : entry.headingEn}</h1><button type="button" aria-label={savedLabel} aria-pressed={isSaved} onClick={onToggleSaved} className="grid size-10 shrink-0 place-items-center rounded-full border border-current/20"><Bookmark size={19} fill={isSaved ? "currentColor" : "none"} /></button></div>
      </>}
    </header>}
    {isFullPageReader && !focusMode && <section className="shrink-0 px-4 pb-3 pt-5 text-center sm:pt-7">
      {topicLabel && <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--library-muted)]">{topicLabel}</p>}
      <h1 className="mx-auto max-w-3xl px-2 font-serif text-[25px] font-semibold leading-tight sm:text-3xl">{language === "kn" ? entry.headingKn : entry.headingEn}</h1>
      <div aria-hidden="true" className="mx-auto mt-4 flex max-w-40 items-center justify-center gap-2 text-[var(--library-accent)]"><span className="h-px flex-1 bg-current/30" /><span className="size-1.5 rotate-45 border border-current" /><span className="h-px flex-1 bg-current/30" /></div>
    </section>}
    <nav aria-label={language === "kn" ? "ಓದುವ ಸಾಧನಗಳು" : "Reader tools"} className="relative z-20 shrink-0 border-b border-current/10 bg-[var(--reader-surface)] px-2 py-1.5 text-current backdrop-blur">
      <div className="mx-auto grid max-w-3xl grid-cols-4 gap-1">
        {toolbarItems.map((item) => <button key={item.id} type="button" aria-label={item.id === "reminder" && entryReminders.length ? `${item.label}, ${entryReminders.length}` : item.label} aria-expanded={activePanel === item.id} aria-controls={activePanel === item.id ? `devotional-${item.id === "recitations" ? "recitation" : item.id === "textSize" ? "text-size" : item.id}-panel` : undefined} onClick={() => togglePanel(item.id)} className={`relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1 text-[10px] font-semibold leading-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--mobile-focus)] sm:text-xs ${activePanel === item.id ? "bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "text-[var(--mobile-text-secondary)]"}`}>
          {item.icon}<span className="max-w-full text-center">{item.label}</span>{item.id === "reminder" && entryReminders.length > 0 && <span aria-hidden="true" className="absolute right-1 top-0.5 min-w-4 rounded-full bg-[var(--mobile-selected)] px-1 text-center text-[9px] leading-4 text-[var(--mobile-brand)]">{entryReminders.length}</span>}
        </button>)}
      </div>
    </nav>
    {recitationsPanel}
    {textSizePanel}
    {morePanel}
    {reminderPanel}
    <div ref={isFullPageReader ? readingContentRef : undefined} onScroll={rememberMoulidPosition} className={`${isFullPageReader ? "min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-8 pt-4 sm:px-8" : "px-4 py-8 sm:px-7"} ${focusMode && !isFullPageReader ? "min-h-[65dvh] py-12" : ""}`}>
      {message && isFullPageReader && <p aria-live="polite" className="mx-auto mb-4 max-w-3xl border-b border-current/10 px-2 py-2 text-center text-xs">{message}</p>}
      {isFullPageReader ? <div className="mx-auto max-w-3xl">
        {isMoulidReader && hasStructuredBlocks ? <MoulidBlocksContent blocks={entry.moulidBlocks} language={language} fontSize={fontSize} /> : <RichTextContent document={entry.richTextArabic} text={entry.textArabic} direction="rtl" language="ar" fontSize={`${renderedArabicFontSize}px`} style={shortArabicPassage ? { fontWeight: 600 } : undefined} className="quran-arabic text-right leading-[2.55]" />}
        {language === "en" && hasEnglishTranslation && <section aria-label="English translation" lang="en" className="mt-9 border-t border-current/15 pt-5 text-left leading-relaxed"><h2 className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-65">English translation</h2><RichTextContent document={entry.richTextEnglish} text={entry.textEnglish} direction="ltr" language="en" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
        {language === "kn" && hasKannadaTranslation && <section aria-label="Kannada translation" lang="kn" className="mt-8 border-t border-current/15 pt-5 text-left leading-relaxed"><h2 className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-65">ಕನ್ನಡ ಅನುವಾದ</h2><RichTextContent document={entry.richTextKannada} text={entry.textKannada} direction="ltr" language="kn" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
        {entry.sourceReference && <p className="mt-8 border-t border-current/10 pt-4 text-xs leading-relaxed opacity-75">{entry.sourceReference}</p>}
      </div> : <>
        {Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length ? <MoulidBlocksContent blocks={entry.moulidBlocks} language={language} fontSize={fontSize} /> : <div className="mx-auto max-w-3xl">
          <RichTextContent document={entry.richTextArabic} text={entry.textArabic} direction="rtl" language="ar" fontSize={`${fontSize}px`} className="quran-arabic text-right leading-[2.45]" />
          {language === "en" && hasEnglishTranslation && <section aria-label="English translation" className="mt-8 border-t border-current/15 pt-5 text-left leading-relaxed opacity-90"><h2 className="mb-2 text-sm font-semibold opacity-75">English translation</h2><RichTextContent document={entry.richTextEnglish} text={entry.textEnglish} direction="ltr" language="en" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
          {language === "kn" && hasKannadaTranslation && <section aria-label="Kannada translation" className="mt-8 border-t border-current/15 pt-5 text-left leading-relaxed opacity-90"><h2 className="mb-2 text-sm font-semibold opacity-75">ಕನ್ನಡ ಅನುವಾದ</h2><RichTextContent document={entry.richTextKannada} text={entry.textKannada} direction="ltr" language="kn" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
        </div>}
        {Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length && language === "en" && hasEnglishTranslation && <section aria-label="English translation" className="mx-auto mt-8 max-w-3xl border-t border-current/15 px-1 pt-5 text-left leading-relaxed opacity-90"><h2 className="mb-2 text-sm font-semibold opacity-75">English translation</h2><RichTextContent document={entry.richTextEnglish} text={entry.textEnglish} direction="ltr" language="en" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
        {Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length && language === "kn" && hasKannadaTranslation && <section aria-label="Kannada translation" className="mx-auto mt-8 max-w-3xl border-t border-current/15 px-1 pt-5 text-left leading-relaxed opacity-90"><h2 className="mb-2 text-sm font-semibold opacity-75">ಕನ್ನಡ ಅನುವಾದ</h2><RichTextContent document={entry.richTextKannada} text={entry.textKannada} direction="ltr" language="kn" fontSize={`${Math.max(16, fontSize - 8)}px`} /></section>}
        {entry.sourceReference && <p className="mx-auto mt-8 max-w-3xl border-t border-current/10 pt-4 text-xs opacity-75">{entry.sourceReference}</p>}
      </>}
    </div>
    {message && !isFullPageReader && <p aria-live="polite" className="border-t border-current/10 px-4 py-2 text-center text-xs">{message}</p>}
    {isFullPageReader ? <nav aria-label={language === "kn" ? "ಬರಹ ನ್ಯಾವಿಗೇಶನ್" : "Entry navigation"} className="z-30 shrink-0 border-t border-current/10 bg-[var(--reader-surface)] px-2 pb-[var(--mobile-safe-bottom)] pt-2 text-current shadow-[0_-3px_16px_rgba(0,0,0,0.08)]">
      <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1">
        <button type="button" disabled={isMoulidReader ? readerPage <= 1 : !previous} onClick={isMoulidReader ? () => setMoulidPage(readerPage - 1) : onPrevious} className="flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl px-1 text-xs font-semibold disabled:opacity-40 sm:gap-2 sm:px-3 sm:text-sm"><ArrowLeft size={16} className="shrink-0" />{language === "kn" ? "ಹಿಂದಿನದು" : "Previous"}</button>
        {isMoulidReader ? <button type="button" onClick={() => setGoToPageOpen(true)} aria-label={language === "kn" ? "ಪುಟಕ್ಕೆ ಹೋಗಿ" : "Go to Page"} className="min-h-11 min-w-20 rounded-xl px-2 text-center text-xs font-semibold tabular-nums text-[var(--library-muted)] underline decoration-current/30 underline-offset-2" aria-live="polite">{readerPage} / {readerPageCount}</button> : <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-[var(--library-muted)]" aria-live="polite">{position}</span>}
        <button type="button" disabled={isMoulidReader ? readerPage >= readerPageCount : !next} onClick={isMoulidReader ? () => setMoulidPage(readerPage + 1) : onNext} className="flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl px-1 text-xs font-semibold disabled:opacity-40 sm:gap-2 sm:px-3 sm:text-sm">{language === "kn" ? "ಮುಂದಿನದು" : "Next"}<ArrowRight size={16} className="shrink-0" /></button>
      </div>
    </nav> : <footer className="flex items-center justify-between gap-2 border-t border-current/10 p-3"><button type="button" disabled={!previous} onClick={onPrevious} className={`${control} disabled:opacity-40`}><ArrowLeft size={16} />{language === "kn" ? "ಹಿಂದಿನದು" : "Previous"}</button><button type="button" disabled={!next} onClick={onNext} className={`${control} disabled:opacity-40`}>{language === "kn" ? "ಮುಂದಿನದು" : "Next"}<ArrowRight size={16} /></button></footer>}
    {goToPageOpen && isMoulidReader && <div className="fixed inset-0 z-[90] grid place-items-center bg-black/45 px-5" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setGoToPageOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="moulid-go-page-title" className="w-full max-w-sm rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-5 text-[var(--mobile-text)] shadow-xl"><h2 id="moulid-go-page-title" className="text-lg font-semibold">{language === "kn" ? "ಪುಟಕ್ಕೆ ಹೋಗಿ" : "Go to Page"}</h2><label className="mt-4 block text-sm">{language === "kn" ? "ಪುಟ" : "Page"}<select autoFocus value={readerPage} onChange={(event) => setMoulidPage(Number(event.target.value))} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--mobile-border)] bg-transparent px-3">{Array.from({ length: readerPageCount }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} / {readerPageCount}</option>)}</select></label><button type="button" onClick={() => setGoToPageOpen(false)} className="mt-4 min-h-10 w-full rounded-lg border border-[var(--mobile-border)] font-semibold">{language === "kn" ? "ಮುಚ್ಚಿ" : "Close"}</button></section></div>}

  </article>;
}
