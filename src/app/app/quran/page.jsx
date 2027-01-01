"use client";

import Link from "next/link";
import { BookOpen, ChevronRight, CircleX, Headphones, Radio, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAppLanguage } from "../AppLanguageContext";
import { MobileBackButton, MobileScreenHeader, MobileSegmentedControl, MobileSurface } from "../components/MobilePrimitives";
import { searchQuran, useQuranReader } from "../features/quran/useQuranReader";
import SurahListRow from "../features/quran/SurahListRow";
import QuranSavedSections from "../features/quran/QuranSavedSections";
import QuranSurahReader from "../features/quran/QuranSurahReader";
import { useAudioPlayer } from "../features/audio/AudioPlayerContext";
import { resolveQuranSelectedIndex } from "../../../lib/quranPagination.js";
import { saveRecentSurah } from "../../../lib/quranRecent.js";

export default function QuranPage() {
  const { language } = useAppLanguage();
  const kn = language === "kn";
  const params = useSearchParams();
  const { dataset, entries, surahMetadata, state, status, updateState } = useQuranReader();
  const player = useAudioPlayer();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState(() => params.get("section") === "saved" ? "saved" : "surah");
  const [readerOpen, setReaderOpen] = useState(() => Boolean(params.get("surah") && params.get("ayah")));
  const [appliedRequestedIndex, setAppliedRequestedIndex] = useState(-1);
  const requestedSurah = Number(params.get("surah"));
  const requestedAyah = Number(params.get("ayah"));
  const requestedIndex = Number.isInteger(requestedSurah) && Number.isInteger(requestedAyah)
    ? entries.findIndex((entry) => entry.surah === requestedSurah && entry.number === requestedAyah)
    : -1;
  const persistedIndex = entries.findIndex((entry) => entry.contentId === state.entryId);
  const selectedIndex = resolveQuranSelectedIndex(requestedIndex, appliedRequestedIndex, persistedIndex);
  const selected = selectedIndex >= 0 ? entries[selectedIndex] : null;
  const selectedSurahMetadata = selected ? surahMetadata[selected.surah - 1] : null;
  const results = useMemo(() => searchQuran(dataset, search).slice(0, 30), [dataset, search]);

  useEffect(() => {
    if (surahMetadata.length) player.setSurahMetadata(surahMetadata);
  }, [player.setSurahMetadata, surahMetadata]);

  useEffect(() => {
    if (requestedIndex >= 0 && selected) {
      saveRecentSurah(selected.surah);
      if (state.entryId !== selected.contentId) void updateState({ entryId: selected.contentId });
      else setAppliedRequestedIndex(requestedIndex);
    }
    if (requestedIndex >= 0) setReaderOpen(true);
  }, [requestedIndex, selected, state.entryId, updateState]);

  function openReader(surahNumber, ayahNumber = 1) {
    const target = entries.find((entry) => entry.surah === surahNumber && entry.number === ayahNumber);
    if (!target) return;
    setReaderOpen(true);
    saveRecentSurah(surahNumber);
    void updateState({ entryId: target.contentId });
  }

  function playRecitation(surahNumber) {
    const metadata = surahMetadata[surahNumber - 1];
    if (metadata) void player.playRecitation(surahNumber, { metadata, expand: true });
  }

  function playbackFor(number) {
    const active = player.track?.kind === "recitation" && player.track.surahNumber === number;
    const loading = active && (player.status === "loading" || player.status === "buffering");
    return {
      loading,
      playing: active && player.status === "playing",
      failed: !loading && active && player.status === "error",
    };
  }

  if (status.loading && !dataset) return <main className="min-h-[calc(100dvh-190px)] bg-[var(--mobile-page)] p-5 text-[var(--mobile-text)]" role="status">{kn ? "ಕುರ್‌ಆನ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ…" : "Loading Quran…"}</main>;
  if (!dataset) return <main className="min-h-[calc(100dvh-190px)] bg-[var(--mobile-page)] p-5 text-[var(--mobile-text)]"><MobileBackButton href="/app/library" label={kn ? "ಗ್ರಂಥಾಲಯಕ್ಕೆ ಹಿಂತಿರುಗಿ" : "Back to library"} /><p role="alert" className="mt-6 text-sm text-[var(--mobile-error)]">{status.error}</p></main>;

  const currentJuz = selected ? (dataset.juz.findLast((item) => {
    const boundary = dataset.surahs.slice(0, item.surah - 1).reduce((total, value) => total + value.ayahs.length, 0) + item.ayah;
    return selected.globalIndex >= boundary;
  })?.number || 1) : null;
  const selectedSurahAyahs = selected ? dataset.surahs[selected.surah - 1]?.ayahs || [] : [];
  const segmentItems = [
    { value: "surah", label: kn ? "ಸೂರಾಗಳು" : "Surah" },
    { value: "juz", label: kn ? "ಜುಝ್" : "Juz" },
    { value: "saved", label: kn ? "ಉಳಿಸಿದವು" : "Saved" },
  ];

  const pageBottomSpacing = player.track && !player.expanded ? "pb-[calc(7rem+var(--mobile-safe-bottom))]" : "pb-[calc(1rem+var(--mobile-safe-bottom))]";
  if (readerOpen && selected && selectedSurahMetadata) return <main className={`min-h-[calc(100dvh-190px)] bg-[var(--mobile-page)] ${pageBottomSpacing} text-[var(--mobile-text)]`}>
    <MobileScreenHeader title={selectedSurahMetadata.canonicalName} leading={<MobileBackButton onClick={() => setReaderOpen(false)} label={kn ? "ಕುರ್‌ಆನ್ ಪಟ್ಟಿಗೆ ಹಿಂತಿರುಗಿ" : "Back to Quran list"} />} />
    <div className="mx-3 mt-3 flex items-center justify-between gap-2 sm:mx-4">
      <p className="min-w-0 text-sm text-[var(--mobile-text-secondary)]">{kn ? `ಸೂರಾ ${selected.surah} · ಆಯತ್ ${selected.number} · ಜುಝ್ ${currentJuz}` : `Surah ${selected.surah} · Ayah ${selected.number} · Juz ${currentJuz}`}</p>
      <Link href="/app/radio" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[var(--mobile-quran-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Radio size={17} />{kn ? "ರೇಡಿಯೋ" : "Radio"}</Link>
    </div>
    <section className="mx-3 mt-2 sm:mx-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[var(--mobile-text-secondary)]"><Headphones size={15} className="shrink-0 text-[var(--mobile-quran-accent)]" />{kn ? "ಮಿಶಾರಿ ಅಲ್-ಅಫಾಸಿ ಪಠಣ" : "Mishary Alafasy recitation"}</p>
        <button type="button" onClick={() => void playRecitation(selected.surah)} disabled={playbackFor(selected.surah).loading} aria-busy={playbackFor(selected.surah).loading} className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold text-[var(--mobile-quran-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] disabled:opacity-60">{playbackFor(selected.surah).playing ? (kn ? "ವಿರಾಮ" : "Pause") : playbackFor(selected.surah).failed ? (kn ? "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ" : "Retry") : playbackFor(selected.surah).loading ? (kn ? "ಲೋಡ್ ಆಗುತ್ತಿದೆ…" : "Loading…") : (kn ? "ಪ್ಲೇ" : "Play")}</button>
      </div>
      {playbackFor(selected.surah).failed && <p role="alert" className="mb-2 text-xs text-[var(--mobile-error)]">{kn ? "ಪಠಣವನ್ನು ಪ್ಲೇ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ." : "Could not play the recitation. Check your connection and try again."}</p>}
      <QuranSurahReader surah={selected.surah} surahArabicName={selectedSurahMetadata.arabicName} ayahs={selectedSurahAyahs} currentAyah={selected.number} language={language} state={state} updateState={updateState} onAyahChange={(ayahNumber) => {
        const target = entries.find((entry) => entry.surah === selected.surah && entry.number === ayahNumber);
        if (target) { saveRecentSurah(selected.surah); void updateState({ entryId: target.contentId }); }
      }} />
    </section>
  </main>;

  return <main className={`min-h-[calc(100dvh-190px)] bg-[var(--mobile-page)] ${pageBottomSpacing} text-[var(--mobile-text)]`}>
    <MobileScreenHeader title={kn ? "ಕುರ್‌ಆನ್" : "Quran"} leading={<MobileBackButton href="/app/library" label={kn ? "ಗ್ರಂಥಾಲಯಕ್ಕೆ ಹಿಂತಿರುಗಿ" : "Back to library"} />} actions={<Link href="/app/radio" aria-label={kn ? "ಕುರ್‌ಆನ್ ರೇಡಿಯೋ" : "Quran Radio"} className="grid size-11 shrink-0 place-items-center rounded-lg text-[var(--mobile-on-header)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Radio size={19} /></Link>} />
    {selected && selectedSurahMetadata && <MobileSurface className="mx-3 mt-3 p-3 sm:mx-4">
      <p className="text-[11px] font-semibold text-[var(--mobile-text-muted)]">{kn ? "ಓದುವುದನ್ನು ಮುಂದುವರಿಸಿ" : "Continue reading"}</p>
      <button type="button" onClick={() => { setReaderOpen(true); void updateState({ entryId: selected.contentId }); }} className="mt-1 flex min-h-11 w-full items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><BookOpen size={18} className="shrink-0 text-[var(--mobile-quran-accent)]" /><span className="min-w-0 flex-1"><span className="block font-semibold">{selectedSurahMetadata.canonicalName}</span><span className="block text-xs leading-5 text-[var(--mobile-text-secondary)]">{kn ? `ಸೂರಾ ${selected.surah} · ಆಯತ್ ${selected.number}` : `Surah ${selected.surah} · Ayah ${selected.number}`}</span></span><ChevronRight size={18} className="shrink-0 text-[var(--mobile-quran-accent)]" /></button>
    </MobileSurface>}

    <section className="mx-3 mt-4 sm:mx-4" aria-label={kn ? "ಕುರ್‌ಆನ್ ವಿಷಯ" : "Quran content"}>
      <MobileSegmentedControl items={segmentItems} value={tab} onChange={setTab} label={kn ? "ಕುರ್‌ಆನ್ ವಿಭಾಗ" : "Quran sections"} />
      <label className="mt-3 flex min-h-12 items-center gap-2 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-[var(--mobile-text-muted)] focus-within:border-[var(--mobile-focus)] focus-within:outline focus-within:outline-1 focus-within:outline-[var(--mobile-focus)]">
        <Search size={18} className="shrink-0" aria-hidden="true" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} aria-label={kn ? "ಸೂರಾ, ಸಂಖ್ಯೆ ಅಥವಾ ಆಯತ್ ಹುಡುಕಿ" : "Search Surah, number or ayah"} placeholder={kn ? "ಸೂರಾ, ಸಂಖ್ಯೆ ಅಥವಾ ಅರಬಿ ಹುಡುಕಿ" : "Search Surah, number or Arabic"} className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[var(--mobile-text)] outline-none placeholder:text-[var(--mobile-text-muted)]" />
        {search && <button type="button" onClick={() => setSearch("")} aria-label={kn ? "ಹುಡುಕಾಟ ಅಳಿಸಿ" : "Clear search"} className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--mobile-quran-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><CircleX size={18} /></button>}
      </label>

      {search ? <section className="mt-3 overflow-hidden rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)]" aria-live="polite">
        {results.length ? <ol>{results.map((result) => {
          const metadata = surahMetadata[result.surah - 1];
          const resultText = result.matchKind === "ayah" || result.matchKind === "surah-number"
            ? (kn ? `ಹೊಂದಾಣಿಕೆ: ಸೂರಾ ${result.surah} · ಆಯತ್ ${result.ayah}` : `Match: Surah ${result.surah} · Ayah ${result.ayah}`)
            : result.matchKind === "verse-text"
              ? (kn ? `ಸೂರಾ ${result.surah} · ಆಯತ್ ${result.ayah}` : `Surah ${result.surah} · Ayah ${result.ayah}`)
              : (kn ? `${metadata.ayahCount} ಆಯತ್ · ${metadata.revelationClassification === "Meccan" ? "ಮಕ್ಕಿ" : "ಮದನಿ"}` : `${metadata.ayahCount} Ayahs · ${metadata.revelationClassification}`);
          return <SurahListRow key={result.contentId} metadata={metadata} language={language} onOpen={() => { openReader(result.surah, result.ayah); setSearch(""); }} onPlay={() => void playRecitation(result.surah)} playback={playbackFor(result.surah)} detail={<><p className="text-[var(--mobile-text-secondary)]">{resultText}</p>{result.matchKind === "ayah" || result.matchKind === "verse-text" ? <p dir="rtl" lang="ar" className="quran-arabic mt-1 line-clamp-2 text-right text-lg leading-8 text-[var(--mobile-text)]">{result.text}</p> : null}</>} />;
        })}</ol> : <p className="px-4 py-5 text-center text-sm text-[var(--mobile-text-secondary)]">{kn ? "ಹೊಂದಾಣಿಕೆಯ ಫಲಿತಾಂಶಗಳು ಕಂಡುಬಂದಿಲ್ಲ." : "No matching results found."}</p>}
      </section> : tab === "surah" ? <section className="mt-3 overflow-hidden rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)]" aria-label={kn ? "ಸೂರಾಗಳ ಪಟ್ಟಿ" : "Surah list"}><ol>{surahMetadata.map((metadata) => <SurahListRow key={metadata.number} metadata={metadata} language={language} onOpen={() => openReader(metadata.number)} onPlay={() => void playRecitation(metadata.number)} playback={playbackFor(metadata.number)} detail={playbackFor(metadata.number).loading || playbackFor(metadata.number).playing || playbackFor(metadata.number).failed} />)}</ol></section> : tab === "juz" ? <section className="mt-3 overflow-hidden rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)]" aria-label={kn ? "ಜುಝ್ ಪಟ್ಟಿ" : "Juz list"}><ol>{dataset.juz.map((item) => <li key={item.number} className="border-b border-[var(--mobile-divider)] last:border-b-0"><button type="button" onClick={() => openReader(item.surah, item.ayah)} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--mobile-focus)]"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--mobile-selected)] text-sm font-semibold text-[var(--mobile-quran-accent)]">{item.number}</span><span className="min-w-0 flex-1 text-sm font-semibold">{kn ? `ಜುಝ್ ${item.number}` : `Juz ${item.number}`}</span><span className="text-xs text-[var(--mobile-text-muted)]">{kn ? `ಸೂರಾ ${item.surah} · ಆಯತ್ ${item.ayah}` : `Surah ${item.surah} · Ayah ${item.ayah}`}</span><ChevronRight size={17} className="shrink-0 text-[var(--mobile-text-muted)]" /></button></li>)}</ol></section> : <QuranSavedSections surahMetadata={surahMetadata} />}
    </section>
    <footer className="mx-3 mt-5 border-t border-[var(--mobile-divider)] px-1 pt-3 text-xs leading-5 text-[var(--mobile-text-muted)] sm:mx-4"><p>Tanzil Quran Text (Uthmani, Version 1.1) · Copyright © 2007–2026 Tanzil Project · CC BY 3.0.</p><a href="https://tanzil.net/" target="_blank" rel="noreferrer" className="font-semibold text-[var(--mobile-quran-accent)] underline">{kn ? "ಮೂಲ ಮತ್ತು ನವೀಕರಣಗಳನ್ನು ವೀಕ್ಷಿಸಿ" : "View Tanzil source and updates"}</a></footer>
    <div className="mx-3 mt-5 pb-2 sm:mx-4"><Link href="/app/quran/read" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--mobile-quran-accent)] px-4 text-sm font-semibold text-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]"><BookOpen size={18} />{kn ? "ಕುರ್‌ಆನ್ ಓದಿ" : "Read Quran"}</Link></div>
  </main>;
}
