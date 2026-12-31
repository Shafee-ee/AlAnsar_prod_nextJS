"use client";

import Link from "next/link";
import { CalendarDays, ChevronDown, MapPin } from "lucide-react";
import { useMemo, useState } from "react";
import { LOCATION_ID } from "@/lib/namazTimetable";
import { hijriDateLabel } from "@/lib/hijriDateLabel";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import LocationPicker, { locationName } from "../location/LocationPicker";
import { buildCalendarRoute } from "../calendar/calendarNavigation";
import { homeCopy } from "./homeCopy";
import { useHomeHijriDates } from "./useHomeHijriDates";

export default function HomeHijriLocationRow() {
  const { language } = useAppLanguage();
  const t = homeCopy[language];
  const { location } = useAppLocation();
  const [showLocation, setShowLocation] = useState(false);
  const cityId = LOCATION_ID.test(location.id) ? location.id : undefined;
  const { cities, status } = useHomeHijriDates(cityId);
  const city = useMemo(() => cities.find((item) => item.id === location.id)
    || cities.find((item) => item.name.toLocaleLowerCase() === location.city.toLocaleLowerCase()), [cities, location.city, location.id]);
  const label = city?.date ? hijriDateLabel(city.date, language)
    : status === "loading" ? t.hijriLoading : t.hijriUnavailable;
  const calendarCityId = city?.id || cityId;

  return <>
    <section className="flex min-h-14 items-center gap-1 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2">
      <button type="button" onClick={() => setShowLocation(true)} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 text-left focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]" aria-label={`${t.changeLocation}: ${locationName(location, language)}`}>
        <MapPin size={17} className="shrink-0 text-[var(--mobile-brand)]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-medium leading-tight text-[var(--mobile-text-muted)]">{t.location}</span>
          <span className="flex min-w-0 items-center gap-1 text-[13px] font-semibold leading-tight text-[var(--mobile-text)]">
            <span className="min-w-0 flex-1 truncate">{locationName(location, language)}</span>
            <ChevronDown size={14} className="shrink-0 text-[var(--mobile-text-muted)]" aria-hidden="true" />
          </span>
        </span>
      </button>
      {calendarCityId ? <Link href={buildCalendarRoute({ cityId: calendarCityId })} aria-label={`${t.hijriCalendar}: ${label}`} className="flex min-h-10 max-w-[46%] shrink-0 items-center gap-1 rounded-lg px-1.5 text-right text-xs font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] sm:gap-1.5 sm:px-2">
        <CalendarDays size={16} aria-hidden="true" />
        <span className="min-w-0 truncate tabular-nums">{label}</span>
      </Link> : <span className="flex min-h-10 shrink-0 items-center gap-1.5 px-2 text-right text-xs text-[var(--mobile-text-muted)]" aria-live="polite">
        <CalendarDays size={16} aria-hidden="true" />
        <span className="max-w-[132px] truncate tabular-nums">{label}</span>
      </span>}
    </section>
    {showLocation && <LocationPicker language={language} onClose={() => setShowLocation(false)} />}
  </>;
}
