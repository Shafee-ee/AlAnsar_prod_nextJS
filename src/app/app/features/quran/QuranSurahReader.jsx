"use client";

import { ArrowLeft, ArrowRight, Minus, Moon, Plus, Sun } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import BookmarkButton from "@/app/app/features/account/BookmarkButton";
import { ayahNumberForPage, pageIndexForAyah, paginateAyahRanges, quranAyahMarker } from "../../../../lib/quranPagination.js";
import { displayedSurahAyahText, hasSurahOpeningBismillah, surahOpeningBismillah } from "../../../../lib/quranSurahOpening.js";

const BACKGROUNDS = {
  white: "bg-[var(--mobile-surface)] text-[var(--mobile-text)]",
  sepia: "bg-[#F5EBD8] text-[#3D3022]",
  dark: "bg-[#182331] text-[#F6F0E4]",
};
const ARABIC_LINE_HEIGHT = 1.9;
const MIN_READING_HEIGHT = 190;
const BOTTOM_RESERVED_HEIGHT = 82;

function appendAyahMarkup(container, ayahs, start, end, surah, surahArabicName) {
  const fragment = document.createDocumentFragment();
  if (start === 0) {
    const heading = document.createElement("div");
    heading.className = "mb-2 text-center text-[0.72em] font-semibold";
    heading.textContent = surahArabicName;
    fragment.append(heading);
    if (hasSurahOpeningBismillah(surah)) {
      const bismillah = document.createElement("div");
      bismillah.className = "mb-3 text-center";
      bismillah.textContent = surahOpeningBismillah();
      fragment.append(bismillah);
    }
  }
  for (let index = start; index < end; index += 1) {
    const ayah = ayahs[index];
    const verse = document.createElement("span");
    verse.append(document.createTextNode(displayedSurahAyahText(surah, ayah)));
    const markerText = quranAyahMarker(ayah.number);
    if (markerText) {
      const marker = document.createElement("span");
      marker.className = "quran-ayah-marker";
      marker.dir = "rtl";
      marker.lang = "ar";
      marker.textContent = markerText;
      verse.append(marker);
    }
    fragment.append(verse, document.createTextNode(" "));
  }
  container.replaceChildren(fragment);
}

