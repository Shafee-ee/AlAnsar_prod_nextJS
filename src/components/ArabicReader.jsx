"use client";

import { ArrowLeft, ArrowRight, Minus, Moon, Plus, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import BookmarkButton from "@/app/app/features/account/BookmarkButton";

const backgrounds = { white: "bg-[#FFFEFB] text-[#182B40]", sepia: "bg-[#F5EBD8] text-[#3D3022]", dark: "bg-[#182331] text-[#F6F0E4]" };
const colors = { ink: "text-[#182B40]", warm: "text-[#5A3E20]", soft: "text-[#F6F0E4]" };

export default function ArabicReader({ entry, categoryLabel, language, previous, next, onPrevious, onNext, state, updateState, mobileAppearance = false }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const background = mobileAppearance && state.background === "white"
    ? "bg-[var(--mobile-surface)] text-[var(--mobile-text)]"
    : backgrounds[state.background] || (mobileAppearance ? "bg-[var(--mobile-surface)] text-[var(--mobile-text)]" : backgrounds.white);
  const color = mobileAppearance && state.background === "white"
    ? "text-[var(--mobile-text)]"
    : colors[state.textColor] || (mobileAppearance ? "text-[var(--mobile-text)]" : colors.ink);
  const controlBorder = mobileAppearance ? "border-[var(--mobile-border)]" : "border-current/20";
  const controlText = mobileAppearance ? "text-[var(--mobile-brand)]" : "";
  const selectedControl = mobileAppearance ? "border-[var(--mobile-focus)] bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "border-[#0C5598]";
  return <article className={`overflow-hidden rounded-2xl border ${mobileAppearance ? "border-[var(--mobile-border)]" : "border-[#E5E0D7]"} ${background}`}>
    <header className={`border-b border-current/10 px-5 py-4 ${mobileAppearance ? "font-sans" : ""}`}><p className={`text-xs font-semibold uppercase tracking-wide ${mobileAppearance ? "text-[var(--mobile-text-muted)]" : "text-[#B89B62]"}`}>{categoryLabel}</p><h1 className={`mt-1 text-2xl font-bold ${mobileAppearance ? "font-sans" : "font-serif"}`}>{language === "kn" ? entry.headingKn : entry.headingEn}</h1></header>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-current/10 p-3 text-sm">
      <div className="flex items-center gap-1"><button type="button" aria-label={language === "kn" ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಕಡಿಮೆ ಮಾಡಿ" : "Decrease Arabic text size"} className={`grid min-h-10 min-w-10 place-items-center rounded-lg border ${controlBorder} ${controlText}`} onClick={() => void updateState({ fontSize: Math.max(18, state.fontSize - 2) })}><Minus size={16} /></button><span className="min-w-10 text-center">{state.fontSize}</span><button type="button" aria-label={language === "kn" ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಹೆಚ್ಚಿಸಿ" : "Increase Arabic text size"} className={`grid min-h-10 min-w-10 place-items-center rounded-lg border ${controlBorder} ${controlText}`} onClick={() => void updateState({ fontSize: Math.min(42, state.fontSize + 2) })}><Plus size={16} /></button></div>
      <div className="flex items-center gap-1" aria-label={language === "kn" ? "ಓದುವ ಹಿನ್ನೆಲೆ" : "Reader background"}><button type="button" aria-label={language === "kn" ? "ತಿಳಿ ಹಿನ್ನೆಲೆ" : "Light background"} aria-pressed={state.background === "white"} className={`grid min-h-10 min-w-10 place-items-center rounded-lg border ${state.background === "white" ? selectedControl : controlBorder} ${controlText}`} onClick={() => void updateState({ background: "white", textColor: "ink" })}><Sun size={16} /></button><button type="button" aria-label={language === "kn" ? "ಸೆಪಿಯಾ ಹಿನ್ನೆಲೆ" : "Sepia background"} aria-pressed={state.background === "sepia"} className={`grid min-h-10 min-w-10 place-items-center rounded-lg border ${state.background === "sepia" ? selectedControl : controlBorder} ${controlText}`} onClick={() => void updateState({ background: "sepia", textColor: "warm" })}>◐</button><button type="button" aria-label={language === "kn" ? "ಕತ್ತಲೆ ಹಿನ್ನೆಲೆ" : "Dark background"} aria-pressed={state.background === "dark"} className={`grid min-h-10 min-w-10 place-items-center rounded-lg border ${state.background === "dark" ? selectedControl : controlBorder} ${controlText}`} onClick={() => void updateState({ background: "dark", textColor: "soft" })}><Moon size={16} /></button></div>
    </div>
    <div className={`px-5 py-8 sm:px-8 ${color}`}>
      {Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length ? <div className="space-y-6" style={{ fontSize: `${state.fontSize}px` }}>{entry.moulidBlocks.map((block, index) => block.type === "prose" ? <p key={`p-${index}`} dir="rtl" lang="ar" className="quran-arabic whitespace-pre-wrap text-right leading-[2.3]">{block.text}</p> : <div key={`b-${index}`} className="space-y-2">{block.rows.map((row, rowIndex) => <div key={`r-${rowIndex}`} dir="rtl" className={`grid grid-cols-2 gap-3 rounded-lg px-3 py-2 text-right leading-[2.3] ${row.chorus ? "bg-[#9B1C1C] text-white" : ""}`}><p className="quran-arabic whitespace-pre-wrap">{row.right}</p><p className="quran-arabic whitespace-pre-wrap">{row.left}</p></div>)}</div>)}</div> : <p dir="rtl" lang="ar" style={{ fontSize: `${state.fontSize}px` }} className="quran-arabic whitespace-pre-wrap text-right leading-[2.3]">{entry.textArabic}</p>}
      {entry.sourceReference && <p className="mt-6 border-t border-current/10 pt-4 text-xs opacity-75">{entry.sourceReference}</p>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-current/10 p-3"><button type="button" disabled={!previous} onClick={onPrevious} className={`inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-sm font-semibold disabled:opacity-40 ${controlBorder} ${controlText}`}><ArrowLeft size={16} />{language === "kn" ? "ಹಿಂದಿನದು" : "Previous"}</button><BookmarkButton type={entry.contentId?.startsWith("quran:") ? "quran" : "devotional"} id={entry.contentId} mobileAppearance={mobileAppearance} /><button type="button" disabled={!next} onClick={onNext} className={`inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-sm font-semibold disabled:opacity-40 ${controlBorder} ${controlText}`}>{language === "kn" ? "ಮುಂದಿನದು" : "Next"}<ArrowRight size={16} /></button></div>
    {ready && <span className="sr-only">Reading preferences are saved on this device.</span>}
  </article>;
}
