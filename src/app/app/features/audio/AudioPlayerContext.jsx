"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, LoaderCircle, Pause, Play, Radio, Repeat, Repeat1, Square, Volume2, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileBottomSheet } from "../../components/MobilePrimitives";
import BookmarkButton from "../account/BookmarkButton";
import SurahArtwork from "../quran/SurahArtwork";
import { canonicalSurahName } from "../../../../lib/quranSurahMetadata.js";
import { getSurahArtworkFamily } from "../../../../lib/quranArtwork.js";
import { LISTENING_PROGRESS_KEY, completedProgressMatches, readDeferredListeningProgress, QURAN_RECITATION_QUEUE, queueNeighbor } from "../../../../lib/audioPlaybackState.js";
import { saveRecentSurah } from "../../../../lib/quranRecent.js";
import { quranSurahBookmarkId } from "../../../../lib/contentIdentifiers.js";
import { quranReaderHref } from "../../../../lib/quranReaderNavigation.js";
import { createInitialAudioSessionState, reduceAudioSessionState } from "../../../../lib/audioSessionState.js";

const AudioContext = createContext(null);
const reciterName = "Mishary Alafasy";
const labels = {
  en: {
    play: "Play", pause: "Pause", stop: "Stop", close: "Dismiss player", loading: "Loading audio…", error: "Audio connection failed. Tap to retry.",
    radio: "Quran Radio", nowPlaying: "Now Playing", playing: "Playing", paused: "Paused", repeatOff: "Repeat off", repeatSurah: "Repeat Surah", repeatQueue: "Repeat Queue",
    previous: "Previous Surah", next: "Next Surah", queue: "Up Next", current: "Currently playing", read: "Read Surah", durationUnavailable: "Duration unavailable",
  },
  kn: {
    play: "ಪ್ಲೇ", pause: "ವಿರಾಮ", stop: "ನಿಲ್ಲಿಸಿ", close: "ಪ್ಲೇಯರ್ ಮುಚ್ಚಿ", loading: "ಆಡಿಯೋ ಲೋಡ್ ಆಗುತ್ತಿದೆ…", error: "ಆಡಿಯೋ ಸಂಪರ್ಕ ವಿಫಲವಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲು ಒತ್ತಿರಿ.",
    radio: "ಕುರ್‌ಆನ್ ರೇಡಿಯೋ", nowPlaying: "ಈಗ ಪ್ಲೇ ಆಗುತ್ತಿದೆ", playing: "ಪ್ಲೇ ಆಗುತ್ತಿದೆ", paused: "ವಿರಾಮಗೊಂಡಿದೆ", repeatOff: "ರಿಪೀಟ್ ಆಫ್", repeatSurah: "ಸೂರಾ ರಿಪೀಟ್", repeatQueue: "ಕ್ಯೂ ರಿಪೀಟ್",
    previous: "ಹಿಂದಿನ ಸೂರಾ", next: "ಮುಂದಿನ ಸೂರಾ", queue: "ಮುಂದಿನವು", current: "ಈಗ ಪ್ಲೇ ಆಗುತ್ತಿದೆ", read: "ಸೂರಾ ಓದಿ", durationUnavailable: "ಅವಧಿ ಲಭ್ಯವಿಲ್ಲ",
  },
};

function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) return "00:00";
  const seconds = Math.floor(value);
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}

function readSavedProgress() {
  try { return readDeferredListeningProgress(window.localStorage.getItem(LISTENING_PROGRESS_KEY)); }
  catch { return null; }
}

function metadataFor(number, list) {
  return list[number - 1] || { number, canonicalName: canonicalSurahName(number) || "Surah " + number, arabicName: "" };
}

