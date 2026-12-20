"use client";

import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { useMemo, useState } from "react";
import { LOCATION_ID } from "@/lib/namazTimetable";
import { usePublicHijriDates } from "@/hooks/usePublicHijriDates";
import { hijriDateLabel } from "@/lib/hijriDateLabel";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import LocationPicker, { locationName } from "../location/LocationPicker";
import { buildCalendarRoute } from "../calendar/calendarNavigation";
import { MobileIconButton } from "../../components/MobilePrimitives";
import { homeCopy } from "./homeCopy";

export default function HomeHijriLocationRow() {
  const { language } = useAppLanguage();
  const t = homeCopy[language];
  const { location } = useAppLocation();
  const [showLocation, setShowLocation] = useState(false);
  const cityId = LOCATION_ID.test(location.id) ? location.id : undefined;
  const { cities, status } = usePublicHijriDates(cityId);
  const city = useMemo(() => cities.find((item) => item.id === location.id)
    || cities.find((item) => item.name.toLocaleLowerCase() === location.city.toLocaleLowerCase()), [cities, location.city, location.id]);
  const label = city?.date ? hijriDateLabel(city.date, language)
    : status === "loading" ? t.hijriLoading : t.hijriUnavailable;
  const calendarCityId = city?.id || cityId;

  return <>
    <section className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2.5">
      <MobileIconButton type="button" onClick={() => setShowLocation(true)} aria-label={`${t.changeLocation}: ${locationName(location, language)}`} className="size-9 min-h-9 rounded-lg border-0 bg-[var(--mobile-surface-secondary)]">
        <MapPin size={17} aria-hidden="true" />
      </MobileIconButton>
      <button type="button" onClick={() => setShowLocation(true)} className="min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-[var(--mobile-text)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]" aria-label={t.changeLocation}>
        {locationName(location, language)}
      </button>
      {calendarCityId ? <Link href={buildCalendarRoute({ cityId: calendarCityId })} aria-label={`${t.hijriCalendar}: ${label}`} className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-right text-xs font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
        <CalendarDays size={16} aria-hidden="true" />
        <span className="max-w-[132px] truncate tabular-nums">{label}</span>
      </Link> : <span className="flex min-h-10 shrink-0 items-center gap-1.5 px-2 text-right text-xs text-[var(--mobile-text-muted)]" aria-live="polite">
        <CalendarDays size={16} aria-hidden="true" />
        <span className="max-w-[132px] truncate tabular-nums">{label}</span>
      </span>}
    </section>
    {showLocation && <LocationPicker language={language} onClose={() => setShowLocation(false)} />}
  </>;
}
