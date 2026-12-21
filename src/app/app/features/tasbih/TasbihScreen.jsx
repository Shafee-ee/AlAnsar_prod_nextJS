"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Bookmark, Check, Pencil, Plus, RotateCcw, Settings2, Target, Trash2, Undo2, X } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";
import {
  TASBIH_TARGET_PRESETS,
  createDefaultTasbihState,
  createTasbih,
  deleteTasbih,
  getActiveCounter,
  incrementTasbih,
  readTasbihState,
  renameTasbih,
  resetTasbih,
  setActiveTasbih,
  setTasbihTarget,
  undoTasbih,
  updateTasbihSetting,
  writeTasbihState,
} from "./tasbihStore.js";

const COPY = {
  en: {
    title: "Tasbih", back: "Back to home", settings: "Settings", undo: "Undo", reset: "Reset", target: "Target", saved: "Saved",
    count: "Count", of: "of", noLimit: "No limit", completed: "Target reached", tapToCount: "Tap to count", targetReached: "Target reached",
    chooseTarget: "Choose target", customTarget: "Custom target", customPlaceholder: "Enter a whole number", apply: "Apply target", noLimitMode: "No limit",
    savedCounters: "Saved counters", addCounter: "Add counter", counterName: "Counter name", namePlaceholder: "Name this counter", save: "Save", active: "Active",
    rename: "Rename", resetCounter: "Reset counter", delete: "Delete", cancel: "Cancel", done: "Done", confirmResetTitle: "Reset this count?", confirmResetMessage: "This counter will return to zero.",
    confirm: "Reset count", settingsTitle: "Feedback settings", haptics: "Vibration", hapticsDescription: "Light taps, with a distinct target signal", sound: "Tap sound", soundDescription: "Play a quiet sound on each count", close: "Close",
    invalidTarget: "Enter a whole number greater than zero.", nameRequired: "Enter a name for this counter.",
  },
  kn: {
    title: "ತಸ್ಬೀಹ್", back: "ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ", settings: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು", undo: "ಹಿಂದಕ್ಕೆ", reset: "ಮರುಹೊಂದಿಸಿ", target: "ಗುರಿ", saved: "ಉಳಿಸಿದವು",
    count: "ಎಣಿಕೆ", of: "ರಲ್ಲಿ", noLimit: "ಮಿತಿ ಇಲ್ಲ", completed: "ಗುರಿ ತಲುಪಿದೆ", tapToCount: "ಎಣಿಸಲು ಸ್ಪರ್ಶಿಸಿ", targetReached: "ಗುರಿ ತಲುಪಿದೆ",
    chooseTarget: "ಗುರಿ ಆಯ್ಕೆಮಾಡಿ", customTarget: "ಸ್ವಂತ ಗುರಿ", customPlaceholder: "ಪೂರ್ಣ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ", apply: "ಗುರಿ ಅನ್ವಯಿಸಿ", noLimitMode: "ಮಿತಿ ಇಲ್ಲ",
    savedCounters: "ಉಳಿಸಿದ ಎಣಿಕೆಗಳು", addCounter: "ಎಣಿಕೆ ಸೇರಿಸಿ", counterName: "ಎಣಿಕೆಯ ಹೆಸರು", namePlaceholder: "ಎಣಿಕೆಗೆ ಹೆಸರು ನೀಡಿ", save: "ಉಳಿಸಿ", active: "ಆಯ್ಕೆಮಾಡಲಾಗಿದೆ",
    rename: "ಹೆಸರು ಬದಲಿಸಿ", resetCounter: "ಎಣಿಕೆ ಮರುಹೊಂದಿಸಿ", delete: "ಅಳಿಸಿ", cancel: "ರದ್ದುಮಾಡಿ", done: "ಮುಗಿದಿದೆ", confirmResetTitle: "ಈ ಎಣಿಕೆಯನ್ನು ಮರುಹೊಂದಿಸಬೇಕೆ?", confirmResetMessage: "ಈ ಎಣಿಕೆ ಶೂನ್ಯಕ್ಕೆ ಮರಳುತ್ತದೆ.",
    confirm: "ಎಣಿಕೆ ಮರುಹೊಂದಿಸಿ", settingsTitle: "ಪ್ರತಿಕ್ರಿಯೆ ಸೆಟ್ಟಿಂಗ್‌ಗಳು", haptics: "ಕಂಪನ", hapticsDescription: "ಪ್ರತಿ ಸ್ಪರ್ಶಕ್ಕೆ ಮೃದುವಾದ ಕಂಪನ; ಗುರಿಗೆ ವಿಭಿನ್ನ ಸೂಚನೆ", sound: "ಸ್ಪರ್ಶದ ಧ್ವನಿ", soundDescription: "ಪ್ರತಿ ಎಣಿಕೆಗೆ ಮೃದುವಾದ ಧ್ವನಿ", close: "ಮುಚ್ಚಿ",
    invalidTarget: "ಶೂನ್ಯಕ್ಕಿಂತ ದೊಡ್ಡ ಪೂರ್ಣ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ.", nameRequired: "ಈ ಎಣಿಕೆಗೆ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.",
  },
};