export function AudioProvider({ children }) {
  const audioRef = useRef(null);
  const trackRef = useRef(null);
  const statusRef = useRef("idle");
  const progressRef = useRef({ current: 0, duration: 0, canSeek: false });
  const requestIdRef = useRef(0);
  const pendingRef = useRef(null);
  const repeatRef = useRef("off");
  const expandedRef = useRef(false);
  const restorePositionRef = useRef(null);
  const deferredResumeRef = useRef(null);
  const surahMetadataRef = useRef([]);
  const endedActionRef = useRef(null);
  const [session, dispatchSession] = useReducer(reduceAudioSessionState, undefined, createInitialAudioSessionState);
  const { track, status, expanded, visible } = session;
  const [progress, setProgressState] = useState({ current: 0, duration: 0, canSeek: false });
  const [repeatMode, setRepeatModeState] = useState("off");
  const [surahMetadata, setSurahMetadataState] = useState([]);
  const { language } = useAppLanguage();

  const setTrack = useCallback((next) => { trackRef.current = next; dispatchSession({ type: "track", track: next }); }, []);
  const setStatus = useCallback((next) => { statusRef.current = next; dispatchSession({ type: "status", status: next }); }, []);
  const setProgress = useCallback((next) => { progressRef.current = next; setProgressState(next); }, []);
  const setExpanded = useCallback((next) => { expandedRef.current = next; dispatchSession({ type: "expanded", expanded: next }); }, []);
  const setVisible = useCallback((next) => dispatchSession(next
    ? { type: "play-request", expand: false }
    : { type: "visibility", visible: false }), []);
  const setRepeatMode = useCallback((next) => { repeatRef.current = next; setRepeatModeState(next); }, []);

  const persistListeningProgress = useCallback((nextTrack, nextProgress) => {
    if (nextTrack?.kind !== "recitation" || !Number.isInteger(nextTrack.surahNumber)) return;
    if (!Number.isFinite(nextProgress?.duration) || nextProgress.duration <= 0 || !Number.isFinite(nextProgress.current) || nextProgress.current < 0 || nextProgress.current >= nextProgress.duration || !nextTrack.url) return;
    const metadata = nextTrack.metadata ? {
      number: nextTrack.surahNumber,
      canonicalName: nextTrack.metadata.canonicalName,
      arabicName: nextTrack.metadata.arabicName,
      ayahCount: nextTrack.metadata.ayahCount,
      translatedMeaning: nextTrack.metadata.translatedMeaning,
      revelationClassification: nextTrack.metadata.revelationClassification,
    } : null;
    try {
      window.localStorage.setItem(LISTENING_PROGRESS_KEY, JSON.stringify({
        version: 1, surahNumber: nextTrack.surahNumber, position: nextProgress.current, duration: nextProgress.duration,
        url: nextTrack.url, artist: nextTrack.artist || reciterName, metadata,
      }));
      deferredResumeRef.current = readDeferredListeningProgress(window.localStorage.getItem(LISTENING_PROGRESS_KEY));
    } catch {}
  }, []);

  const setMediaSession = useCallback((nextTrack, nextStatus) => {
    if (typeof navigator === "undefined" || !navigator.mediaSession) return;
    navigator.mediaSession.metadata = nextTrack ? new MediaMetadata({ title: nextTrack.title, artist: nextTrack.artist || "Al Ansar Weekly", album: "Quran audio" }) : null;
    navigator.mediaSession.playbackState = nextStatus === "playing" ? "playing" : nextStatus === "paused" ? "paused" : "none";
  }, []);

  const setSurahMetadata = useCallback((items) => {
    const safe = Array.isArray(items) ? items : [];
    surahMetadataRef.current = safe;
    setSurahMetadataState(safe);
  }, []);

  const startTrack = useCallback(async (nextTrack, requestId, resumePosition = null) => {
    const audio = audioRef.current;
    if (!audio || requestId !== requestIdRef.current || !nextTrack?.url) return false;
    restorePositionRef.current = Number.isFinite(resumePosition) && resumePosition > 0 ? resumePosition : null;
    audio.pause();
    audio.src = nextTrack.url;
    try { audio.currentTime = 0; } catch {}
    setTrack(nextTrack);
    setProgress({ current: 0, duration: 0, canSeek: false });
    setStatus("loading");
    setMediaSession(nextTrack, "paused");
    try {
      await audio.play();
      return requestId === requestIdRef.current;
    } catch {
      if (requestId === requestIdRef.current) setStatus("error");
      return false;
    }
  }, [setMediaSession, setProgress, setStatus, setTrack]);

  const playRecitation = useCallback(async (surahNumber, options = {}) => {
    if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) return false;
    saveRecentSurah(surahNumber);
    const current = trackRef.current;
    const currentSame = current?.kind === "recitation" && current.surahNumber === surahNumber;
    if (!options.automatic) setVisible(true);
    if (options.expand !== false) setExpanded(true);
    if (pendingRef.current?.surahNumber === surahNumber) return false;
    if (currentSame && statusRef.current === "playing") return true;
    if (currentSame && ["paused", "stopped"].includes(statusRef.current) && current.url) {
      const audio = audioRef.current;
      if (audio) {
        try { setStatus("loading"); await audio.play(); return true; }
        catch { setStatus("error"); return false; }
      }
    }
    const requestId = ++requestIdRef.current;
    const metadata = options.metadata || metadataFor(surahNumber, surahMetadataRef.current);
    const nextTrack = { kind: "recitation", title: metadata.canonicalName, artist: reciterName, surahNumber, metadata, url: null };
    if (trackRef.current) persistListeningProgress(trackRef.current, progressRef.current);
    const saved = deferredResumeRef.current;
    const resumePosition = saved?.surahNumber === surahNumber ? saved.position : null;
    audioRef.current?.pause();
    setTrack(nextTrack);
    setProgress({ current: 0, duration: 0, canSeek: false });
    setStatus("loading");
    pendingRef.current = { requestId, surahNumber };
    try {
      const response = await fetch("/api/audio/recitation?surah=" + surahNumber);
      if (!response.ok) throw new Error("unavailable");
      const audio = await response.json();
      if (requestId !== requestIdRef.current) return false;
      return await startTrack({ ...nextTrack, url: audio.url }, requestId, resumePosition);
    } catch {
      if (requestId === requestIdRef.current) setStatus("error");
      return false;
    } finally {
      if (pendingRef.current?.requestId === requestId) pendingRef.current = null;
    }
  }, [persistListeningProgress, setExpanded, setProgress, setStatus, setTrack, setVisible, startTrack]);

  const playTrack = useCallback(async (nextTrack, options = {}) => {
    if (!nextTrack?.url) return false;
    const requestId = ++requestIdRef.current;
    setVisible(true);
    pendingRef.current = null;
    if (trackRef.current) persistListeningProgress(trackRef.current, progressRef.current);
    if (options.expand) setExpanded(true);
    return startTrack(nextTrack, requestId);
  }, [persistListeningProgress, setExpanded, setVisible, startTrack]);

  const toggle = useCallback(async () => {
    const audio = audioRef.current;
    const current = trackRef.current;
    if (!audio || !current) return;
    if (statusRef.current === "error" && current.kind === "recitation") {
      await playRecitation(current.surahNumber, { expand: false, metadata: current.metadata });
      return;
    }
    if (audio.paused) {
      setVisible(true);
      setStatus("loading");
      try { await audio.play(); } catch { setStatus("error"); }
    } else audio.pause();
  }, [playRecitation, setStatus, setVisible]);

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (audio && !audio.paused) audio.pause();
  }, []);

  const seek = useCallback((value) => {
    const audio = audioRef.current;
    const nextValue = Number(value);
    if (!audio || !progressRef.current.canSeek || !Number.isFinite(nextValue) || !audio.seekable?.length) return;
    try { audio.currentTime = Math.min(Math.max(0, nextValue), audio.duration); } catch {}
  }, []);

  const previous = useCallback(() => {
    const current = trackRef.current;
    if (current?.kind !== "recitation") return;
    if (progressRef.current.current > 3) { seek(0); return; }
    const number = queueNeighbor(current.surahNumber, -1, repeatRef.current);
    if (number) void playRecitation(number, { metadata: metadataFor(number, surahMetadataRef.current) });
    else seek(0);
  }, [playRecitation, seek]);

  const next = useCallback(() => {
    const current = trackRef.current;
    if (current?.kind !== "recitation") return;
    const number = queueNeighbor(current.surahNumber, 1, repeatRef.current);
    if (number) void playRecitation(number, { metadata: metadataFor(number, surahMetadataRef.current) });
  }, [playRecitation]);

  const repeatCurrent = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || trackRef.current?.kind !== "recitation") return;
    try { audio.currentTime = 0; } catch {}
    setProgress({ current: 0, duration: progressRef.current.duration, canSeek: progressRef.current.canSeek });
    setStatus("loading");
    void audio.play().catch(() => setStatus("error"));
  }, [setProgress, setStatus]);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    persistListeningProgress(trackRef.current, { ...progressRef.current, current: 0 });
    try { audio.currentTime = 0; } catch {}
    setProgress({ current: 0, duration: progressRef.current.duration, canSeek: progressRef.current.canSeek });
    setStatus("stopped");
    audio.pause();
  }, [persistListeningProgress, setProgress, setStatus]);

  const close = useCallback(() => {
    const audio = audioRef.current;
    if (trackRef.current) persistListeningProgress(trackRef.current, progressRef.current);
    requestIdRef.current += 1;
    pendingRef.current = null;
    audio?.pause();
    if (audio) audio.src = "";
    trackRef.current = null; statusRef.current = "idle"; expandedRef.current = false;
    dispatchSession({ type: "close" });
    setProgress({ current: 0, duration: 0, canSeek: false });
    setMediaSession(null, "stopped");
  }, [persistListeningProgress, setMediaSession, setProgress]);

  const handleEnded = useCallback(() => {
    const current = trackRef.current;
    if (!current) return;
    if (current.kind !== "recitation") { setStatus("ended"); return; }
    const saved = readSavedProgress();
    if (completedProgressMatches(saved, current)) {
      try { window.localStorage.removeItem(LISTENING_PROGRESS_KEY); } catch {}
      if (deferredResumeRef.current?.surahNumber === current.surahNumber && deferredResumeRef.current.url === current.url) deferredResumeRef.current = null;
    }
    if (repeatRef.current === "surah") { repeatCurrent(); return; }
    const number = queueNeighbor(current.surahNumber, 1, repeatRef.current);
    if (number) void playRecitation(number, { metadata: metadataFor(number, surahMetadataRef.current), expand: expandedRef.current, automatic: true });
    else {
      requestIdRef.current += 1;
      audioRef.current?.pause();
      if (audioRef.current) audioRef.current.src = "";
      trackRef.current = null; statusRef.current = "idle"; expandedRef.current = false;
      dispatchSession({ type: "complete" });
      setProgress({ current: 0, duration: 0, canSeek: false }); setMediaSession(null, "stopped");
    }
  }, [playRecitation, repeatCurrent, setExpanded, setMediaSession, setProgress, setStatus]);
  endedActionRef.current = handleEnded;

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audioRef.current = audio;
    const update = () => {
      if (!trackRef.current) return;
      const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      let canSeek = false;
      if (duration && audio.seekable?.length) {
        for (let index = 0; index < audio.seekable.length; index += 1) {
          try {
            if (audio.seekable.start(index) <= 0.5 && audio.seekable.end(index) >= duration - 1) {
              canSeek = true;
              break;
            }
          } catch {}
        }
      }
      const restorePosition = restorePositionRef.current;
      if (restorePosition !== null && canSeek) {
        restorePositionRef.current = null;
        if (restorePosition < duration) { try { audio.currentTime = restorePosition; } catch {} }
        deferredResumeRef.current = null;
      }
      const nextProgress = { current: audio.currentTime || 0, duration, canSeek };
      setProgress(nextProgress);
      if (statusRef.current === "playing") persistListeningProgress(trackRef.current, nextProgress);
    };
    const playing = () => { if (trackRef.current) setStatus("playing"); };
    const paused = () => {
      if (audio.ended || !trackRef.current) return;
      const wasConfirmedPlaying = statusRef.current === "playing";
      setStatus("paused");
      if (wasConfirmedPlaying) persistListeningProgress(trackRef.current, progressRef.current);
    };
    const waiting = () => { if (trackRef.current && !audio.paused) setStatus("buffering"); };
    const error = () => { if (trackRef.current) setStatus("error"); };
    const ended = () => endedActionRef.current?.();
    audio.addEventListener("timeupdate", update);
    audio.addEventListener("loadedmetadata", update);
    audio.addEventListener("durationchange", update);
    audio.addEventListener("playing", playing);
    audio.addEventListener("pause", paused);
    audio.addEventListener("waiting", waiting);
    audio.addEventListener("error", error);
    audio.addEventListener("ended", ended);

    deferredResumeRef.current = readSavedProgress();
    return () => {
      audio.pause(); audio.src = "";
      audio.removeEventListener("timeupdate", update);
      audio.removeEventListener("loadedmetadata", update);
      audio.removeEventListener("durationchange", update);
      audio.removeEventListener("playing", playing);
      audio.removeEventListener("pause", paused);
      audio.removeEventListener("waiting", waiting);
      audio.removeEventListener("error", error);
      audio.removeEventListener("ended", ended);
    };
  }, [persistListeningProgress, setProgress, setStatus, setTrack]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.mediaSession) return undefined;
    const handlers = {
      play: () => void toggle(), pause, stop, previoustrack: previous, nexttrack: next,
      seekbackward: (event) => seek(Math.max(0, (audioRef.current?.currentTime || 0) - (event.seekOffset || 10))),
      seekforward: (event) => seek(Math.min(audioRef.current?.duration || 0, (audioRef.current?.currentTime || 0) + (event.seekOffset || 10))),
      seekto: (event) => seek(event.seekTime),
    };
    Object.entries(handlers).forEach(([action, handler]) => { try { navigator.mediaSession.setActionHandler(action, handler); } catch {} });
    return () => Object.keys(handlers).forEach((action) => { try { navigator.mediaSession.setActionHandler(action, null); } catch {} });
  }, [next, pause, previous, seek, stop, toggle]);

  useEffect(() => { if (track) setMediaSession(track, status); }, [setMediaSession, status, track]);

  const value = useMemo(() => ({
    track, status, progress, repeatMode, expanded, visible, surahMetadata, queue: QURAN_RECITATION_QUEUE,
    playTrack, playRecitation, toggle, stop, close, seek, previous, next, setRepeatMode, setExpanded, setSurahMetadata,
  }), [close, expanded, next, playRecitation, playTrack, previous, progress, repeatMode, seek, setExpanded, setRepeatMode, setSurahMetadata, status, stop, surahMetadata, toggle, track, visible]);
  return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
}

