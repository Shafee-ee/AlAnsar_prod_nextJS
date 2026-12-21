"use client";

import { useState } from "react";
import { LocateFixed, MapPin, X } from "lucide-react";
import { MANUAL_CITIES } from "./locationService";
import PlaceSearch from "./PlaceSearch";
import { useAppLocation } from "./LocationContext";

const labels = {
  en: { choose: "Prayer location", auto: "Use my current location", cities: "Choose a city", close: "Close", loading: "Finding your location…", denied: "Location permission was denied. You can still choose a city below.", failed: "Could not detect your location. Choose a city below." },
  kn: { choose: "ನಮಾಝ್ ಸ್ಥಳ", auto: "ನನ್ನ ಪ್ರಸ್ತುತ ಸ್ಥಳ ಬಳಸಿ", cities: "ನಗರ ಆಯ್ಕೆಮಾಡಿ", close: "ಮುಚ್ಚಿ", loading: "ಸ್ಥಳ ಹುಡುಕಲಾಗುತ್ತಿದೆ…", denied: "ಸ್ಥಳ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಕೆಳಗೆ ನಗರ ಆಯ್ಕೆಮಾಡಬಹುದು.", failed: "ಸ್ಥಳ ಪತ್ತೆ ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಕೆಳಗೆ ನಗರ ಆಯ್ಕೆಮಾಡಿ." },
};

const kannadaCityNames = {
  Mangaluru: "ಮಂಗಳೂರು", Bengaluru: "ಬೆಂಗಳೂರು", Delhi: "ದೆಹಲಿ", Dubai: "ದುಬೈ",
  London: "ಲಂಡನ್", "New York": "ನ್ಯೂಯಾರ್ಕ್",
};

export function locationName(location, language) {
  return language === "kn" && Object.hasOwn(kannadaCityNames, location.city) ? kannadaCityNames[location.city] : location.city;
}

export default function LocationPicker({ language, onClose }) {
  const t = labels[language];
  const { location, selectLocation, detectCurrentLocation } = useAppLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function detect() {
    setLoading(true);
    setError("");
    try { await detectCurrentLocation(language); onClose(); }
    catch (reason) { setError(/denied|permission/i.test(reason?.message || "") ? t.denied : t.failed); }
    finally { setLoading(false); }
  }

  return <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[#071B32]/50 p-3 sm:items-center" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="location-picker-title" className="max-h-[90dvh] w-full overflow-y-auto max-w-[390px] rounded-2xl border border-[#DCE4ED] bg-white p-5 shadow-2xl">
      <div className="flex items-center justify-between"><h2 id="location-picker-title" className="font-serif text-xl font-bold text-[var(--mobile-brand)]">{t.choose}</h2><button type="button" onClick={onClose} aria-label={t.close} className="rounded-full p-2 text-[#36516C] active:bg-slate-100"><X size={19}/></button></div>
      <button type="button" onClick={detect} disabled={loading} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--mobile-interactive)] px-4 py-3 text-sm font-semibold text-[var(--mobile-on-brand)] disabled:opacity-70"><LocateFixed size={18}/>{loading ? t.loading : t.auto}</button>
      {error && <p role="status" className="mt-3 text-sm leading-5 text-[#9B3D32]">{error}</p>}
      <div className="mt-4">
        <PlaceSearch language={language} disabled={loading} onSelect={(place) => { selectLocation(place); onClose(); }} />
      </div>
      <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-[#6A7888]">{t.cities}</p>
      <div className="grid grid-cols-2 gap-2">{MANUAL_CITIES.map((city) => <button key={city.id} type="button" disabled={loading} onClick={() => { selectLocation(city); onClose(); }} aria-pressed={location.id === city.id} className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm ${location.id === city.id ? "border-[var(--mobile-interactive)] bg-[var(--mobile-brand-tint)] font-semibold text-[var(--mobile-interactive)]" : "border-[#E3E8EE] text-[#27364A]"}`}><MapPin size={15}/><span>{locationName(city, language)}</span></button>)}</div>
    </section>
  </div>;
}
