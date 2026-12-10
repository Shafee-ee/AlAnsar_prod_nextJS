"use client";

import { useMemo } from "react";
import SearchCombobox from "@/components/SearchCombobox";
import { MANUAL_CITIES } from "@/app/app/features/location/locationService";
import { field } from "./controls";

function normalizeSearch(text) {
  return text.toLowerCase().replace(/[/_]/g, " ").trim();
}

function timezoneOption(timeZone, now) {
  try {
    const formatter = new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "longOffset" });
    const id = formatter.resolvedOptions().timeZone;
    const offsetName = formatter.formatToParts(now).find(({ type }) => type === "timeZoneName").value.replace("GMT", "UTC");
    const offset = offsetName === "UTC" ? "UTC+00:00" : offsetName;
    const readableName = id.replaceAll("_", " ").replaceAll("/", " / ");
    return { id, label: `${readableName} (${offset})`,
      search: normalizeSearch(`${id} ${timeZone} ${offset}`) };
  } catch {
    return null;
  }
}

function timezoneOptions(now) {
  const options = new Map();
  const candidates = [
    ...(Intl.supportedValuesOf?.("timeZone") ?? []),
    ...MANUAL_CITIES.map(({ timeZone }) => timeZone),
    "Etc/UTC",
  ];
  for (const zone of candidates) {
    const option = timezoneOption(zone, now);
    if (!option) continue;
    const previous = options.get(option.id);
    if (previous) previous.search += ` ${option.search}`;
    else options.set(option.id, option);
  }
  return [...options.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export default function TimezoneCombobox({ timeZone, onSelect }) {
  const now = useMemo(() => new Date(), []);
  const options = useMemo(() => timezoneOptions(now), [now]);
  const value = timeZone ? timezoneOption(timeZone, now) : null;

  return (
    <SearchCombobox label="Timezone" value={value} onSelect={onSelect} required inputClassName={field}
      getOptions={(text) => {
        const terms = normalizeSearch(text).split(/\s+/);
        const matches = options.filter((option) => terms.every((term) => option.search.includes(term)));
        return { options: matches, message: matches.length ? null : "No matching timezones." };
      }} />
  );
}

export function canonicalTimezone(timeZone) {
  return new Intl.DateTimeFormat("en", { timeZone }).resolvedOptions().timeZone;
}
