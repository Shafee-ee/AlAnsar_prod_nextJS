"use client";

import { CalendarDays, ChevronDown, ChevronRight, MapPin } from "lucide-react";
import { usePublicHijriDates } from "@/hooks/usePublicHijriDates";
import { estimatedHijriCopy, hijriDateLabel } from "@/lib/hijriDateLabel";
import { LOCATION_ID } from "@/lib/namazTimetable";
import Link from "next/link";
import { useAppLocation } from "./location/LocationContext";
import { MANUAL_CITIES } from "./location/locationService";
import { buildCalendarRoute } from "./calendar/calendarNavigation";

const featuredCities = MANUAL_CITIES.slice(0, 4);
const copy = {
  en: { heading: "Hijri Dates", select: "Hijri calendar city", location: "My Location", loading: "Loading…", unavailable: "Unavailable", open: "Open calendar for" },
  kn: { heading: "ಹಿಜ್ರಿ ದಿನಾಂಕಗಳು", select: "ಹಿಜ್ರಿ ಕ್ಯಾಲೆಂಡರ್ ನಗರ", location: "ನನ್ನ ಸ್ಥಳ", loading: "ಲೋಡ್ ಆಗುತ್ತಿದೆ…", unavailable: "ಲಭ್ಯವಿಲ್ಲ",
    cities: ["ಮಂಗಳೂರು", "ಬೆಂಗಳೂರು", "ದೆಹಲಿ", "ದುಬೈ"], open: "ಕ್ಯಾಲೆಂಡರ್ ತೆರೆಯಿರಿ:" },
};

export default function HijriDatesCard({ language }) {
  const { location, calendarCity: selection, selectCalendarCity: setSelection } = useAppLocation();
  const activeId = selection || location.id;
  const { cities, status } = usePublicHijriDates(LOCATION_ID.test(activeId) ? activeId : undefined);
  const t = copy[language];
  const estimate = estimatedHijriCopy[language];
  const byId = new Map(cities.map((city) => [city.id, city]));
  const featured = featuredCities.map(({ id, city }, index) => ({
    ...byId.get(id), id, name: t.cities?.[index] ?? byId.get(id)?.name ?? city,
  }));
  const moreCities = cities.filter(({ id }) => !featured.some((city) => city.id === id));
  const options = [...featured, ...moreCities];
  const selectedId = options.some(({ id }) => id === selection) ? selection : "";
  const extra = !featured.some(({ id }) => id === activeId) && (byId.get(activeId) ?? { name: location.city });
  const hasEstimate = featured.some(({ source, date }) => date && source === "estimated") || (extra?.date && extra.source === "estimated");

  function dateLabel(date) {
    if (date) return hijriDateLabel(date, language);
    return status === "loading" ? t.loading : t.unavailable;
  }

  return (
    <section aria-labelledby="hijri-heading" className="rounded-[22px] border border-[#E4E8ED] bg-[#FCFCFD] p-[10px] shadow-[0_6px_18px_rgba(20,44,84,0.11)]">
      <div className="flex items-center justify-between gap-2">
        <h2 id="hijri-heading" className="flex items-center gap-2 font-serif text-[21px] font-bold text-[#104B84]">
          <CalendarDays size={24} className="shrink-0 text-[#15558C]" aria-hidden="true" />{t.heading}
        </h2>
        <label className="relative flex min-w-0 items-center text-[11px] font-medium text-[#142C54]">
          <MapPin size={15} className="pointer-events-none absolute left-0" aria-hidden="true" />
          <select aria-label={t.select} value={selectedId} onChange={(event) => setSelection(event.target.value)} className="min-h-8 max-w-32 appearance-none truncate bg-transparent pl-5 pr-4">
            <option value="">{t.location}</option>
            {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-0" aria-hidden="true" />
        </label>
      </div>
      <div aria-live="polite">
        <div className="mt-2 grid grid-cols-4">
          {featured.map(({ id, name, date, source }) => (
            <Link key={id} href={buildCalendarRoute({ cityId: id })} aria-label={`${t.open} ${name}`} className={`group relative flex min-w-0 flex-col items-center border-r border-[#D8E0E8] px-1 py-1.5 pr-6 text-center outline-none last:border-r-0 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-[#0C5598] ${activeId === id ? "bg-[#F3F7FB]" : ""}`}>
              <span className="block min-w-0 max-w-full break-words text-[11px] font-bold text-[#104B84]">{name}</span>
              <span className="mt-1 min-w-0 max-w-full text-[9px] tabular-nums text-[#243957] group-active:text-[#0C5598]">{dateLabel(date)}</span>
              {date && source === "estimated" && <span className="min-w-0 max-w-full text-[9px] font-medium text-[#435D76]">{estimate.label}</span>}
              <span className={`absolute bottom-1 left-1/2 flex h-[7px] w-12 -translate-x-1/2 items-center justify-center border-b-2 ${activeId === id ? "border-[#0C5598]" : "border-transparent"}`} aria-hidden="true"><span className="h-px w-3 bg-[#9FB2C4] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" /></span>
              <ChevronRight size={12} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#6F8BA4] opacity-70 transition-transform group-hover:translate-x-0.5 group-focus-visible:translate-x-0.5" aria-hidden="true" />
            </Link>
          ))}
        </div>
        {extra && <p className="mt-2 border-t border-[#D8E0E8] pt-2 text-center text-xs text-[#243957]"><strong>{extra.name}</strong> · {dateLabel(extra.date)}{extra.date && extra.source === "estimated" && ` · ${estimate.label}`}</p>}
        {hasEstimate && <p className="mt-1 text-center text-[10px] text-[#435D76]">{estimate.note}</p>}
      </div>
    </section>
  );
}