export default function QuranSurahReader({ surah, surahArabicName, ayahs, currentAyah, language, state, updateState, onAyahChange }) {
  const kn = language === "kn";
  const areaRef = useRef(null);
  const pageTextRef = useRef(null);
  const measureTextRef = useRef(null);
  const navigationRef = useRef(null);
  const [availableHeight, setAvailableHeight] = useState(420);
  const [layoutRevision, setLayoutRevision] = useState(0);
  const [pages, setPages] = useState([]);
  const fontSize = Number.isFinite(state.fontSize) ? state.fontSize : 28;
  const background = BACKGROUNDS[state.background] || BACKGROUNDS.white;
  const selectedIndex = Math.max(0, ayahs.findIndex((ayah) => ayah.number === currentAyah));

  useEffect(() => {
    const updateViewport = () => {
      const viewportHeight = window.visualViewport?.height || window.innerHeight;
      const top = areaRef.current?.getBoundingClientRect().top ?? 230;
      const navigationHeight = navigationRef.current?.getBoundingClientRect().height ?? 56;
      const nextHeight = Math.max(MIN_READING_HEIGHT, Math.floor(viewportHeight - top - navigationHeight - BOTTOM_RESERVED_HEIGHT));
      setAvailableHeight(nextHeight);
      setLayoutRevision((revision) => revision + 1);
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    window.visualViewport?.addEventListener("resize", updateViewport);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateViewport);
    if (areaRef.current) observer?.observe(areaRef.current.parentElement || areaRef.current);
    return () => {
      window.removeEventListener("resize", updateViewport);
      window.visualViewport?.removeEventListener("resize", updateViewport);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function repaginate() {
      const visible = pageTextRef.current;
      const measure = measureTextRef.current;
      if (!visible || !measure || !ayahs.length) {
        setPages(ayahs.length ? [{ start: 0, end: ayahs.length }] : []);
        return;
      }
      try {
        await document.fonts?.load?.(`${fontSize}px "Amiri Quran"`);
        await document.fonts?.ready;
      } catch {
        // The local fallback keeps the complete Ayahs visible if FontFaceSet is unavailable.
      }
      if (cancelled) return;
      measure.style.width = `${visible.getBoundingClientRect().width}px`;
      measure.style.fontSize = `${fontSize}px`;
      measure.style.lineHeight = String(ARABIC_LINE_HEIGHT);
      const nextPages = paginateAyahRanges(ayahs.length, availableHeight, (start, end) => {
        appendAyahMarkup(measure, ayahs, start, end, surah, surahArabicName);
        return measure.getBoundingClientRect().height;
      });
      if (!cancelled) setPages(nextPages.length ? nextPages : [{ start: 0, end: ayahs.length }]);
    }
    void repaginate();
    return () => { cancelled = true; };
  }, [ayahs, availableHeight, fontSize, layoutRevision, surah, surahArabicName]);

  const pageIndex = pageIndexForAyah(pages, selectedIndex);
  const activePage = pages[pageIndex] || { start: 0, end: ayahs.length };
  const visibleAyahs = useMemo(() => ayahs.slice(activePage.start, activePage.end), [ayahs, activePage.start, activePage.end]);
  const pageStartAyah = ayahs[activePage.start]?.number || 1;
  const pageEndAyah = ayahs[Math.max(activePage.start, activePage.end - 1)]?.number || pageStartAyah;
  const currentEntry = ayahs[selectedIndex] || ayahs[0];

  function changeFontSize(delta) {
    void updateState({ fontSize: Math.max(18, Math.min(42, fontSize + delta)) });
  }

  return <article className={`overflow-hidden rounded-2xl border border-[var(--mobile-border)] ${background}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-current/10 p-2.5">
      <div className="flex items-center gap-1" aria-label={kn ? "ಅರಬಿ ಪಠ್ಯದ ಗಾತ್ರ" : "Arabic text size"}>
        <button type="button" aria-label={kn ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಕಡಿಮೆ ಮಾಡಿ" : "Decrease Arabic text size"} className="grid min-h-10 min-w-10 place-items-center rounded-lg border border-[var(--mobile-border)] text-[var(--mobile-brand)]" onClick={() => changeFontSize(-2)}><Minus size={16} /></button>
        <span className="min-w-10 text-center text-sm tabular-nums">{fontSize}</span>
        <button type="button" aria-label={kn ? "ಅರಬಿ ಅಕ್ಷರ ಗಾತ್ರ ಹೆಚ್ಚಿಸಿ" : "Increase Arabic text size"} className="grid min-h-10 min-w-10 place-items-center rounded-lg border border-[var(--mobile-border)] text-[var(--mobile-brand)]" onClick={() => changeFontSize(2)}><Plus size={16} /></button>
      </div>
      <div className="flex items-center gap-1" aria-label={kn ? "ಓದುವ ಹಿನ್ನೆಲೆ" : "Reader background"}>
        <button type="button" aria-label={kn ? "ತಿಳಿ ಹಿನ್ನೆಲೆ" : "Light background"} aria-pressed={state.background === "white"} className={`grid min-h-10 min-w-10 place-items-center rounded-lg border border-[var(--mobile-border)] ${state.background === "white" ? "bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "text-[var(--mobile-text-secondary)]"}`} onClick={() => void updateState({ background: "white", textColor: "ink" })}><Sun size={16} /></button>
        <button type="button" aria-label={kn ? "ಸೆಪಿಯಾ ಹಿನ್ನೆಲೆ" : "Sepia background"} aria-pressed={state.background === "sepia"} className={`grid min-h-10 min-w-10 place-items-center rounded-lg border border-[var(--mobile-border)] ${state.background === "sepia" ? "bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "text-[var(--mobile-text-secondary)]"}`} onClick={() => void updateState({ background: "sepia", textColor: "warm" })}>◐</button>
        <button type="button" aria-label={kn ? "ಕತ್ತಲೆ ಹಿನ್ನೆಲೆ" : "Dark background"} aria-pressed={state.background === "dark"} className={`grid min-h-10 min-w-10 place-items-center rounded-lg border border-[var(--mobile-border)] ${state.background === "dark" ? "bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "text-[var(--mobile-text-secondary)]"}`} onClick={() => void updateState({ background: "dark", textColor: "soft" })}><Moon size={16} /></button>
      </div>
    </div>

    <div ref={areaRef} className="relative">
      <div ref={pageTextRef} dir="rtl" lang="ar" className="quran-mushaf-arabic min-h-full overflow-y-auto px-4 py-4 text-right" style={{ height: `${availableHeight}px`, fontSize: `${fontSize}px`, lineHeight: ARABIC_LINE_HEIGHT }}>
        {activePage.start === 0 && <>
          <div className="mb-2 text-center text-[0.72em] font-semibold">{surahArabicName}</div>
          {hasSurahOpeningBismillah(surah) && <div className="mb-3 text-center">{surahOpeningBismillah()}</div>}
        </>}
        {visibleAyahs.map((ayah) => <span key={`${surah}-${ayah.number}`}>
          <button type="button" onClick={() => onAyahChange(ayah.number)} aria-label={`Ayah ${ayah.number}`} aria-current={currentAyah === ayah.number ? "location" : undefined} className="quran-inline-ayah align-baseline">
            {displayedSurahAyahText(surah, ayah)}<span className="quran-ayah-marker" dir="rtl" lang="ar" aria-hidden="true">{quranAyahMarker(ayah.number)}</span>
          </button>{" "}
        </span>)}
      </div>
      <div className="pointer-events-none invisible absolute -left-[10000px] top-0" aria-hidden="true">
        <p ref={measureTextRef} dir="rtl" lang="ar" className="quran-mushaf-arabic m-0 px-4 py-4 text-right" style={{ fontSize: `${fontSize}px`, lineHeight: ARABIC_LINE_HEIGHT }} />
      </div>
    </div>

    <div ref={navigationRef} className="flex flex-wrap items-center justify-between gap-2 border-t border-current/10 p-2.5">
      <button type="button" disabled={pageIndex <= 0} onClick={() => onAyahChange(ayahNumberForPage(ayahs, pages, pageIndex - 1) || 1)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[var(--mobile-border)] px-3 text-sm font-semibold text-[var(--mobile-brand)] disabled:opacity-40"><ArrowLeft size={16} />{kn ? "ಹಿಂದಿನ ಪುಟ" : "Previous page"}</button>
      <div className="flex min-w-0 flex-1 flex-col items-center text-center">
        <span aria-live="polite" className="text-xs font-semibold tabular-nums">{kn ? `ಪುಟ ${pageIndex + 1} / ${Math.max(1, pages.length)}` : `Page ${pageIndex + 1} of ${Math.max(1, pages.length)}`}</span>
        <span className="text-[10px] text-[var(--mobile-text-secondary)]">{kn ? `ಆಯತ್ ${pageStartAyah}–${pageEndAyah}` : `Ayahs ${pageStartAyah}–${pageEndAyah}`}</span>
      </div>
      {currentEntry && <BookmarkButton type="quran" id={`quran:${String(surah).padStart(3, "0")}:${String(currentEntry.number).padStart(3, "0")}`} mobileAppearance />}
      <button type="button" disabled={pageIndex >= pages.length - 1} onClick={() => onAyahChange(ayahNumberForPage(ayahs, pages, pageIndex + 1) || pageEndAyah)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[var(--mobile-border)] px-3 text-sm font-semibold text-[var(--mobile-brand)] disabled:opacity-40">{kn ? "ಮುಂದಿನ ಪುಟ" : "Next page"}<ArrowRight size={16} /></button>
    </div>
  </article>;
}
