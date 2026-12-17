"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Search, ChevronLeft, LoaderCircle } from "lucide-react";
import ArabicReader from "@/components/ArabicReader";
import { useAppLanguage } from "../AppLanguageContext";
import { searchQuran, useQuranReader } from "../features/quran/useQuranReader";
import { useAudioPlayer } from "../features/audio/AudioPlayerContext";

export default function QuranPage() {
  const { language } = useAppLanguage();
  const kn = language === "kn";
  const params = useSearchParams();
  const { dataset, entries, state, status, updateState } = useQuranReader();
  const player = useAudioPlayer();
  const [search, setSearch] = useState("");
  const requestedSurah = Number(params.get("surah"));
  const requestedAyah = Number(params.get("ayah"));
  const requestedIndex = Number.isInteger(requestedSurah) && Number.isInteger(requestedAyah)
    ? entries.findIndex((entry) => entry.surah === requestedSurah && entry.number === requestedAyah) : -1;
  const persistedIndex = entries.findIndex((entry) => entry.contentId === state.entryId);
  const selectedIndex = requestedIndex >= 0 ? requestedIndex : Math.max(0, persistedIndex);
  const selected = entries[selectedIndex];
  const surah = selected ? dataset.surahs[selected.surah - 1] : null;
  const results = useMemo(() => searchQuran(dataset, search).slice(0, 40), [dataset, search]);
  useEffect(() => {
    if (selected && state.entryId !== selected.contentId) void updateState({ entryId: selected.contentId });
  }, [selected, state.entryId, updateState]);
  function goTo(surahNumber, ayahNumber = 1) {
    const target = entries.find((entry) => entry.surah === surahNumber && entry.number === ayahNumber);
    if (target) void updateState({ entryId: target.contentId });
  }
  async function playRecitation() {
    if (!surah) return;
    try {
      const response = await fetch(`/api/audio/recitation?surah=${surah.number}`);
      if (!response.ok) throw new Error("unavailable");
      const audio = await response.json();
      await player.playTrack({ kind: "recitation", title: audio.title, url: audio.url, artist: "Mishary Alafasy" });
    } catch { /* audio failure does not affect Quran text */ }
  }
  if (status.loading && !dataset) return <main className="min-h-[calc(100dvh-190px)] bg-[#0B477F] p-5 text-white"><LoaderCircle className="animate-spin" />{kn ? "ಕುರ್‌ಆನ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ…" : "Loading Quran…"}</main>;
  if (!dataset) return <main className="min-h-[calc(100dvh-190px)] bg-[#E8EFF5] p-5"><Link href="/app/library" className="font-semibold text-[#104B84]">{kn ? "ಗ್ರಂಥಾಲಯಕ್ಕೆ ಹಿಂತಿರುಗಿ" : "Back to library"}</Link><p className="mt-6 text-sm text-red-800">{status.error}</p></main>;
  const currentJuz = dataset.juz.findLast((item) => {
    const boundary = dataset.surahs.slice(0, item.surah - 1).reduce((total, itemValue) => total + itemValue.ayahs.length, 0) + item.ayah;
    return selected?.globalIndex >= boundary;
  })?.number || 1;
  return <main className="min-h-[calc(100dvh-190px)] bg-[linear-gradient(180deg,#0B477F_0%,#E8EFF5_35%,#F6F8FA_100%)] px-[14px] pb-8"><header className="flex items-center gap-3 pb-4 pt-2 text-white"><Link href="/app/library" className="grid size-10 place-items-center rounded-full border border-white/35" aria-label={kn ? "ಹಿಂದೆ" : "Back"}><ChevronLeft size={19} /></Link><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#E8C77D]">{kn ? "ಸ್ಥಳೀಯ ಓದು" : "Local reading"}</p><h1 className="font-serif text-2xl font-semibold">{kn ? "ಕುರ್‌ಆನ್" : "Quran"}</h1></div></header>
    <section className="rounded-2xl border border-[#DCE4ED] bg-white p-3 shadow-sm"><div className="grid gap-2 sm:grid-cols-2"><label className="text-sm font-semibold text-[#142C54]">{kn ? "ಸೂರಾ" : "Surah"}<select value={selected?.surah || 1} onChange={(event) => goTo(Number(event.target.value))} className="mt-1 min-h-11 w-full rounded-lg border border-[#CAD9E6] px-2">{dataset.surahs.map((item) => <option key={item.number} value={item.number}>{item.number} — {item.nameAr} — {kn ? item.nameTransliterated : item.nameEn}</option>)}</select></label><label className="text-sm font-semibold text-[#142C54]">{kn ? "ಜುಝ್" : "Juz"}<select value={currentJuz} onChange={(event) => { const boundary = dataset.juz[Number(event.target.value) - 1]; goTo(boundary.surah, boundary.ayah); }} className="mt-1 min-h-11 w-full rounded-lg border border-[#CAD9E6] px-2">{dataset.juz.map((item) => <option key={item.number} value={item.number}>{kn ? "ಜುಝ್" : "Juz"} {item.number}</option>)}</select></label></div><label className="mt-3 flex min-h-11 items-center gap-2 rounded-lg border border-[#CAD9E6] px-3"><Search size={17} aria-hidden="true" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={kn ? "ಸೂರಾ ಹೆಸರು, ಸಂಖ್ಯೆ ಅಥವಾ ಅರಬಿ ಹುಡುಕಿ" : "Search Surah, number or Arabic text"} className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none" /></label>{search && <div className="mt-2 max-h-52 overflow-auto rounded-lg border border-[#DCE4ED]">{results.length ? results.map((result) => <button type="button" key={result.contentId} onClick={() => { goTo(result.surah, result.ayah); setSearch(""); }} className="block w-full border-b border-[#E8EFF5] px-3 py-2 text-left text-sm last:border-0 hover:bg-[#F3F7FB]"><span className="font-semibold text-[#104B84]">{result.surah}:{result.ayah} · {kn ? result.nameKn : result.nameEn}</span><span dir="rtl" lang="ar" className="mt-1 block truncate text-right">{result.text}</span></button>) : <p className="p-3 text-sm text-[#42566E]">{kn ? "ಯಾವುದೇ ಫಲಿತಾಂಶ ಇಲ್ಲ." : "No results."}</p>}</div>}</section>
    {selected && <><p className="mt-3 text-center text-xs text-[#42566E]">{surah.nameAr} · {kn ? surah.nameTransliterated : surah.nameEn} · {selected.surah}:{selected.number}</p><button type="button" onClick={() => void playRecitation()} className="mx-auto mb-3 flex min-h-11 items-center gap-2 rounded-xl border border-[#B9CADD] bg-white px-4 text-sm font-semibold text-[#104B84]">▶ {kn ? "ಮಿಶಾರಿ ಪಠಣ ಪ್ಲೇ ಮಾಡಿ" : "Play Mishary recitation"}</button><ArabicReader entry={selected} categoryLabel={`${kn ? "ಸೂರಾ" : "Surah"} ${selected.surah}`} language={language} previous={entries[selectedIndex - 1]} next={entries[selectedIndex + 1]} onPrevious={() => void updateState({ entryId: entries[selectedIndex - 1]?.contentId })} onNext={() => void updateState({ entryId: entries[selectedIndex + 1]?.contentId })} state={state} updateState={updateState} /></>}
    <footer className="mt-4 rounded-xl border border-[#DCE4ED] bg-white p-4 text-xs leading-5 text-[#42566E]"><p>Tanzil Quran Text (Uthmani, Version 1.1) · Copyright © 2007–2026 Tanzil Project · CC BY 3.0.</p><a href="https://tanzil.net/" target="_blank" rel="noreferrer" className="font-semibold text-[#104B84] underline">{kn ? "ಮೂಲ ಮತ್ತು ನವೀಕರಣಗಳನ್ನು ವೀಕ್ಷಿಸಿ" : "View Tanzil source and updates"}</a></footer>
  </main>;
}
