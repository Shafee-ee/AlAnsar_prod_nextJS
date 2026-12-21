"use client";

import { useEffect, useReducer, useRef } from "react";
import { useAppLanguage } from "./AppLanguageContext";
import { useAppLocation } from "./features/location/LocationContext";
import { useAuth } from "@/components/AuthProvider";
import { canCompleteStartup, createStartupState, startupAction } from "./startupState";

const SEEN_KEY = "alansar-startup-seen-v1";
const verse = {
  arabic: "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا",
  translation: "For indeed, with hardship [will be] ease [i.e., relief].",
  reference: "Qur’an 94:5 · Saheeh International",
};
const copy = {
  en: { skip: "Skip", hold: "Hold to pause", release: "Release to continue", preparing: "Preparing your experience…" },
  kn: { skip: "ಬಿಟ್ಟುಬಿಡಿ", hold: "ವಿರಾಮಗೊಳಿಸಲು ಹಿಡಿದುಕೊಳ್ಳಿ", release: "ಮುಂದುವರಿಸಲು ಬಿಡಿ", preparing: "ನಿಮ್ಮ ಅನುಭವವನ್ನು ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ…" },
};

export default function StartupScreen() {
  const { language, ready: languageReady } = useAppLanguage();
  const { ready: locationReady } = useAppLocation();
  const { authReady } = useAuth();
  const [state, dispatch] = useReducer(startupAction, undefined, () => {
    if (typeof window === "undefined") return createStartupState();
    const seen = window.sessionStorage.getItem(SEEN_KEY) === "1";
    if (!seen) window.sessionStorage.setItem(SEEN_KEY, "1");
    return createStartupState({ seen });
  });
  const holdRef = useRef(false);
  const t = copy[language] || copy.en;

  useEffect(() => {
    if (canCompleteStartup(state, languageReady && locationReady && authReady)) dispatch("complete");
  }, [languageReady, locationReady, authReady, state]);

  if (state.status === "hidden") return null;
  const pause = () => { holdRef.current = true; dispatch("pause"); };
  const resume = () => { if (!holdRef.current) return; holdRef.current = false; dispatch("resume"); };
  return (
    <section className="fixed inset-0 z-[80] flex min-h-screen flex-col justify-between bg-[var(--mobile-header)] px-6 py-10 text-white" aria-label="Al Ansar Weekly startup">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center text-center">
        <div className="mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-[28px] border border-white/30 bg-white/10 text-3xl font-serif font-bold shadow-lg">A</div>
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Al Ansar Weekly</p>
        <blockquote className="mt-12 rounded-[28px] border border-white/20 bg-white/10 px-5 py-6 shadow-xl">
          <p className="font-serif text-2xl leading-[1.8]" dir="rtl">{verse.arabic}</p>
          <p className="mt-5 text-base leading-7 text-white/95">“{verse.translation}”</p>
          <cite className="mt-3 block text-xs not-italic text-white/65">{verse.reference}</cite>
        </blockquote>
        <p className="mt-7 text-sm text-white/70">{t.preparing}</p>
      </div>
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-4 text-sm">
        <button type="button" onClick={() => dispatch("skip")} className="rounded-full border border-white/40 px-5 py-3 font-semibold text-white">{t.skip}</button>
        <button type="button" onPointerDown={pause} onPointerUp={resume} onPointerCancel={resume} onPointerLeave={resume} className="rounded-full px-3 py-3 text-white/75" aria-label={state.paused ? t.release : t.hold}>{state.paused ? t.release : t.hold}</button>
      </div>
    </section>
  );
}
