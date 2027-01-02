"use client";

import { ArrowLeft, ArrowRight, ArrowUpRight, Minus, Pause, Play, Plus, Settings2, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import BookmarkButton from "@/app/app/features/account/BookmarkButton";
import { useAudioPlayer } from "../audio/AudioPlayerContext";
import { useAppLanguage } from "../../AppLanguageContext";
import { useQuranReader } from "./useQuranReader";
import SurahFrame from "./ornaments/SurahFrame";
import AyahRosette from "./ornaments/AyahRosette";
import PageMedallion from "./ornaments/PageMedallion";
import QuranPageHeader from "./ornaments/QuranPageHeader";
import MushafBorder from "./ornaments/MushafBorder";
import BismillahOrnament from "./ornaments/BismillahOrnament";
import "./ornaments/Palette.css";
import { versePresentation } from "./ornaments/versePresentation.js";
import { toArabicIndicNumber } from "../../../../lib/quranPagination.js";
import { quranAyahContentId } from "../../../../lib/quranSearch.js";
import { buildQuranMushafPages, quranMushafAdjacentPageIndex, quranMushafPageIndexForAyah, quranMushafPageIndexForEntryId, quranMushafRtlSwipeStep } from "../../../../lib/quranMushafPages.js";
import { saveRecentSurah } from "../../../../lib/quranRecent.js";
import { continueGoalPage, correctQuranPageCompletion, markQuranPageCompleted, normalizeQuranJourney } from "../../../../lib/quranReadingGoals.js";

const BACKGROUNDS = {
  white: "bg-[var(--quran-reader-paper)] text-[var(--quran-reader-text)]",
  sepia: "bg-[var(--quran-reader-paper)] text-[var(--quran-reader-text)]",
  dark: "bg-[var(--quran-reader-paper)] text-[var(--quran-reader-text)]",
};

function ayahId(surah, ayah) { return quranAyahContentId(surah, ayah); }
function translatedGoalCopy(isKannada, english, kannada) { return isKannada ? kannada : english; }

export default function QuranMushafReader() {
  const { language } = useAppLanguage();
  const kn = language === "kn";
  const router = useRouter();
  const params = useSearchParams();
  const { dataset, surahMetadata, state, status, updateState } = useQuranReader();
  const player = useAudioPlayer();
  const [activeId, setActiveId] = useState(null);
  const [ready, setReady] = useState(false);
  const [transition, setTransition] = useState("");
  const [attributionOpen, setAttributionOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const scrollRef = useRef(null);
  const restoreAnchor = useRef(null);
  const activeIdRef = useRef(null);
  const scrollFrameRef = useRef(0);
  const transitionTimerRef = useRef(0);
  const touchStartRef = useRef(null);
  const settingsButtonRef = useRef(null);
  const closeButtonRef = useRef(null);
  const drawerHistoryRef = useRef(false);

  const pages = useMemo(() => dataset ? buildQuranMushafPages(dataset) : [], [dataset]);
  const requestedSurah = Number(params.get("surah"));
  const requestedAyah = Number(params.get("ayah"));
  const requestedId = Number.isInteger(requestedSurah) && requestedSurah >= 1 && requestedSurah <= 114
    && Number.isInteger(requestedAyah) && requestedAyah >= 1
    ? ayahId(requestedSurah, requestedAyah) : null;
  const activeEntry = useMemo(() => {
    if (!dataset || !activeId) return null;
    const [surahPart, ayahPart] = activeId.split(":").slice(-2).map(Number);
    const ayah = dataset.surahs[surahPart - 1]?.ayahs.find((item) => item.number === ayahPart);
    return ayah ? { ...ayah, surah: surahPart, contentId: activeId } : null;
  }, [activeId, dataset]);
  const activePageIndex = activeEntry ? quranMushafPageIndexForAyah(pages, activeEntry.surah, activeEntry.number) : 0;
  const activePage = pages[activePageIndex] || null;
  const journey = useMemo(() => normalizeQuranJourney(state.quranJourney), [state.quranJourney]);
  const fontSize = Number.isFinite(state.fontSize) ? Math.max(20, Math.min(44, state.fontSize)) : 28;
  const background = BACKGROUNDS[state.background] || BACKGROUNDS.white;
  const pageSurahNames = activePage?.surahNumbers.map((number) => dataset.surahs[number - 1].nameAr) || [];
  const pageSurahLabel = pageSurahNames.join("، ");
  const pageJuzLabel = activePage?.juzNumbers.map((number) => `الجزء ${toArabicIndicNumber(number)}`).join("، ") || "";
  const activeSurah = activeEntry?.surah || 1;
  const activeSurahRecord = dataset?.surahs[activeSurah - 1];
  const recitationActive = player.track?.kind === "recitation" && player.track.surahNumber === activeSurah;
  const recitationBusy = recitationActive && ["loading", "buffering"].includes(player.status);
  useEffect(() => {
    if (!pages.length || ready) return;
    const selectedId = requestedId || state.entryId || ayahId(1, 1);
    const savedPageIndex = quranMushafPageIndexForEntryId(pages, selectedId);
    const match = savedPageIndex >= 0
      ? pages[savedPageIndex].ayahs.find((ayah) => ayahId(ayah.surah, ayah.number) === selectedId) || pages[savedPageIndex].ayahs[0]
      : pages[0].ayahs[0];
    const nextId = ayahId(match.surah, match.number);
    if (match !== pages[Math.max(0, savedPageIndex)].ayahs[0]) restoreAnchor.current = nextId;
    activeIdRef.current = nextId;
    setActiveId(nextId);
    setReady(true);
    if (state.entryId !== nextId) void updateState({ entryId: nextId });
  }, [pages, ready, requestedId, state.entryId, updateState]);

  useEffect(() => {
    if (!ready || !restoreAnchor.current) return;
    const node = document.getElementById(restoreAnchor.current);
    restoreAnchor.current = null;
    node?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [ready]);

  useEffect(() => {
    if (activeEntry?.surah) saveRecentSurah(activeEntry.surah);
  }, [activeEntry?.surah]);

  const selectAyah = useCallback((surah, number, { direction = "", resetScroll = false } = {}) => {
    const nextId = ayahId(surah, number);
    activeIdRef.current = nextId;
    setActiveId(nextId);
    setTransition(direction);
    if (resetScroll && scrollRef.current) scrollRef.current.scrollTop = 0;
    void updateState({ entryId: nextId });
    window.clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = window.setTimeout(() => setTransition(""), 220);
  }, [updateState]);

  const goToPage = useCallback((nextIndex) => {
    if (!Number.isInteger(nextIndex) || nextIndex < 0 || nextIndex >= pages.length || nextIndex === activePageIndex) return;
    const target = pages[nextIndex].ayahs[0];
    selectAyah(target.surah, target.number, { direction: nextIndex > activePageIndex ? "next" : "previous", resetScroll: true });
  }, [activePageIndex, pages, selectAyah]);

  const onReaderScroll = useCallback(() => {
    if (scrollFrameRef.current) return;
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = 0;
      const area = scrollRef.current;
      if (!area) return;
      const areaTop = area.getBoundingClientRect().top + 12;
      const candidates = Array.from(area.querySelectorAll("[data-quran-ayah]"));
      const closest = candidates.reduce((best, node) => {
        const rect = node.getBoundingClientRect();
        const distance = Math.max(rect.top - areaTop, areaTop - rect.bottom, 0);
        const id = node.getAttribute("data-quran-ayah");
        const activeTie = distance === best?.distance && id === activeIdRef.current && best.id !== activeIdRef.current;
        const visibleTie = distance === best?.distance && (rect.top >= areaTop) && best.rect.top < areaTop;
        return !best || distance < best.distance || activeTie || visibleTie ? { node, distance, rect, id } : best;
      }, null);
      const nextId = closest?.node.getAttribute("data-quran-ayah");
      if (nextId && nextId !== activeIdRef.current) {
        activeIdRef.current = nextId;
        setActiveId(nextId);
        void updateState({ entryId: nextId });
      }
    });
  }, [updateState]);

  useEffect(() => () => {
    if (scrollFrameRef.current) window.cancelAnimationFrame(scrollFrameRef.current);
    window.clearTimeout(transitionTimerRef.current);
  }, []);

  function changeFontSize(delta) {
    void updateState({ fontSize: Math.max(20, Math.min(44, fontSize + delta)) });
  }

  const closeDrawer = useCallback((viaHistory = false) => {
    if (!drawerOpen) return;
    setDrawerOpen(false);
    if (!viaHistory && drawerHistoryRef.current) {
      drawerHistoryRef.current = false;
      window.history.back();
    }
  }, [drawerOpen]);

  function openDrawer() {
    activeIdRef.current = currentEntryId;
    window.history.pushState({ ...(window.history.state || {}), quranReaderDrawer: true }, "");
    drawerHistoryRef.current = true;
    setDrawerOpen(true);
  }

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    const onPopState = () => {
      drawerHistoryRef.current = false;
      setDrawerOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeDrawer();
      if (event.key === "Tab") {
        const drawer = document.getElementById("quran-reader-drawer");
        const focusable = drawer?.querySelectorAll('button:not([disabled]), select:not([disabled]), input:not([disabled]), a[href]');
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("keydown", onKeyDown);
      settingsButtonRef.current?.focus();
    };
  }, [closeDrawer, drawerOpen]);

  useEffect(() => {
    if (surahMetadata.length) player.setSurahMetadata(surahMetadata);
  }, [player.setSurahMetadata, surahMetadata]);

  function onTouchStart(event) {
    if (drawerOpen) { touchStartRef.current = null; return; }
    if (event.touches.length === 1) touchStartRef.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }

  function onTouchEnd(event) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (drawerOpen || !start || event.changedTouches.length !== 1) return;
    const deltaX = event.changedTouches[0].clientX - start.x;
    const deltaY = event.changedTouches[0].clientY - start.y;
    goToPage(quranMushafAdjacentPageIndex(activePageIndex, quranMushafRtlSwipeStep(deltaX, deltaY), pages.length));
  }

  if ((status.loading && !dataset) || (dataset && !ready)) return <main className="quran-mushaf-reader flex min-h-0 flex-1 items-center justify-center px-5 text-sm text-[var(--mobile-text-secondary)]" role="status">{kn ? "ಕುರ್‌ಆನ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ…" : "Loading Quran…"}</main>;
  if (!dataset || !activePage || !activeEntry) return <main className="quran-mushaf-reader flex min-h-0 flex-1 flex-col p-4 text-[var(--mobile-text)]"><button type="button" onClick={() => router.push("/app/quran")} className="min-h-11 self-start text-sm font-semibold">{kn ? "ಕುರ್‌ಆನ್ ಪಟ್ಟಿಗೆ ಹಿಂತಿರುಗಿ" : "Back to Quran"}</button><p role="alert" className="mt-4 text-sm text-[var(--mobile-error)]">{status.error || (kn ? "ಕುರ್‌ಆನ್ ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ." : "The Quran could not be loaded.")}</p></main>;


  const currentEntryId = activeEntry.contentId;
  const pageNumber = activePage.number;
  const pageLabel = kn ? `ಪುಟ ${pageNumber} / 604` : `Page ${pageNumber} of 604`;
  const pageDirection = transition === "next" ? "is-next" : transition === "previous" ? "is-previous" : "";
  const visibleAyahs = activePage.ayahs;
  const latestCompletedCycle = !journey.activeGoal && journey.completionHistory.find((item) => item.id === journey.recentCompletionId);
  const pageRead = journey.activeGoal
    ? Boolean(journey.completedPages[String(pageNumber)])
    : Boolean(latestCompletedCycle?.completedPages?.[String(pageNumber)]);

  async function confirmPageRead() {
    if (pageRead) {
      await updateState({ quranJourney: correctQuranPageCompletion(journey, pageNumber, latestCompletedCycle?.id) });
      return;
    }
    const result = markQuranPageCompleted(journey, pageNumber);
    if (!result.changed) return;
    await updateState({ quranJourney: result.journey });
    if (result.completed) { router.push("/app/quran"); return; }
    const nextPage = continueGoalPage(result.journey, pageNumber);
    const nextIndex = pages.findIndex((item) => item.number === nextPage);
    if (nextIndex >= 0) goToPage(nextIndex);
  }

  return <main data-paper={state.background} className={`quran-mushaf-reader flex min-h-0 flex-1 flex-col text-[var(--mobile-text)] ${background}`}>
    <header className="quran-mushaf-header shrink-0 border-b border-current/10 px-2 pt-[calc(var(--mobile-safe-top)+3px)]">
      <div className="relative flex min-h-11 items-center justify-between gap-1.5">
        <button type="button" onClick={() => router.push("/app/quran")} aria-label={kn ? "ಕುರ್‌ಆನ್ ಪಟ್ಟಿಗೆ ಹಿಂತಿರುಗಿ" : "Back to Quran list"} className="grid size-9 shrink-0 place-items-center rounded-lg text-[var(--mobile-quran-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><ArrowLeft size={19} /></button>
        <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 text-sm font-semibold tabular-nums" aria-hidden="true">{pageNumber}</span>
        <span role="status" className="sr-only">{pageLabel}</span>
        <button ref={settingsButtonRef} type="button" onClick={openDrawer} aria-label={kn ? "ಓದುವ ಆಯ್ಕೆಗಳು ತೆರೆಯಿರಿ" : "Open reading options"} aria-haspopup="dialog" aria-expanded={drawerOpen} aria-controls="quran-reader-drawer" className="grid size-10 shrink-0 place-items-center rounded-lg text-[var(--mobile-quran-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Settings2 size={19} /></button>
      </div>
    </header>

    <div ref={scrollRef} onScroll={onReaderScroll} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      className={`quran-mushaf-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain ${pageDirection}`}
      dir="rtl" lang="ar" aria-label={kn ? "ಕುರ್‌ಆನ್ ಓದುವ ಪುಟ" : "Quran reading page"}>
      <MushafBorder medallion={<PageMedallion page={pageNumber} />}>
        <QuranPageHeader surahLabel={pageSurahLabel} juzLabel={pageJuzLabel} />
        <div className="quran-mushaf-arabic quran-mushaf-page-text" style={{ fontSize, lineHeight: 1.95 }}>
        {visibleAyahs.map((ayah, index) => {
          const { heading, opening, body, lastWord } = versePresentation(ayah);
          const juzStart = index > 0 && dataset.juz.find((item) => item.surah === ayah.surah && item.ayah === ayah.number);
          const id = ayahId(ayah.surah, ayah.number);
          return <Fragment key={id}>
            {heading && <SurahFrame name={heading} />}
            {opening && <BismillahOrnament>{opening}</BismillahOrnament>}
            {juzStart && <span className="quran-juz-break">الجزء {toArabicIndicNumber(juzStart.number)}</span>}
            <span id={id} data-quran-ayah={id} tabIndex={0} role="button"
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  selectAyah(ayah.surah, ayah.number);
                }
              }} aria-label={`${surahMetadata[ayah.surah - 1].canonicalName}, ${kn ? "ಆಯತ್" : "Ayah"} ${ayah.number}`} aria-current={currentEntryId === id ? "location" : undefined}
              onClick={() => selectAyah(ayah.surah, ayah.number)} className="quran-inline-ayah align-baseline focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
              {body}<span className="quran-verse-ending">{lastWord}<AyahRosette number={ayah.number} /></span>
            </span>{" "}
          </Fragment>;
        })}
        </div>
        {(journey.activeGoal || pageRead) && <div className="mt-4 flex justify-center border-t border-current/10 pt-3">
          <button type="button" onClick={() => void confirmPageRead()} aria-pressed={pageRead} className={`min-h-11 max-w-full rounded-xl border px-4 text-center text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] ${pageRead ? "border-[var(--mobile-quran-accent)] bg-[var(--mobile-selected)] text-[var(--mobile-quran-accent)]" : "border-[var(--mobile-quran-accent)] bg-[var(--mobile-interactive)] text-[var(--mobile-on-brand)]"}`}>
            {pageRead
              ? translatedGoalCopy(kn, "Page completed · Correct", "ಪುಟ ಪೂರ್ಣಗೊಂಡಿದೆ · ಸರಿಪಡಿಸಿ")
              : translatedGoalCopy(kn, "Mark as read & continue", "ಓದಿದೆ ಎಂದು ಗುರುತಿಸಿ ಮತ್ತು ಮುಂದುವರಿಸಿ")}
          </button>
        </div>}
      </MushafBorder>
    </div>

    <footer className="quran-mushaf-footer shrink-0 border-t border-current/10 px-2 pt-1.5 pb-[calc(var(--mobile-safe-bottom)+5px)]">
      <div className="flex items-center justify-between gap-1.5">
        <button type="button" disabled={pageNumber <= 1} onClick={() => goToPage(activePageIndex - 1)} aria-label={kn ? "ಹಿಂದಿನ ಕುರ್‌ಆನ್ ಪುಟ" : "Previous Quran page"} className="grid min-h-10 min-w-10 place-items-center rounded-lg text-[var(--mobile-quran-accent)] disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><ArrowLeft size={19} /></button>
        <BookmarkButton type="quran" id={currentEntryId} mobileAppearance />
        <button type="button" disabled={pageNumber >= 604} onClick={() => goToPage(activePageIndex + 1)} aria-label={kn ? "ಮುಂದಿನ ಕುರ್‌ಆನ್ ಪುಟ" : "Next Quran page"} className="grid min-h-10 min-w-10 place-items-center rounded-lg text-[var(--mobile-quran-accent)] disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><ArrowRight size={19} /></button>
      </div>
      <details className="quran-source-details mt-0.5 text-center text-[10px] leading-4 text-[var(--mobile-text-muted)]" open={attributionOpen} onToggle={(event) => setAttributionOpen(event.currentTarget.open)}>
        <summary className="inline-flex min-h-7 cursor-pointer list-none items-center gap-1 font-medium focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><ArrowUpRight size={12} />{kn ? "ಮೂಲ ಮತ್ತು ಪಠ್ಯ ಮಾಹಿತಿ" : "Source and text information"}</summary>
        <p className="mx-auto max-w-xl px-2">Tanzil Quran Text (Uthmani, Version 1.1), Copyright © 2007–2026 Tanzil Project. CC BY 3.0. Verbatim text is preserved. Medina Mushaf page metadata: Tanzil Quran Metadata v1.0, Copyright © 2008–2009 Tanzil.info, CC BY 3.0. <a href="https://tanzil.net/" target="_blank" rel="noreferrer" className="font-semibold text-[var(--mobile-quran-accent)] underline">tanzil.net</a></p>
      </details>
    </footer>

    {drawerOpen && <div className="quran-reader-drawer-layer fixed inset-0 z-[140]">
      <div className="absolute inset-0 bg-black/45" aria-hidden="true" onClick={() => closeDrawer()} />
      <aside id="quran-reader-drawer" role="dialog" aria-modal="true" aria-labelledby="quran-reader-drawer-title" className="quran-reader-drawer-panel absolute inset-y-0 left-0 flex w-[80vw] max-w-[400px] flex-col border-r border-[var(--mobile-border)] bg-[var(--mobile-page)] text-[var(--mobile-text)] shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--mobile-divider)] px-4 pb-3 pt-[calc(var(--mobile-safe-top)+0.65rem)]">
          <h2 id="quran-reader-drawer-title" className="text-base font-semibold">{kn ? "ಓದುವ ಆಯ್ಕೆಗಳು" : "Reading options"}</h2>
          <button ref={closeButtonRef} type="button" onClick={() => closeDrawer()} aria-label={kn ? "ಮುಚ್ಚಿ" : "Close reading options"} className="grid size-11 place-items-center rounded-full text-[var(--mobile-text-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><X size={20} /></button>
        </header>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(var(--mobile-safe-bottom)+1rem)]">
          <section aria-labelledby="quran-drawer-navigation">
            <h3 id="quran-drawer-navigation" className="mb-2 text-sm font-semibold text-[var(--mobile-quran-accent)]">{kn ? "ನ್ಯಾವಿಗೇಶನ್" : "Navigation"}</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs text-[var(--mobile-text-secondary)]">{kn ? "ಸೂರಾ" : "Surah"}<select value={activeSurah} onChange={(event) => { const item = dataset.surahs[Number(event.target.value) - 1]; selectAyah(item.number, 1, { resetScroll: true }); closeDrawer(); }} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-sm text-[var(--mobile-text)]">{surahMetadata.map((item) => <option key={item.number} value={item.number}>{item.number}. {item.canonicalName}</option>)}</select></label>
              <label className="block text-xs text-[var(--mobile-text-secondary)]">{kn ? "ಆಯತ್" : "Ayah"}<select value={activeEntry.number} onChange={(event) => { selectAyah(activeSurah, Number(event.target.value), { resetScroll: true }); closeDrawer(); }} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-sm text-[var(--mobile-text)]">{activeSurahRecord.ayahs.map((ayah) => <option key={ayah.number} value={ayah.number}>{ayah.number}</option>)}</select></label>
              <label className="block text-xs text-[var(--mobile-text-secondary)]">{kn ? "ಜುಝ್" : "Juz"}<select value={activePage.juzNumbers[0] || 1} onChange={(event) => { const item = dataset.juz[Number(event.target.value) - 1]; const pageIndex = quranMushafPageIndexForAyah(pages, item.surah, item.ayah); goToPage(pageIndex); closeDrawer(); }} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-sm text-[var(--mobile-text)]">{dataset.juz.map((item) => <option key={item.number} value={item.number}>{item.number}</option>)}</select></label>
              <label className="block text-xs text-[var(--mobile-text-secondary)]">{kn ? "ಪುಟ" : "Page"}<select value={pageNumber} onChange={(event) => { goToPage(Number(event.target.value) - 1); closeDrawer(); }} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-sm text-[var(--mobile-text)]">{pages.map((page) => <option key={page.number} value={page.number}>{page.number}</option>)}</select></label>
            </div>
          </section>

          <section aria-labelledby="quran-drawer-appearance">
            <h3 id="quran-drawer-appearance" className="mb-2 text-sm font-semibold text-[var(--mobile-quran-accent)]">{kn ? "ಓದುವ ರೂಪ" : "Reading appearance"}</h3>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-2">
              <span className="text-sm">{kn ? "ಅರಬಿ ಪಠ್ಯದ ಗಾತ್ರ" : "Arabic text size"}</span>
              <div className="flex items-center gap-1"><button type="button" onClick={() => changeFontSize(-2)} aria-label={kn ? "ಪಠ್ಯ ಗಾತ್ರ ಕಡಿಮೆ ಮಾಡಿ" : "Decrease text size"} className="grid size-10 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Minus size={16} /></button><span aria-live="polite" className="min-w-7 text-center text-xs tabular-nums">{fontSize}</span><button type="button" onClick={() => changeFontSize(2)} aria-label={kn ? "ಪಠ್ಯ ಗಾತ್ರ ಹೆಚ್ಚಿಸಿ" : "Increase text size"} className="grid size-10 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Plus size={16} /></button></div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label={kn ? "ಓದುವ ಥೀಮ್" : "Reading theme"}>{[["white", kn ? "ಬೆಳಕು" : "Light"], ["sepia", kn ? "ಸೆಪಿಯಾ" : "Sepia"], ["dark", kn ? "ಕತ್ತಲೆ" : "Dark"]].map(([value, label]) => <button key={value} type="button" aria-pressed={(state.background || "white") === value} onClick={() => void updateState({ background: value })} className="min-h-10 rounded-lg border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-xs aria-pressed:border-[var(--mobile-quran-accent)] aria-pressed:ring-1 aria-pressed:ring-[var(--mobile-quran-accent)]">{label}</button>)}</div>
          </section>

          <section aria-labelledby="quran-drawer-recitation">
            <h3 id="quran-drawer-recitation" className="mb-2 text-sm font-semibold text-[var(--mobile-quran-accent)]">{kn ? "ಪಠಣ" : "Recitation"}</h3>
            <div className="flex items-center gap-3 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-3">
              <div className="min-w-0 flex-1"><p className="text-sm font-semibold">Mishary Alafasy</p><p className="truncate text-xs text-[var(--mobile-text-secondary)]">{surahMetadata[activeSurah - 1].canonicalName}</p></div>
              <button type="button" onClick={() => { if (recitationActive) void player.toggle(); else void player.playRecitation(activeSurah, { metadata: surahMetadata[activeSurah - 1], expand: false }); }} disabled={recitationBusy} aria-label={recitationActive && player.status === "playing" ? (kn ? "ಪಠಣ ವಿರಾಮಗೊಳಿಸಿ" : "Pause recitation") : (kn ? "ಪಠಣ ಪ್ಲೇ ಮಾಡಿ" : "Play recitation")} className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--mobile-selected)] text-[var(--mobile-quran-accent)] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{recitationActive && player.status === "playing" ? <Pause size={18} /> : <Play size={18} />}</button>
            </div>
          </section>

          <section aria-labelledby="quran-drawer-saved">
            <h3 id="quran-drawer-saved" className="mb-2 text-sm font-semibold text-[var(--mobile-quran-accent)]">{kn ? "ಉಳಿಸಿದವು" : "Saved"}</h3>
            <p className="mb-3 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 py-3 text-sm">{kn ? `ಕೊನೆಯ ಓದುವ ಸ್ಥಾನ: ${surahMetadata[activeSurah - 1].canonicalName}, ಆಯತ್ ${activeEntry.number}` : `Last reading position: ${surahMetadata[activeSurah - 1].canonicalName}, Ayah ${activeEntry.number}`}</p>
            <button type="button" onClick={() => { closeDrawer(true); router.push("/app/quran?section=saved"); }} className="flex min-h-12 w-full items-center rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-left text-sm font-semibold text-[var(--mobile-quran-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{kn ? "ಬುಕ್‌ಮಾರ್ಕ್ ಮಾಡಿದ ಆಯತ್‌ಗಳನ್ನು ತೆರೆಯಿರಿ" : "Open bookmarked Ayahs"}</button>
          </section>
        </div>
      </aside>
    </div>}
  </main>;
}
