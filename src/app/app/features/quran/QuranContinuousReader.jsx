"use client";

import { ArrowLeft, ArrowRight, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppLanguage } from "../../AppLanguageContext";
import { useQuranReader } from "./useQuranReader";
import { displayedSurahAyahText, hasSurahOpeningBismillah, surahOpeningBismillah } from "../../../../lib/quranSurahOpening.js";
import { quranAyahMarker } from "../../../../lib/quranPagination.js";
import { quranAyahContentId } from "../../../../lib/quranSearch.js";
import { quranMarkerBoundary } from "../../../../lib/quranReadingMarker.js";

const BACKGROUNDS = {
  white: "bg-[var(--mobile-surface)] text-[var(--mobile-text)]",
  sepia: "bg-[#F5EBD8] text-[#3D3022]",
  dark: "bg-[#182331] text-[#F6F0E4]",
};

function ayahId(surah, ayah) { return quranAyahContentId(surah, ayah); }

export default function QuranContinuousReader() {
  const { language } = useAppLanguage();
  const kn = language === "kn";
  const router = useRouter();
  const params = useSearchParams();
  const { dataset, entries, surahMetadata, state, status, updateState } = useQuranReader();
  const [activeId, setActiveId] = useState(null);
  const [ready, setReady] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const scrollRef = useRef(null);
  const contentRef = useRef(null);
  const activeIdRef = useRef(null);
  const scrollFrameRef = useRef(0);
  const scrollIdleRef = useRef(0);
  const scrollToActiveRef = useRef(true);
  const [markerLayout, setMarkerLayout] = useState({ current: null, saved: null });

  const requestedSurah = Number(params.get("surah"));
  const requestedAyah = Number(params.get("ayah"));
  const requestedId = Number.isInteger(requestedSurah) && requestedSurah >= 1 && requestedSurah <= 114
    && Number.isInteger(requestedAyah) && requestedAyah >= 1
    ? ayahId(requestedSurah, requestedAyah) : null;
  const activeEntry = useMemo(() => entries.find((entry) => entry.contentId === activeId) || null, [activeId, entries]);
  const activeSurah = activeEntry?.surah || 1;
  const activeMetadata = activeEntry ? surahMetadata[activeSurah - 1] : null;
  const activeAyahs = dataset?.surahs[activeSurah - 1]?.ayahs || [];
  const activeMarkerId = state.readingMarkerId || null;
  const markerEntry = useMemo(() => entries.find((entry) => entry.contentId === activeMarkerId) || null, [activeMarkerId, entries]);
  const fontSize = Number.isFinite(state.fontSize) ? Math.max(20, Math.min(44, state.fontSize)) : 28;
  const background = BACKGROUNDS[state.background] || BACKGROUNDS.white;

  useEffect(() => {
    if (!entries.length || ready) return;
    const selected = entries.find((entry) => entry.contentId === requestedId)
      || entries.find((entry) => entry.contentId === state.entryId)
      || entries[0];
    activeIdRef.current = selected.contentId;
    setActiveId(selected.contentId);
    setReady(true);
    if (state.entryId !== selected.contentId) void updateState({ entryId: selected.contentId });
  }, [entries, ready, requestedId, state.entryId, updateState]);

  const positionMarker = useCallback(() => {
    const area = scrollRef.current;
    const getBoundary = (id) => {
      if (!area || !id) return null;
      const ayahIndex = activeAyahs.findIndex((ayah) => ayahId(activeSurah, ayah.number) === id);
      if (ayahIndex < 0) return null;
      const anchor = area.querySelector(`[data-quran-ayah="${id}"]`);
      const fragments = anchor ? Array.from(anchor.getClientRects()) : [];
      const lastFragment = fragments.at(-1);
      if (!lastFragment) return null;
      const nextAyah = activeAyahs[ayahIndex + 1];
      const nextAnchor = nextAyah ? area.querySelector(`[data-quran-ayah="${ayahId(activeSurah, nextAyah.number)}"]`) : null;
      const nextFragment = nextAnchor?.getClientRects()?.[0];
      const areaTop = area.getBoundingClientRect().top;
      const boundary = quranMarkerBoundary(lastFragment, nextFragment, fontSize);
      return boundary ? { top: Math.max(36, boundary.top - areaTop + area.scrollTop), spanning: boundary.spanning } : null;
    };
    const current = getBoundary(activeId);
    const saved = markerEntry?.surah === activeSurah ? getBoundary(markerEntry.contentId) : null;
    setMarkerLayout((prior) => {
      const same = (left, right) => left === right || (left && right && Math.abs(left.top - right.top) < 1 && left.spanning === right.spanning);
      return same(prior.current, current) && same(prior.saved, saved) ? prior : { current, saved };
    });
  }, [activeAyahs, activeId, activeSurah, fontSize, markerEntry]);

  useEffect(() => {
    if (!ready || !activeId || !scrollToActiveRef.current) return undefined;
    scrollToActiveRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      const area = scrollRef.current;
      const anchor = area?.querySelector(`[data-quran-ayah="${activeId}"]`);
      if (!area || !anchor) return;
      const top = anchor.getBoundingClientRect().top - area.getBoundingClientRect().top + area.scrollTop;
      area.scrollTo({ top: Math.max(0, top - 24), behavior: "auto" });
      window.requestAnimationFrame(positionMarker);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeId, fontSize, ready, positionMarker]);

  const onScroll = useCallback(() => {
    setScrolling(true);
    window.clearTimeout(scrollIdleRef.current);
    scrollIdleRef.current = window.setTimeout(() => setScrolling(false), 1500);
    if (scrollFrameRef.current) return;
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = 0;
      const area = scrollRef.current;
      if (!area) return;
      const targetY = area.getBoundingClientRect().top + Math.min(180, area.clientHeight * 0.34);
      const candidates = area.querySelectorAll("[data-quran-ayah]");
      let closest = null;
      let distance = Number.POSITIVE_INFINITY;
      candidates.forEach((node) => {
        const rect = node.getBoundingClientRect();
        if (rect.bottom < area.getBoundingClientRect().top || rect.top > area.getBoundingClientRect().bottom) return;
        const nextDistance = Math.abs((rect.top + Math.min(rect.height, fontSize * 1.6) / 2) - targetY);
        if (nextDistance < distance) { closest = node; distance = nextDistance; }
      });
      const nextId = closest?.getAttribute("data-quran-ayah");
      if (nextId && nextId !== activeIdRef.current) {
        activeIdRef.current = nextId;
        setActiveId(nextId);
        void updateState({ entryId: nextId });
      }
    });
  }, [fontSize, updateState]);

  useEffect(() => {
    positionMarker();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(positionMarker);
    if (scrollRef.current) observer?.observe(scrollRef.current);
    if (contentRef.current) observer?.observe(contentRef.current);
    return () => observer?.disconnect();
  }, [positionMarker]);

  useEffect(() => () => {
    window.clearTimeout(scrollIdleRef.current);
    if (scrollFrameRef.current) window.cancelAnimationFrame(scrollFrameRef.current);
  }, []);

  function changeFontSize(delta) {
    scrollToActiveRef.current = true;
    void updateState({ fontSize: Math.max(20, Math.min(44, fontSize + delta)) });
  }

  function chooseSurah(number, ayahNumber = 1) {
    const target = entries.find((entry) => entry.surah === number && entry.number === ayahNumber) || entries.find((entry) => entry.surah === number);
    if (!target) return;
    scrollToActiveRef.current = true;
    activeIdRef.current = target.contentId;
    setActiveId(target.contentId);
    void updateState({ entryId: target.contentId });
    router.replace(`/app/quran/read?surah=${number}&ayah=${target.number}`, { scroll: false });
  }

  function stepSurah(direction) {
    const number = activeSurah + direction;
    if (number >= 1 && number <= 114) chooseSurah(number);
  }

  if (status.loading && !dataset) return <main className="quran-continuous-reader flex min-h-0 flex-1 items-center justify-center px-5 text-sm text-[var(--mobile-text-secondary)]" role="status">{kn ? "ಕುರ್‌ಆನ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ…" : "Loading Quran…"}</main>;
  if (!dataset || !activeEntry || !activeMetadata) return <main className="quran-continuous-reader flex min-h-0 flex-1 flex-col p-4 text-[var(--mobile-text)]"><button type="button" onClick={() => router.push("/app/quran")} className="min-h-11 self-start text-sm font-semibold">{kn ? "ಕುರ್‌ಆನ್ ಪಟ್ಟಿಗೆ ಹಿಂತಿರುಗಿ" : "Back to Quran"}</button><p role="alert" className="mt-4 text-sm text-[var(--mobile-error)]">{status.error || (kn ? "ಕುರ್‌ಆನ್ ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ." : "The Quran could not be loaded.")}</p></main>;

  const previousName = activeSurah > 1 ? surahMetadata[activeSurah - 2]?.canonicalName : null;
  const nextName = activeSurah < 114 ? surahMetadata[activeSurah]?.canonicalName : null;
  const indicatorText = `${activeMetadata.canonicalName} · ${kn ? "ಆಯತ್" : "Ayah"} ${activeEntry.number}`;
  const showCurrentMarker = markerLayout.current && activeId !== state.readingMarkerId
    && (!markerLayout.saved || Math.abs(markerLayout.current.top - markerLayout.saved.top) >= 18);

  return <main className={`quran-continuous-reader flex min-h-0 flex-1 flex-col text-[var(--mobile-text)] ${background}`}>
    <header className="shrink-0 border-b border-current/10 px-3 pb-2 pt-[calc(var(--mobile-safe-top)+4px)]">
      <div className="flex min-h-11 items-center gap-2">
        <button type="button" onClick={() => router.push("/app/quran")} aria-label={kn ? "ಕುರ್‌ಆನ್ ಪಟ್ಟಿಗೆ ಹಿಂತಿರುಗಿ" : "Back to Quran list"} className="grid size-10 shrink-0 place-items-center rounded-lg text-[var(--mobile-quran-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><ArrowLeft size={20} /></button>
        <label className="min-w-0 flex-1">
          <span className="sr-only">{kn ? "ಸೂರಾ ಆಯ್ಕೆಮಾಡಿ" : "Select Surah"}</span>
          <select value={activeSurah} onChange={(event) => chooseSurah(Number(event.target.value))} className="min-h-10 w-full min-w-0 appearance-none rounded-lg bg-transparent px-1 text-center text-sm font-semibold text-[var(--mobile-text)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
            {surahMetadata.map((item) => <option key={item.number} value={item.number}>{item.number}. {item.canonicalName} · {item.arabicName}</option>)}
          </select>
        </label>
        <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-current/10">
          <button type="button" onClick={() => changeFontSize(-2)} aria-label={kn ? "ಅರಬಿ ಪಠ್ಯದ ಗಾತ್ರ ಕಡಿಮೆ ಮಾಡಿ" : "Decrease text size"} className="grid size-10 place-items-center rounded-l-lg focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Minus size={16} /></button>
          <span aria-live="polite" className="min-w-7 text-center text-xs tabular-nums">{fontSize}</span>
          <button type="button" onClick={() => changeFontSize(2)} aria-label={kn ? "ಅರಬಿ ಪಠ್ಯದ ಗಾತ್ರ ಹೆಚ್ಚಿಸಿ" : "Increase text size"} className="grid size-10 place-items-center rounded-r-lg focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Plus size={16} /></button>
        </div>
      </div>
    </header>

    <div ref={scrollRef} onScroll={onScroll} className="quran-continuous-scroll relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 pt-5" dir="rtl" lang="ar" aria-label={kn ? "ಕುರ್‌ಆನ್ ಓದುವ ಪಠ್ಯ" : "Quran reading text"}>
      <div ref={contentRef} className="quran-mushaf-arabic quran-continuous-text text-right" style={{ fontSize: `${fontSize}px`, lineHeight: 1.85 }}>
        <div className="mb-3 text-center text-[0.76em] font-semibold">{activeMetadata.arabicName}</div>
        {hasSurahOpeningBismillah(activeSurah) && <div className="mb-3 text-center">{surahOpeningBismillah()}</div>}
        {activeAyahs.map((ayah) => {
          const id = ayahId(activeSurah, ayah.number);
          return <button key={id} id={id} data-quran-ayah={id} type="button" aria-label={`${activeMetadata.canonicalName}, ${kn ? "ಆಯತ್" : "Ayah"} ${ayah.number}`} aria-current={activeId === id ? "location" : undefined} onClick={() => {
            activeIdRef.current = id;
            setActiveId(id);
            void updateState({ entryId: id });
          }} className="quran-inline-ayah align-baseline focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
            {displayedSurahAyahText(activeSurah, ayah)}<span className="quran-ayah-marker" dir="rtl" lang="ar" aria-hidden="true">{quranAyahMarker(ayah.number)}</span>{" "}
          </button>;
        })}
      </div>
      <div className="quran-marker-layer" aria-label={kn ? "ಓದುವ ಗುರುತುಗಳು" : "Reading markers"}>
        {markerLayout.saved && markerEntry && <div className={`quran-margin-marker is-saved ${scrolling ? "is-scrolling" : ""} ${markerLayout.saved.spanning ? "can-span" : ""}`} style={{ top: `${markerLayout.saved.top}px` }}>
          <button type="button" onClick={() => {
            scrollToActiveRef.current = true;
            activeIdRef.current = markerEntry.contentId;
            setActiveId(markerEntry.contentId);
            void updateState({ entryId: markerEntry.contentId });
          }} aria-label={kn ? `${markerEntry.surah} ಸೂರಾ ${markerEntry.number}ನೇ ಆಯತ್ ನಂತರದ ಓದುವ ಗುರುತು` : `Reading marker after ${markerEntry.surah}:${markerEntry.number}`} className="quran-marker-hitbox"><svg className="quran-bookmark-tip" viewBox="0 0 18 20" aria-hidden="true"><path d="M2 2.5c4.4 1.2 8.8 2.2 14 7.5-5.2 5.3-9.6 6.3-14 7.5 2.1-4.5 2.1-10.5 0-15Z" /></svg></button>
          <span className="quran-marker-line" aria-hidden="true" />
        </div>}
        {showCurrentMarker && <div className={`quran-margin-marker is-current ${scrolling ? "is-scrolling" : ""}`} style={{ top: `${markerLayout.current.top}px` }}>
          <button type="button" onClick={() => { void updateState({ readingMarkerId: activeId }); }} aria-label={kn ? `${activeSurah} ಸೂರಾ ${activeEntry.number}ನೇ ಆಯತ್ ನಂತರ ಓದುವ ಗುರುತು ಇರಿಸಿ` : `Set reading marker after ${activeSurah}:${activeEntry.number}`} className="quran-marker-hitbox"><svg className="quran-bookmark-tip" viewBox="0 0 18 20" aria-hidden="true"><path d="M2 2.5c4.4 1.2 8.8 2.2 14 7.5-5.2 5.3-9.6 6.3-14 7.5 2.1-4.5 2.1-10.5 0-15Z" /></svg></button>
          <span className="quran-marker-line" aria-hidden="true" />
        </div>}
      </div>
    </div>

    <footer className="quran-continuous-footer shrink-0 border-t border-current/10 px-3 pb-[calc(var(--mobile-safe-bottom)+5px)] pt-2">
      <div className="mb-1 text-center text-[11px] font-medium text-[var(--mobile-text-secondary)]">{indicatorText}</div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={!previousName} onClick={() => stepSurah(-1)} className="inline-flex min-h-10 min-w-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--mobile-quran-accent)] disabled:opacity-35"><ArrowLeft size={15} />{previousName ? <span className="max-w-24 truncate">{previousName}</span> : <span>{kn ? "ಹಿಂದಿನ ಸೂರಾ" : "Previous Surah"}</span>}</button>
        <span className="shrink-0 text-[10px] tabular-nums text-[var(--mobile-text-muted)]">{activeSurah} / 114</span>
        <button type="button" disabled={!nextName} onClick={() => stepSurah(1)} className="inline-flex min-h-10 min-w-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--mobile-quran-accent)] disabled:opacity-35">{nextName ? <span className="max-w-24 truncate">{nextName}</span> : <span>{kn ? "ಮುಂದಿನ ಸೂರಾ" : "Next Surah"}</span>}<ArrowRight size={15} /></button>
      </div>
    </footer>
  </main>;
}
