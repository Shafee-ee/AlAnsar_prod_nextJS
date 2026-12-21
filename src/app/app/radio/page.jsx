"use client";

import Link from "next/link";
import { ChevronLeft, LoaderCircle, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { useAppLanguage } from "../AppLanguageContext";
import { useAudioPlayer } from "../features/audio/AudioPlayerContext";

export default function RadioPage() {
  const { language } = useAppLanguage();
  const kn = language === "kn";
  const player = useAudioPlayer();
  const [radio, setRadio] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { fetch("/api/audio/radio", { cache: "no-store" }).then((response) => response.ok ? response.json() : Promise.reject(new Error("unavailable"))).then(setRadio).catch(() => setError(kn ? "ರೇಡಿಯೋ ಈಗ ಲಭ್ಯವಿಲ್ಲ." : "Radio is unavailable right now.")); }, [kn]);
  function start() { if (radio) void player.playTrack({ kind: "radio", title: radio.title, url: radio.url, artist: "MP3Quran.net" }); }
  return <main className="min-h-[calc(100dvh-190px)] bg-[linear-gradient(180deg,#0B477F_0%,#E8EFF5_42%,#F6F8FA_100%)] px-[14px] pb-8 text-[#27364A]"><header className="flex items-center gap-3 pb-4 pt-2 text-white"><Link href="/app/library" aria-label={kn ? "ಹಿಂದೆ" : "Back"} className="grid size-10 place-items-center rounded-full border border-white/35"><ChevronLeft size={19} /></Link><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#E8C77D]">{kn ? "ಆಡಿಯೋ" : "Audio"}</p><h1 className="font-serif text-[29px] font-semibold">{kn ? "ಇಸ್ಲಾಮಿಕ್ ರೇಡಿಯೋ" : "Islamic Radio"}</h1></div></header><section className="rounded-2xl border border-[#DCE4ED] bg-white p-5 shadow-sm"><p className="text-sm text-[#42566E]">{kn ? "MP3Quran.net ಮೂಲಕ ನೇರ ಕುರ್‌ಆನ್ ಪ್ರಸಾರ." : "Live Quran recitation provided through MP3Quran.net."}</p>{error ? <p role="alert" className="mt-4 text-sm text-red-700">{error}</p> : !radio ? <p className="mt-4 flex items-center gap-2 text-sm"><LoaderCircle size={17} className="animate-spin" />{kn ? "ರೇಡಿಯೋ ಲೋಡ್ ಆಗುತ್ತಿದೆ…" : "Loading radio…"}</p> : <button type="button" onClick={start} className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--mobile-interactive)] px-5 text-sm font-semibold text-[var(--mobile-on-brand)]"><Play size={17} />{player.track?.kind === "radio" && player.status === "playing" ? (kn ? "ಚಾಲನೆಯಲ್ಲಿದೆ" : "Playing") : (kn ? "ರೇಡಿಯೋ ಪ್ಲೇ ಮಾಡಿ" : "Play radio")}</button>}<p className="mt-5 text-xs text-[#42566E]">{kn ? "ಮೂಲ: MP3Quran.net" : "Source: MP3Quran.net"} · <a href="https://www.mp3quran.net/" target="_blank" rel="noreferrer" className="font-semibold text-[var(--mobile-brand)] underline">mp3quran.net</a></p></section></main>;
}
