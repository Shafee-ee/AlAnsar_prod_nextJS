"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ASR_SCHOOLS, PRAYER_METHODS } from "./prayerLogic";

const METHOD_KEY = "alansar-prayer-method";
const SCHOOL_KEY = "alansar-prayer-asr-school";
const DEFAULT_METHOD = "auto";
const DEFAULT_SCHOOL = "0";

const copy = {
  en: {
    title: "Prayer calculation settings", method: "Calculation method", school: "Madhab and Asr convention",
    manualSchool: "Asr and Isha convention", close: "Close",
    methods: { auto: "Closest authority", 0: "Jafari", 1: "Karachi", 2: "ISNA", 3: "MWL", 4: "Umm Al-Qura", 5: "Egyptian", 99: "Custom (AlAdhan)" },
    schools: { 0: "Standard (Shafi'i, Maliki, Hanbali)", 1: "Hanafi" },
  },
  kn: {
    title: "ನಮಾಝ್ ಲೆಕ್ಕಾಚಾರದ ಸೆಟ್ಟಿಂಗ್‌ಗಳು", method: "ಲೆಕ್ಕಾಚಾರದ ವಿಧಾನ", school: "ಮಧ್ಹಬ್ ಮತ್ತು ಅಸರ್ ಪದ್ಧತಿ",
    manualSchool: "ಅಸರ್ ಮತ್ತು ಇಶಾ ಪದ್ಧತಿ", close: "ಮುಚ್ಚಿ",
    methods: { auto: "ಸ್ಥಳೀಯ ಪ್ರಾಧಿಕಾರಕ್ಕೆ ಹೊಂದುವ ವಿಧಾನ", 0: "ಜಾಫರಿ", 1: "ಕರಾಚಿ", 2: "ISNA", 3: "MWL", 4: "ಉಮ್ಮುಲ್ ಕುರಾ", 5: "ಈಜಿಪ್ಟ್", 99: "ಕಸ್ಟಮ್ (ಅಲ್-ಅಧಾನ್)" },
    schools: { 0: "ಸಾಮಾನ್ಯ (ಶಾಫಿ, ಮಾಲಿಕಿ, ಹಂಬಲಿ)", 1: "ಹನಫಿ" },
  },
};

function readSetting(key, fallback) {
  try { return typeof window === "undefined" ? fallback : window.localStorage.getItem(key) || fallback; }
  catch { return fallback; }
}

export function usePrayerCalculationSettings() {
  const [method, setMethod] = useState(() => readSetting(METHOD_KEY, DEFAULT_METHOD));
  const [school, setSchool] = useState(() => readSetting(SCHOOL_KEY, DEFAULT_SCHOOL));
  useEffect(() => {
    const refresh = () => {
      setMethod(readSetting(METHOD_KEY, DEFAULT_METHOD));
      setSchool(readSetting(SCHOOL_KEY, DEFAULT_SCHOOL));
    };
    window.addEventListener("alansar:prayer-calculation-settings-changed", refresh);
    return () => window.removeEventListener("alansar:prayer-calculation-settings-changed", refresh);
  }, []);
  function updateMethod(value) {
    setMethod(value);
    try { window.localStorage.setItem(METHOD_KEY, value); } catch { /* Keep the current in-memory value. */ }
    window.dispatchEvent(new Event("alansar:prayer-calculation-settings-changed"));
  }
  function updateSchool(value) {
    setSchool(value);
    try { window.localStorage.setItem(SCHOOL_KEY, value); } catch { /* Keep the current in-memory value. */ }
    window.dispatchEvent(new Event("alansar:prayer-calculation-settings-changed"));
  }
  return { method, school, updateMethod, updateSchool };
}

export default function PrayerCalculationSettings({ language = "en", manual = false, onClose, method, school, onMethodChange, onSchoolChange }) {
  const t = copy[language] || copy.en;
  return <div className="fixed inset-0 z-[110] flex items-end justify-center bg-[#071B32]/55 p-3 sm:items-center" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="prayer-settings-title" className="max-h-[90dvh] w-full max-w-[430px] overflow-y-auto rounded-2xl border border-[#DCE4ED] bg-white p-5 shadow-2xl">
      <div className="flex items-center justify-between gap-3"><h2 id="prayer-settings-title" className="min-w-0 font-serif text-xl font-bold leading-7 text-[var(--mobile-brand)]">{t.title}</h2><button type="button" onClick={onClose} aria-label={t.close} className="grid size-10 shrink-0 place-items-center rounded-full text-[#36516C] active:bg-slate-100"><X size={19} aria-hidden="true"/></button></div>
      <label className="mt-5 block text-sm font-semibold leading-5 text-[#27364A]">{t.method}<select value={method} onChange={(event) => onMethodChange(event.target.value)} className="mt-2 block min-h-12 w-full rounded-xl border border-[#D3D9E1] bg-white px-3 py-2 text-sm leading-5 text-[#172E51]">{PRAYER_METHODS.map((item) => <option key={item.id} value={item.id}>{t.methods[item.id] || item.label}</option>)}</select></label>
      <label className="mt-4 block text-sm font-semibold leading-5 text-[#27364A]">{manual ? t.manualSchool : t.school}<select value={school} onChange={(event) => onSchoolChange(event.target.value)} className="mt-2 block min-h-12 w-full rounded-xl border border-[#D3D9E1] bg-white px-3 py-2 text-sm leading-5 text-[#172E51]">{ASR_SCHOOLS.map((item) => <option key={item.id} value={item.id}>{t.schools[item.id] || item.label}</option>)}</select></label>
    </section>
  </div>;
}