export function AudioPlayerHost() {
  const player = useAudioPlayer();
  const { language } = useAppLanguage();
  return <AudioPlayerChrome player={player} language={language} />;
}

function AudioPlayerChrome({ player, language }) {
  const t = labels[language];
  const router = useRouter();
  const pathname = usePathname();
  const [queueOpen, setQueueOpen] = useState(false);
  const [readerFooterOffset, setReaderFooterOffset] = useState(0);
  const { track, status, progress } = player;
  const isRecitation = track?.kind === "recitation";
  const metadata = isRecitation ? (track.metadata || metadataFor(track.surahNumber, player.surahMetadata)) : null;
  const family = isRecitation ? getSurahArtworkFamily(track.surahNumber) : null;
  const currentIndex = isRecitation ? player.queue.indexOf(track.surahNumber) : -1;
  const upNext = currentIndex >= 0 ? [...player.queue.slice(currentIndex + 1), ...player.queue.slice(0, currentIndex)] : [];
  const percent = progress.canSeek && progress.duration ? Math.max(0, Math.min(100, progress.current / progress.duration * 100)) : 0;
  const playLabel = status === "playing" ? t.pause : t.play;
  const loading = status === "loading" || status === "buffering";

  useEffect(() => {
    if (pathname !== "/app/quran/read" || !player.visible || player.expanded) { setReaderFooterOffset(0); return undefined; }
    const footer = document.querySelector(".quran-mushaf-footer");
    if (!footer) { setReaderFooterOffset(0); return undefined; }
    const measure = () => setReaderFooterOffset(Math.ceil(footer.getBoundingClientRect().height) + 8);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(footer);
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [pathname, player.expanded, player.visible]);

  useEffect(() => {
    const onBack = () => {
      if (document.querySelector('[data-mobile-sheet="true"]')) return;
      if (player.expanded) player.setExpanded(false);
    };
    const onKey = (event) => { if (event.key === "Escape" && player.expanded && !document.querySelector('[data-mobile-sheet="true"]')) player.setExpanded(false); };
    window.addEventListener("alansar:mobile-sheet-back", onBack);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("alansar:mobile-sheet-back", onBack); window.removeEventListener("keydown", onKey); };
  }, [player.expanded, player.setExpanded]);

  if (!track || !player.visible) return null;
  const retryOrToggle = () => {
    if (status === "error" && isRecitation) void player.playRecitation(track.surahNumber, { expand: player.expanded, metadata });
    else void player.toggle();
  };
  const readerHref = isRecitation ? quranReaderHref(track.surahNumber, 1) : "/app/quran";
  const repeatLabel = player.repeatMode === "off" ? t.repeatOff : player.repeatMode === "surah" ? t.repeatSurah : t.repeatQueue;
  return <>
    {!player.expanded && <div data-mini-audio-player="true" className="fixed inset-x-2 bottom-[calc(var(--mobile-safe-bottom)+68px)] z-[60] mx-auto max-w-xl overflow-hidden rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)]" style={pathname === "/app/quran/read" ? { bottom: readerFooterOffset + "px" } : undefined}>
      <div className="flex min-w-0 items-center gap-2 p-2">
        <button type="button" onClick={() => player.setExpanded(true)} aria-label={language === "kn" ? "ವಿಸ್ತೃತ ಪ್ಲೇಯರ್ ತೆರೆಯಿರಿ" : "Open player: " + track.title} className="flex min-w-0 flex-1 items-center gap-2 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
          {isRecitation ? <SurahArtwork metadata={metadata} /> : <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[var(--mobile-selected)] text-[var(--mobile-audio-accent)]"><Radio size={22} /></span>}
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{track.title}</span><span className="block truncate text-xs text-[var(--mobile-text-muted)]">{track.artist || t.radio}</span></span>
        </button>
        <button type="button" onClick={retryOrToggle} aria-label={playLabel} aria-busy={loading} className="grid size-11 shrink-0 place-items-center rounded-full text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{loading ? <LoaderCircle size={19} className="animate-spin" /> : status === "playing" ? <Pause size={19} /> : <Play size={19} />}</button>
        <button type="button" onClick={player.close} aria-label={t.close} className="grid size-10 shrink-0 place-items-center rounded-full text-[var(--mobile-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><X size={17} /></button>
      </div>
      {status === "error" && <p role="alert" className="px-3 pb-1 text-xs text-[var(--mobile-error)]">{t.error}</p>}
      {progress.canSeek && <div aria-hidden="true" className="h-1 bg-[var(--mobile-surface-secondary)]"><div className="h-full bg-[var(--mobile-audio-accent)]" style={{ width: percent + "%" }} /></div>}
    </div>}

    {player.expanded && <div data-expanded-audio-player="true" className="fixed inset-0 z-[120] overflow-y-auto bg-[var(--mobile-page)] text-[var(--mobile-text)]" style={{ backgroundImage: family ? "radial-gradient(ellipse at 50% 0%, " + family.end + "35 0%, transparent 48%)" : undefined }}>
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col px-4 pb-[calc(var(--mobile-safe-bottom)+1rem)] pt-[calc(var(--mobile-safe-top)+0.5rem)]">
        <header className="flex min-h-11 items-center gap-2">
          <button type="button" onClick={() => player.setExpanded(false)} aria-label={language === "kn" ? "ಪ್ಲೇಯರ್ ಕುಗ್ಗಿಸಿ" : "Collapse player"} className="grid size-11 shrink-0 place-items-center rounded-full text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><ArrowDown size={21} /></button>
          <h1 className="min-w-0 flex-1 text-center text-sm font-semibold">{t.nowPlaying}</h1>
          {isRecitation && <button type="button" onClick={() => setQueueOpen(true)} aria-label={t.queue} className="grid size-11 shrink-0 place-items-center rounded-full text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Volume2 size={19} /></button>}
          <button type="button" onClick={player.close} aria-label={t.close} className="grid size-11 shrink-0 place-items-center rounded-full text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><X size={19} /></button>
        </header>

        <section className="flex flex-1 flex-col items-center justify-center py-3" aria-label={isRecitation ? metadata.canonicalName : t.radio}>
          {isRecitation ? <SurahArtwork metadata={metadata} size="player" className="shadow-[var(--mobile-shadow-card)]" /> : <div className="grid aspect-square w-[min(78vw,320px)] place-items-center rounded-[1.75rem] bg-[var(--mobile-surface-secondary)] text-[var(--mobile-audio-accent)]"><Radio size={64} /></div>}
          <div className="mt-4 flex w-full items-center gap-2">
            <div className="min-w-0 flex-1"><h2 className="break-words text-xl font-bold leading-7">{isRecitation ? metadata.canonicalName : track.title}</h2><p className="mt-1 text-sm text-[var(--mobile-text-secondary)]">{track.artist || t.radio}</p><p role="status" className="mt-1 text-xs text-[var(--mobile-text-muted)]">{loading ? (status === "buffering" ? t.buffering : t.loading) : status === "playing" ? t.playing : status === "error" ? t.error : t.paused}</p></div>
            {isRecitation && <BookmarkButton type="quran" id={quranSurahBookmarkId(track.surahNumber)} mobileAppearance />}
          </div>
        </section>

        <section aria-label={language === "kn" ? "ಪ್ಲೇಬ್ಯಾಕ್ ನಿಯಂತ್ರಣಗಳು" : "Playback controls"}>
          <input type="range" min="0" max={progress.duration || 1} step="0.1" value={Math.min(progress.current, progress.duration || 1)} disabled={!isRecitation || !progress.canSeek} onChange={(event) => player.seek(event.target.value)} aria-label={language === "kn" ? "ಪ್ಲೇಬ್ಯಾಕ್ ಸ್ಥಾನ" : "Playback position"} className="min-h-11 w-full accent-[var(--mobile-audio-accent)] disabled:opacity-45" />
          <div className="-mt-1 flex justify-between text-xs tabular-nums text-[var(--mobile-text-muted)]"><span>{formatTime(progress.current)}</span><span>{progress.duration ? formatTime(progress.duration) : "--:--"}</span></div>
          {!progress.duration && status === "playing" && <p className="mt-1 text-center text-[11px] text-[var(--mobile-text-muted)]">{t.durationUnavailable}</p>}
          {status === "error" && <p role="alert" className="mt-2 text-center text-sm text-[var(--mobile-error)]">{t.error}</p>}
          {loading && <p role="status" className="mt-2 text-center text-xs text-[var(--mobile-text-secondary)]">{status === "buffering" ? t.buffering : t.loading}</p>}

          <div className="mt-1 flex min-h-16 items-center justify-between">
            {isRecitation ? <button type="button" onClick={() => player.setRepeatMode(player.repeatMode === "off" ? "surah" : player.repeatMode === "surah" ? "queue" : "off")} aria-label={repeatLabel} aria-pressed={player.repeatMode !== "off"} className={`grid size-11 place-items-center rounded-full text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] ${player.repeatMode !== "off" ? "bg-[var(--mobile-selected)]" : ""}`}>{player.repeatMode === "surah" ? <Repeat1 size={20} /> : <Repeat size={20} />}</button> : <span className="size-11" />}
            <button type="button" disabled={!isRecitation} onClick={player.previous} aria-label={t.previous} className="grid size-11 place-items-center rounded-full text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] disabled:opacity-40"><ArrowLeft size={21} /></button>
            <button type="button" onClick={retryOrToggle} aria-label={playLabel} aria-busy={loading} className="grid size-16 place-items-center rounded-full bg-[var(--mobile-audio-accent)] text-[var(--mobile-on-brand)] shadow-[var(--mobile-shadow-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">{loading ? <LoaderCircle size={25} className="animate-spin" /> : status === "playing" ? <Pause size={25} /> : <Play size={25} className="translate-x-0.5" />}</button>
            <button type="button" disabled={!isRecitation || (currentIndex === 113 && player.repeatMode !== "queue")} onClick={player.next} aria-label={t.next} className="grid size-11 place-items-center rounded-full text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] disabled:opacity-40"><ArrowRight size={21} /></button>
            {isRecitation ? <button type="button" onClick={() => setQueueOpen(true)} aria-label={t.queue} className="grid size-11 place-items-center rounded-full text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Volume2 size={20} /></button> : <button type="button" onClick={player.stop} aria-label={t.stop} className="grid size-11 place-items-center rounded-full text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><Square size={18} /></button>}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--mobile-divider)] pt-2">
            {isRecitation ? <button type="button" onClick={() => { player.setExpanded(false); router.push(readerHref); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><BookOpen size={17} />{t.read}</button> : <span />}
            {isRecitation && <button type="button" onClick={() => setQueueOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[var(--mobile-audio-accent)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{t.queue}<ArrowRight size={16} /></button>}
          </div>
        </section>
      </main>
    </div>}

    <MobileBottomSheet open={queueOpen && player.expanded && isRecitation} title={t.queue} onClose={() => setQueueOpen(false)}>
      {isRecitation && <>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--mobile-text-muted)]">{t.current}</p>
        <QueueSurahButton metadata={metadata} language={language} status={status} active onSelect={() => setQueueOpen(false)} />
        <h3 className="mb-2 mt-4 text-sm font-semibold">{language === "kn" ? "ಮುಂದಿನ ಸೂರಾಗಳು" : "Upcoming Surahs"}</h3>
        <ol className="divide-y divide-[var(--mobile-divider)]">
          {upNext.map((number) => <li key={number}><QueueSurahButton metadata={metadataFor(number, player.surahMetadata)} language={language} onSelect={() => { setQueueOpen(false); void player.playRecitation(number, { metadata: metadataFor(number, player.surahMetadata) }); }} /></li>)}
        </ol>
      </>}
    </MobileBottomSheet>
  </>;
}

function QueueSurahButton({ metadata, active = false, language = "en", status = "paused", onSelect }) {
  return <button type="button" disabled={active} onClick={onSelect} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-1 text-left focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] disabled:cursor-default">
    <SurahArtwork metadata={metadata} />
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-[var(--mobile-text)]">{metadata.canonicalName}</span><span className="text-xs text-[var(--mobile-text-muted)]">{active ? (status === "playing" ? (language === "kn" ? "ಪ್ಲೇ ಆಗುತ್ತಿದೆ" : "Playing") : status === "loading" || status === "buffering" ? (language === "kn" ? "ಲೋಡ್ ಆಗುತ್ತಿದೆ" : "Loading") : (language === "kn" ? "ವಿರಾಮಗೊಂಡಿದೆ" : "Paused")) : (language === "kn" ? "ಸೂರಾ " : "Surah ") + metadata.number}</span></span>
    {active ? <span className="text-xs font-semibold text-[var(--mobile-audio-accent)]">•</span> : <Play size={16} className="shrink-0 text-[var(--mobile-audio-accent)]" />}
  </button>;
}

export function useAudioPlayer() { const value = useContext(AudioContext); if (!value) throw new Error("useAudioPlayer must be used inside AudioProvider"); return value; }
