"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Square, Volume2, X } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";

const AudioContext = createContext(null);
const labels = {
  en: { play: "Play", pause: "Pause", stop: "Stop", close: "Close player", loading: "Loading audio…", error: "Audio connection failed", radio: "Quran Radio" },
  kn: { play: "ಪ್ಲೇ", pause: "ವಿರಾಮ", stop: "ನಿಲ್ಲಿಸಿ", close: "ಪ್ಲೇಯರ್ ಮುಚ್ಚಿ", loading: "ಆಡಿಯೋ ಲೋಡ್ ಆಗುತ್ತಿದೆ…", error: "ಆಡಿಯೋ ಸಂಪರ್ಕ ವಿಫಲವಾಗಿದೆ", radio: "ಕುರ್‌ಆನ್ ರೇಡಿಯೋ" },
};

export function AudioProvider({ children }) {
  const audioRef = useRef(null);
  const [track, setTrack] = useState(null);
  const [status, setStatus] = useState("idle");
  const [progress, setProgress] = useState({ current: 0, duration: 0 });
  const { language } = useAppLanguage();

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audioRef.current = audio;
    const update = () => setProgress({ current: audio.currentTime || 0, duration: Number.isFinite(audio.duration) ? audio.duration : 0 });
    const playing = () => setStatus("playing");
    const paused = () => setStatus(audio.ended ? "ended" : "paused");
    const waiting = () => setStatus("loading");
    const error = () => setStatus("error");
    audio.addEventListener("timeupdate", update); audio.addEventListener("loadedmetadata", update);
    audio.addEventListener("playing", playing); audio.addEventListener("pause", paused); audio.addEventListener("waiting", waiting); audio.addEventListener("error", error); audio.addEventListener("ended", paused);
    return () => { audio.pause(); audio.src = ""; audio.removeEventListener("timeupdate", update); audio.removeEventListener("loadedmetadata", update); audio.removeEventListener("playing", playing); audio.removeEventListener("pause", paused); audio.removeEventListener("waiting", waiting); audio.removeEventListener("error", error); audio.removeEventListener("ended", paused); };
  }, []);

  const setMediaSession = useCallback((nextTrack, nextStatus) => {
    if (typeof navigator === "undefined" || !navigator.mediaSession) return;
    navigator.mediaSession.metadata = nextTrack ? new MediaMetadata({ title: nextTrack.title, artist: nextTrack.artist || "Al Ansar Weekly", album: "Quran audio" }) : null;
    navigator.mediaSession.playbackState = nextStatus === "playing" ? "playing" : nextStatus === "paused" ? "paused" : "none";
  }, []);

  const playTrack = useCallback(async (nextTrack) => {
    const audio = audioRef.current;
    if (!audio || !nextTrack?.url) return;
    audio.pause();
    if (audio.src !== nextTrack.url) audio.src = nextTrack.url;
    setTrack(nextTrack); setStatus("loading");
    setMediaSession(nextTrack, "paused");
    try { await audio.play(); } catch (error) { setStatus(error?.name === "NotAllowedError" ? "paused" : "error"); }
  }, [setMediaSession]);
  const toggle = useCallback(async () => { const audio = audioRef.current; if (!audio || !track) return; if (audio.paused) { try { await audio.play(); } catch { setStatus("error"); } } else audio.pause(); }, [track]);
  const stop = useCallback(() => { const audio = audioRef.current; if (!audio) return; audio.pause(); audio.currentTime = 0; setStatus("stopped"); setMediaSession(track, "stopped"); }, [setMediaSession, track]);
  const close = useCallback(() => { const audio = audioRef.current; if (audio) { audio.pause(); audio.src = ""; } setTrack(null); setStatus("idle"); setProgress({ current: 0, duration: 0 }); setMediaSession(null, "stopped"); }, [setMediaSession]);
  const seek = useCallback((value) => { const audio = audioRef.current; if (audio && Number.isFinite(audio.duration)) audio.currentTime = Number(value); }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.mediaSession) return undefined;
    const handlers = { play: () => void toggle(), pause: () => void toggle(), stop, seekbackward: (event) => seek(Math.max(0, (audioRef.current?.currentTime || 0) - (event.seekOffset || 10))), seekforward: (event) => seek(Math.min(audioRef.current?.duration || 0, (audioRef.current?.currentTime || 0) + (event.seekOffset || 10))), seekto: (event) => seek(event.seekTime) };
    Object.entries(handlers).forEach(([action, handler]) => { try { navigator.mediaSession.setActionHandler(action, handler); } catch {} });
    return () => Object.keys(handlers).forEach((action) => { try { navigator.mediaSession.setActionHandler(action, null); } catch {} });
  }, [seek, stop, toggle]);

  useEffect(() => { if (track) setMediaSession(track, status); }, [setMediaSession, status, track]);
  const value = useMemo(() => ({ track, status, progress, playTrack, toggle, stop, close, seek }), [close, playTrack, progress, seek, status, stop, toggle, track]);
  const t = labels[language];
  return <AudioContext.Provider value={value}>{children}{track && <div className="fixed inset-x-2 bottom-[calc(env(safe-area-inset-bottom)+66px)] z-50 mx-auto max-w-xl rounded-2xl border border-[#B9CADD] bg-white p-3 text-[#142C54] shadow-[0_8px_30px_rgba(20,44,84,.25)]" role="region" aria-label={track.kind === "radio" ? t.radio : track.title}><div className="flex items-center gap-2"><Volume2 size={18} className="shrink-0 text-[#0C5598]" /><p className="min-w-0 flex-1 truncate text-sm font-semibold">{track.title}</p><button type="button" onClick={close} aria-label={t.close}><X size={17} /></button></div><div className="mt-2 flex items-center gap-2"><button type="button" className="grid size-10 place-items-center rounded-full bg-[#104B84] text-white" onClick={() => void toggle()} aria-label={status === "playing" ? t.pause : t.play}>{status === "playing" ? <Pause size={17} /> : <Play size={17} />}</button>{track.kind !== "radio" && <input aria-label="Playback progress" type="range" min="0" max={progress.duration || 1} step="0.1" value={Math.min(progress.current, progress.duration || 1)} onChange={(event) => seek(event.target.value)} className="min-w-0 flex-1 accent-[#104B84]" />}{status === "loading" && <span className="text-xs">{t.loading}</span>}{status === "error" && <span role="alert" className="text-xs text-red-700">{t.error}</span>}<button type="button" onClick={stop} aria-label={t.stop} className="grid size-10 place-items-center rounded-full border border-[#CAD9E6]"><Square size={15} /></button></div></div>}</AudioContext.Provider>;
}

export function useAudioPlayer() { const value = useContext(AudioContext); if (!value) throw new Error("useAudioPlayer must be used inside AudioProvider"); return value; }
