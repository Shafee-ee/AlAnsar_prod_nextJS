"use client";

import { useState } from "react";
import { usePublicHijriDates } from "@/hooks/usePublicHijriDates";
import { estimatedHijriCopy, hijriDateLabel } from "@/lib/hijriDateLabel";
import { LOCATION_FALLBACK } from "@/lib/manualCities";

const copy = {
  en: { heading: "Current Hijri date", loading: "Loading Hijri dates…", unavailable: "Hijri date unavailable", city: "City" },
  kn: { heading: "ಇಂದಿನ ಹಿಜ್ರಿ ದಿನಾಂಕ", loading: "ಹಿಜ್ರಿ ದಿನಾಂಕಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…", unavailable: "ಹಿಜ್ರಿ ದಿನಾಂಕ ಲಭ್ಯವಿಲ್ಲ", city: "ನಗರ" },
};

export default function WebsiteHijriDates({ language = "en" }) {
  const { cities, status } = usePublicHijriDates();
  const [cityId, setCityId] = useState("");
  const city = cities.find(({ id }) => id === (cityId || LOCATION_FALLBACK.id)) ?? cities[0];
  const t = copy[language];
  const estimate = estimatedHijriCopy[language];
  const label = city?.date ? hijriDateLabel(city.date, language) : t.unavailable;
  const isEstimated = city?.date && city.source === "estimated";

  return (
    <section aria-label={t.heading} className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
      <div>
        <h2 className="text-sm font-medium text-gray-600">{t.heading}</h2>
        <div role="status">
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xl font-bold text-[#145A96]">
            {status === "loading" ? t.loading : label}
            {isEstimated && <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{estimate.label}</span>}
          </p>
          {isEstimated && <p className="mt-1 text-xs text-gray-600">{estimate.note}</p>}
        </div>
      </div>
      {city && (
        <label className="flex min-w-0 items-center gap-2 text-sm font-medium text-gray-700">
          {t.city}
          <select value={city.id} onChange={(event) => setCityId(event.target.value)} className="min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2">
            {cities.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      )}
    </section>
  );
}
