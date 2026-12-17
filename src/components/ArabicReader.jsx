"use client";

import { ArrowLeft, ArrowRight, Minus, Moon, Plus, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import BookmarkButton from "@/app/app/features/account/BookmarkButton";

const backgrounds = { white: "bg-[#FFFEFB] text-[#182B40]", sepia: "bg-[#F5EBD8] text-[#3D3022]", dark: "bg-[#182331] text-[#F6F0E4]" };
const colors = { ink: "text-[#182B40]", warm: "text-[#5A3E20]", soft: "text-[#F6F0E4]" };

export default function ArabicReader({ entry, categoryLabel, language, previous, next, onPrevious, onNext, state, updateState }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const background = backgrounds[state.background] || backgrounds.white;
  const color = colors[state.textColor] || colors.ink;
  return <article className={`overflow-hidden border border-[#E5E0D7] ${background}`}>
    <header className="border-b border-current/10 px-5 py-4"><p className="text-xs font-semibold uppercase tracking-wide text-[#B89B62]">{categoryLabel}</p><h1 className="mt-1 font-serif text-2xl font-bold">{language === "kn" ? entry.headingKn : entry.headingEn}</h1></header>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-current/10 p-3 text-sm">
      <div className="flex items-center gap-1"><button type="button" aria-label="Decrease Arabic text size" className="grid min-h-10 min-w-10 place-items-center rounded-lg border border-current/20" onClick={() => void updateState({ fontSize: Math.max(18, state.fontSize - 2) })}><Minus size={16} /></button><span className="min-w-10 text-center">{state.fontSize}</span><button type="button" aria-label="Increase Arabic text size" className="grid min-h-10 min-w-10 place-items-center rounded-lg border border-current/20" onClick={() => void updateState({ fontSize: Math.min(42, state.fontSize + 2) })}><Plus size={16} /></button></div>
      <div className="flex items-center gap-1" aria-label="Reader background"><button type="button" aria-label="White background" className={`grid min-h-10 min-w-10 place-items-center rounded-lg border ${state.background === "white" ? "border-[#0C5598]" : "border-current/20"}`} onClick={() => void updateState({ background: "white", textColor: "ink" })}><Sun size={16} /></button><button type="button" aria-label="Sepia background" className={`grid min-h-10 min-w-10 place-items-center rounded-lg border ${state.background === "sepia" ? "border-[#0C5598]" : "border-current/20"}`} onClick={() => void updateState({ background: "sepia", textColor: "warm" })}>◐</button><button type="button" aria-label="Dark background" className={`grid min-h-10 min-w-10 place-items-center rounded-lg border ${state.background === "dark" ? "border-[#0C5598]" : "border-current/20"}`} onClick={() => void updateState({ background: "dark", textColor: "soft" })}><Moon size={16} /></button></div>
    </div>
    <div className={`px-5 py-8 sm:px-8 ${color}`}>
      <p dir="rtl" lang="ar" style={{ fontSize: `${state.fontSize}px` }} className="quran-arabic whitespace-pre-wrap text-right leading-[2.3]">{entry.textArabic}</p>
      {entry.sourceReference && <p className="mt-6 border-t border-current/10 pt-4 text-xs opacity-75">{entry.sourceReference}</p>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-current/10 p-3"><button type="button" disabled={!previous} onClick={onPrevious} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-current/20 px-3 text-sm font-semibold disabled:opacity-40"><ArrowLeft size={16} />{language === "kn" ? "ಹಿಂದಿನದು" : "Previous"}</button><BookmarkButton type={entry.contentId?.startsWith("quran:") ? "quran" : "devotional"} id={entry.contentId} /><button type="button" disabled={!next} onClick={onNext} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-current/20 px-3 text-sm font-semibold disabled:opacity-40">{language === "kn" ? "ಮುಂದಿನದು" : "Next"}<ArrowRight size={16} /></button></div>
    {ready && <span className="sr-only">Reading preferences are saved on this device.</span>}
  </article>;
}