function counterId() {
  return globalThis.crypto?.randomUUID?.() || `tasbih-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatCount(value, language) {
  return new Intl.NumberFormat(language === "kn" ? "kn-IN" : "en-US", { maximumFractionDigits: 0 }).format(value);
}

function fireFeedback(settings, reachedTarget) {
  if (settings.haptics) {
    void import("@capacitor/haptics").then(({ Haptics, ImpactStyle, NotificationType }) => {
      if (reachedTarget) return Haptics.notification({ type: NotificationType.Success });
      return Haptics.impact({ style: ImpactStyle.Light });
    }).catch(() => {});
  }
  if (settings.sound && typeof Audio !== "undefined") {
    try {
      const audio = new Audio("/sounds/tasbih-tap.wav");
      audio.volume = 0.18;
      void audio.play().catch(() => {});
    } catch {}
  }
}

function TasbihSheet({ title, closeLabel, children, onClose }) {
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    const closeOnNativeBack = () => onClose();
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("alansar:mobile-sheet-back", closeOnNativeBack);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("alansar:mobile-sheet-back", closeOnNativeBack);
    };
  }, [onClose]);

  return <div className="fixed inset-0 z-[130] flex items-end justify-center bg-[var(--mobile-overlay)] p-0 sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section data-mobile-sheet="true" role="dialog" aria-modal="true" aria-label={title} className="max-h-[88dvh] w-full max-w-[460px] overflow-y-auto rounded-t-[24px] border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-5 pb-[calc(20px+var(--mobile-safe-bottom))] pt-3 text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)] sm:rounded-[24px]">
      <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-[var(--mobile-border-strong)] sm:hidden" aria-hidden="true" />
      <header className="mb-5 flex items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label={closeLabel} className="grid size-10 place-items-center rounded-full text-[var(--mobile-text-secondary)] hover:bg-[var(--mobile-surface-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><X size={20} aria-hidden="true" /></button>
      </header>
      {children}
    </section>
  </div>;
}

export default function TasbihScreen() {
  const { language } = useAppLanguage();
  const t = COPY[language] || COPY.en;
  const [state, setState] = useState(createDefaultTasbihState);
  const stateRef = useRef(state);
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [customTarget, setCustomTarget] = useState("");
  const [targetError, setTargetError] = useState("");
  const [resetConfirmation, setResetConfirmation] = useState(false);
  const [savedResetId, setSavedResetId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState("");
  const [renameId, setRenameId] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  useEffect(() => {
    const restored = readTasbihState();
    stateRef.current = restored;
    setState(restored);
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) writeTasbihState(state);
  }, [state, ready]);

  const commit = useCallback((update) => {
    const current = stateRef.current;
    const next = typeof update === "function" ? update(current) : update;
    if (next === current) return current;
    stateRef.current = next;
    setState(next);
    return next;
  }, []);

  const active = useMemo(() => getActiveCounter(state), [state]);
  const counterDisplayName = (counter) => counter.id === "default-tasbih" && counter.name === "Tasbih" && language === "kn" ? t.title : counter.name;
  const progress = active.target === null ? 0 : Math.min(active.count / active.target, 1);
  const targetReached = active.target !== null && active.count >= active.target;
  const closeSheet = useCallback(() => setSheet(null), []);

  const increment = () => {
    const current = stateRef.current;
    const counter = getActiveCounter(current);
    const nextCount = counter.count + 1;
    const completed = counter.target !== null && nextCount === counter.target;
    const next = incrementTasbih(current);
    commit(next);
    fireFeedback(current.settings, completed);
  };

  const chooseTarget = (target) => {
    commit((current) => setTasbihTarget(current, target));
    setTargetError("");
    setSheet(null);
  };

  const applyCustomTarget = (event) => {
    event.preventDefault();
    const value = Number(customTarget);
    if (!/^\d+$/.test(customTarget.trim()) || !Number.isSafeInteger(value) || value <= 0) {
      setTargetError(t.invalidTarget);
      return;
    }
    chooseTarget(value);
  };

  const addCounter = (event) => {
    event.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) { setNameError(t.nameRequired); return; }
    commit((current) => createTasbih(current, cleanName, counterId()));
    setNewName("");
    setNameError("");
  };

  const confirmDelete = () => {
    commit((current) => deleteTasbih(current, deleteId));
    setDeleteId(null);
  };

  return <main className="fixed inset-0 z-[60] flex min-h-[100dvh] flex-col overflow-hidden bg-[var(--mobile-page)] px-5 pt-[calc(8px+var(--mobile-safe-top))] pb-[calc(12px+var(--mobile-safe-bottom))] text-[var(--mobile-text)] sm:px-7">
    <header className="flex min-h-12 items-center justify-between gap-3">
      <Link href="/app" aria-label={t.back} className="grid size-11 shrink-0 place-items-center rounded-full text-[var(--mobile-brand)] hover:bg-[var(--mobile-surface-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><ArrowLeft size={22} aria-hidden="true" /></Link>
      <h1 className="min-w-0 flex-1 truncate text-center font-serif text-xl font-semibold tracking-tight">{t.title}</h1>
      <button type="button" onClick={() => setSheet("settings")} aria-label={t.settings} className="grid size-11 shrink-0 place-items-center rounded-full text-[var(--mobile-brand)] hover:bg-[var(--mobile-surface-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Settings2 size={21} aria-hidden="true" /></button>
    </header>

    <div className="mt-5 flex items-center justify-between gap-3">
      <button type="button" onClick={() => commit((current) => undoTasbih(current))} disabled={active.undoCount === null} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-[var(--mobile-text-secondary)] hover:bg-[var(--mobile-surface)] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Undo2 size={17} aria-hidden="true" />{t.undo}</button>
      <button type="button" onClick={() => setResetConfirmation(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-[var(--mobile-text-secondary)] hover:bg-[var(--mobile-surface)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><RotateCcw size={16} aria-hidden="true" />{t.reset}</button>
    </div>

    <section className="flex min-h-0 flex-1 flex-col items-center justify-center pb-4 pt-3">
      <p className="mb-5 max-w-full truncate px-2 text-center text-sm font-medium text-[var(--mobile-text-secondary)]">{counterDisplayName(active)}</p>
      <button type="button" onClick={increment} aria-label={`${t.tapToCount}, ${t.count} ${formatCount(active.count, language)}${active.target === null ? `, ${t.noLimit}` : ` ${t.of} ${formatCount(active.target, language)}`}`} aria-describedby="tasbih-target-status" className="group relative grid aspect-square w-[min(76vw,340px,43dvh)] place-items-center rounded-full touch-manipulation focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-[var(--mobile-focus)] active:scale-[0.985] transition-transform">
        <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r="53" fill="var(--mobile-surface)" stroke="var(--mobile-border)" strokeWidth="2" />
          <circle cx="60" cy="60" r="48" fill="none" stroke="var(--mobile-border)" strokeWidth="1.5" />
          {active.target !== null && <circle cx="60" cy="60" r="48" fill="none" stroke="var(--mobile-brand)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 48}`} strokeDashoffset={`${2 * Math.PI * 48 * (1 - progress)}`} className="transition-[stroke-dashoffset] duration-200" />}
        </svg>
        <span className="relative z-10 flex max-w-[72%] flex-col items-center justify-center">
          <span aria-live="polite" className="max-w-full break-all text-center text-[clamp(3rem,18vw,5.25rem)] font-light leading-none tracking-[-0.06em] tabular-nums">{formatCount(active.count, language)}</span>
          <span className="mt-3 text-xs font-medium uppercase tracking-[0.16em] text-[var(--mobile-text-muted)]">{t.tapToCount}</span>
        </span>
      </button>
      <div id="tasbih-target-status" aria-live="polite" className="mt-5 min-h-6 text-center text-sm font-semibold text-[var(--mobile-brand)]">
        {active.target === null ? t.noLimit : targetReached ? `${t.completed} · ${formatCount(active.target, language)}` : `${formatCount(active.count, language)} ${t.of} ${formatCount(active.target, language)}`}
      </div>
    </section>

    <nav aria-label={t.title} className="mx-auto grid w-full max-w-[420px] grid-cols-2 gap-3 pb-1">
      <button type="button" onClick={() => { setCustomTarget(active.target === null ? "" : String(active.target)); setSheet("target"); }} className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-4 text-sm font-semibold text-[var(--mobile-brand)] shadow-[var(--mobile-shadow-card)] hover:bg-[var(--mobile-surface-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Target size={19} aria-hidden="true" />{t.target}</button>
      <button type="button" onClick={() => { setNewName(""); setNameError(""); setSheet("saved"); }} className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-4 text-sm font-semibold text-[var(--mobile-brand)] shadow-[var(--mobile-shadow-card)] hover:bg-[var(--mobile-surface-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Bookmark size={19} aria-hidden="true" />{t.saved}<span className="text-xs text-[var(--mobile-text-muted)]">{state.counters.length}</span></button>
    </nav>

    {resetConfirmation && <div className="fixed inset-0 z-[140] grid place-items-center bg-[var(--mobile-overlay)] p-5" role="presentation">
      <section role="alertdialog" aria-modal="true" aria-labelledby="tasbih-reset-title" aria-describedby="tasbih-reset-message" className="w-full max-w-[380px] rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-5 shadow-[var(--mobile-shadow-overlay)]">
        <h2 id="tasbih-reset-title" className="font-serif text-lg font-semibold">{t.confirmResetTitle}</h2><p id="tasbih-reset-message" className="mt-2 text-sm text-[var(--mobile-text-secondary)]">{t.confirmResetMessage}</p>
        <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setResetConfirmation(false)} className="min-h-10 rounded-xl px-4 text-sm font-semibold text-[var(--mobile-text-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{t.cancel}</button><button type="button" onClick={() => { commit((current) => resetTasbih(current)); setResetConfirmation(false); }} className="min-h-10 rounded-xl bg-[var(--mobile-brand)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">{t.confirm}</button></div>
      </section>
    </div>}

    {sheet === "target" && <TasbihSheet title={t.chooseTarget} closeLabel={t.close} onClose={closeSheet}>
      <div className="grid grid-cols-3 gap-2">
        {TASBIH_TARGET_PRESETS.map((value) => <button key={value} type="button" aria-pressed={active.target === value} onClick={() => chooseTarget(value)} className={`min-h-12 rounded-xl border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] ${active.target === value ? "border-[var(--mobile-brand)] bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] text-[var(--mobile-text)]"}`}>{formatCount(value, language)}</button>)}
        <button type="button" aria-pressed={active.target === null} onClick={() => chooseTarget(null)} className={`min-h-12 rounded-xl border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] ${active.target === null ? "border-[var(--mobile-brand)] bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] text-[var(--mobile-text)]"}`}>{t.noLimitMode}</button>
      </div>
      <form onSubmit={applyCustomTarget} className="mt-5 border-t border-[var(--mobile-divider)] pt-5">
        <label htmlFor="tasbih-custom-target" className="mb-2 block text-sm font-semibold">{t.customTarget}</label>
        <div className="flex gap-2"><input id="tasbih-custom-target" type="number" min="1" step="1" inputMode="numeric" value={customTarget} onChange={(event) => { setCustomTarget(event.target.value); setTargetError(""); }} placeholder={t.customPlaceholder} className="min-h-12 min-w-0 flex-1 rounded-xl border border-[var(--mobile-border-strong)] bg-[var(--mobile-surface)] px-3 text-[var(--mobile-text)] outline-none focus:border-[var(--mobile-focus)] focus:ring-2 focus:ring-[var(--mobile-focus)]/20" /><button type="submit" className="min-h-12 rounded-xl bg-[var(--mobile-brand)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">{t.apply}</button></div>
        {targetError && <p role="alert" className="mt-2 text-sm text-[var(--mobile-error)]">{targetError}</p>}
      </form>
    </TasbihSheet>}

    {sheet === "saved" && <TasbihSheet title={t.savedCounters} closeLabel={t.close} onClose={closeSheet}>
      <form onSubmit={addCounter} className="mb-5 flex flex-wrap gap-2">
        <label htmlFor="tasbih-new-name" className="sr-only">{t.counterName}</label>
        <input id="tasbih-new-name" value={newName} onChange={(event) => { setNewName(event.target.value); setNameError(""); }} maxLength={48} placeholder={t.namePlaceholder} className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--mobile-border-strong)] bg-[var(--mobile-surface)] px-3 text-sm text-[var(--mobile-text)] outline-none focus:border-[var(--mobile-focus)] focus:ring-2 focus:ring-[var(--mobile-focus)]/20" />
        <button type="submit" aria-label={t.addCounter} className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--mobile-brand)] text-[var(--mobile-on-brand)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]"><Plus size={20} aria-hidden="true" /></button>
        {nameError && <p role="alert" className="w-full text-sm text-[var(--mobile-error)]">{nameError}</p>}
      </form>
      <ul className="space-y-2">
        {state.counters.map((counter) => <li key={counter.id} className={`rounded-xl border p-3 ${counter.id === state.activeCounterId ? "border-[var(--mobile-brand)] bg-[var(--mobile-selected)]" : "border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)]"}`}>
          <div className="flex items-center gap-2">
            {renameId === counter.id ? <form className="flex min-w-0 flex-1 gap-1.5" onSubmit={(event) => { event.preventDefault(); commit((current) => renameTasbih(current, counter.id, renameValue)); setRenameId(null); }}><input autoFocus value={renameValue} onChange={(event) => setRenameValue(event.target.value)} maxLength={48} aria-label={t.rename} className="min-h-9 min-w-0 flex-1 rounded-lg border border-[var(--mobile-border-strong)] bg-[var(--mobile-surface)] px-2 text-sm text-[var(--mobile-text)]" /><button type="submit" aria-label={t.done} className="grid size-9 place-items-center rounded-lg text-[var(--mobile-brand)]"><Check size={18} aria-hidden="true" /></button></form> : <button type="button" onClick={() => commit((current) => setActiveTasbih(current, counter.id))} className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><span className="block truncate text-sm font-semibold">{counterDisplayName(counter)}</span><span className="mt-0.5 block text-xs text-[var(--mobile-text-secondary)]">{formatCount(counter.count, language)}{counter.target === null ? ` · ${t.noLimit}` : ` · ${t.target} ${formatCount(counter.target, language)}`}</span></button>}
            {counter.id === state.activeCounterId && renameId !== counter.id && <span className="rounded-full bg-[var(--mobile-brand)] px-2 py-1 text-[10px] font-semibold text-[var(--mobile-on-brand)]">{t.active}</span>}
            {renameId !== counter.id && <button type="button" onClick={() => { setRenameId(counter.id); setRenameValue(counter.name); }} aria-label={`${t.rename}: ${counterDisplayName(counter)}`} className="grid size-9 shrink-0 place-items-center rounded-lg text-[var(--mobile-text-secondary)] hover:bg-[var(--mobile-surface)]"><Pencil size={16} aria-hidden="true" /></button>}
          </div>
          {(savedResetId === counter.id || deleteId === counter.id) && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--mobile-border)] pt-2"><span className="text-xs text-[var(--mobile-text-secondary)]">{savedResetId === counter.id ? t.confirmResetMessage : t.delete}</span><div className="flex gap-2"><button type="button" onClick={() => { setSavedResetId(null); setDeleteId(null); }} className="min-h-8 rounded-lg px-2 text-xs font-semibold">{t.cancel}</button>{savedResetId === counter.id ? <button type="button" onClick={() => { commit((current) => resetTasbih(current, counter.id)); setSavedResetId(null); }} className="min-h-8 rounded-lg bg-[var(--mobile-brand)] px-3 text-xs font-semibold text-[var(--mobile-on-brand)]">{t.confirm}</button> : <button type="button" onClick={confirmDelete} className="min-h-8 rounded-lg bg-[var(--mobile-error)] px-3 text-xs font-semibold text-white">{t.delete}</button>}</div></div>}
          {savedResetId !== counter.id && deleteId !== counter.id && <div className="mt-2 flex justify-end gap-2"><button type="button" onClick={() => setSavedResetId(counter.id)} className="min-h-8 rounded-lg px-2 text-xs font-medium text-[var(--mobile-text-secondary)]">{t.resetCounter}</button><button type="button" disabled={state.counters.length <= 1} onClick={() => setDeleteId(counter.id)} className="grid size-8 place-items-center rounded-lg text-[var(--mobile-error)] disabled:opacity-40" aria-label={`${t.delete}: ${counterDisplayName(counter)}`}><Trash2 size={15} aria-hidden="true" /></button></div>}
        </li>)}
      </ul>
    </TasbihSheet>}

    {sheet === "settings" && <TasbihSheet title={t.settingsTitle} closeLabel={t.close} onClose={closeSheet}>
      <div className="space-y-3">
        {[{ key: "haptics", title: t.haptics, description: t.hapticsDescription }, { key: "sound", title: t.sound, description: t.soundDescription }].map((item) => <label key={item.key} className="flex min-h-[68px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] px-4 py-3">
          <span className="min-w-0"><span className="block text-sm font-semibold">{item.title}</span><span className="mt-1 block text-xs leading-5 text-[var(--mobile-text-secondary)]">{item.description}</span></span>
          <input type="checkbox" role="switch" checked={state.settings[item.key]} onChange={(event) => commit((current) => updateTasbihSetting(current, item.key, event.target.checked))} aria-label={item.title} className="size-5 shrink-0 accent-[var(--mobile-brand)]" />
        </label>)}
      </div>
    </TasbihSheet>}
  </main>;
}
