"use client";

import { useState } from "react";
import { MANUAL_CITIES } from "@/app/app/features/location/locationService";
import { PlaceCombobox } from "@/app/app/features/location/PlaceSearch";
import { LOCATION_ID } from "@/lib/namazTimetable";
import TimezoneCombobox, { canonicalTimezone } from "./TimezoneCombobox";
import { field, monthNames, panel, primary, SearchSelect, secondary } from "./controls";

const cityOptions = MANUAL_CITIES.map(({ id, city, country }) => ({ value: id, label: `${city}, ${country}` }));

function initialRollover(selected) {
  if (selected?.rollover?.kind === "supplied") return "maghrib";
  const time = selected?.rollover?.time;
  if (time === "00:00") return "midnight";
  return time ? "fixed" : "";
}

async function readSchedule(file) {
  if (file.size > 100_000) throw new Error("Use a rollover schedule smaller than 100 KB.");
  const rows = (await file.text()).trim().split(/\r?\n/);
  if (rows[0]?.trim().toLowerCase() === "date,utc_instant") rows.shift();
  const boundaries = Object.create(null);
  for (const row of rows) {
    const parts = row.split(",").map((part) => part.trim());
    const [date, instant] = parts;
    if (parts.length !== 2 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !instant || boundaries[date]) {
      throw new Error("Enter one unique civil date and UTC timestamp per row in the schedule.");
    }
    boundaries[date] = instant;
  }
  return boundaries;
}

export function AuthorityForm({ selected, cities, busy, ask, close }) {
  const [city, setCity] = useState(null);
  const [timeZone, setTimeZone] = useState(selected?.timeZone ?? "");
  const [suggested, setSuggested] = useState(false);
  const [policy, setPolicy] = useState(() => initialRollover(selected));
  const [fileError, setFileError] = useState("");
  const excludedIds = new Set(cities.filter(({ calendarId }) => calendarId).map(({ id }) => id));

  function chooseCity(place) {
    setCity(place);
    if (place) {
      setTimeZone(canonicalTimezone(place.timeZone));
      setSuggested(true);
    } else if (suggested) {
      setTimeZone("");
      setSuggested(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setFileError("");
    const values = new FormData(event.currentTarget);
    const source = values.get("source").trim();
    let rollover = { kind: "fixed", time: policy === "midnight" ? "00:00" : values.get("time") };
    if (policy === "maghrib") {
      const file = values.get("schedule");
      try {
        const boundaries = file.size ? await readSchedule(file) : selected?.rollover?.boundaries;
        if (!boundaries) throw new Error("Upload the verified Maghrib schedule.");
        rollover = { kind: "supplied", source: file.size ? source : selected.rollover.source, boundaries };
      } catch (error) {
        setFileError(error.message);
        return;
      }
    }

    const scope = selected ? { calendarId: selected.id, reason: values.get("reason") }
      : { initialCity: { id: city.id, name: city.city } };
    ask({ title: "Save calendar authority?", message: `Save the verified starting date and rollover policy for ${values.get("name")}.`,
      confirmLabel: "Save authority", payload: {
        ...scope, action: "configure", revision: selected?.revision ?? 0,
        maghribReferenceCityId: selected ? values.get("referenceCityId") || null
          : values.has("useInitialCityForMaghrib") ? city.id : null,
        authorityName: values.get("name"), timeZone, rollover,
        anchor: { hijriYear: Number(values.get("year")), hijriMonth: Number(values.get("month")),
          civilDate: values.get("civilDate"), source },
      } });
  }

  return (
    <form className={panel} onSubmit={submit}>
      <h3 className="text-lg font-semibold">{selected ? `Edit ${selected.authorityName}` : "New authority"}</h3>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <label className="min-w-0 sm:col-span-2">Authority name<input name="name" className={field} required maxLength={120} defaultValue={selected?.authorityName} /></label>
        {!selected && <PlaceCombobox label="Associated city" value={city} onSelect={chooseCity}
          excludedIds={excludedIds} inputClassName={field} required />}
        {selected ? (
          <label className="min-w-0">Maghrib reference city
            <select name="referenceCityId" className={field} defaultValue={selected.maghribReferenceCityId ?? ""}>
              <option value="">Select a mapped city</option>
              {cities.filter(({ calendarId, id }) => calendarId === selected.id && LOCATION_ID.test(id))
                .map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        ) : (
          <label className="flex min-h-11 items-center gap-2">
            <input name="useInitialCityForMaghrib" type="checkbox" disabled={!city || !LOCATION_ID.test(city.id)} />
            Use the associated city for Maghrib reminders
          </label>
        )}
        <TimezoneCombobox timeZone={timeZone} onSelect={(option) => {
          setSuggested(false);
          setTimeZone(option?.id ?? "");
        }} />
        <label className="min-w-0">Day rollover<select className={field} value={policy} required onChange={(event) => setPolicy(event.target.value)}>
          <option value="">Select the verified policy</option>
          <option value="midnight">Midnight (12:00 AM local time)</option>
          <option value="maghrib">Maghrib (verified schedule)</option>
          <option value="fixed">Another fixed local time</option>
        </select></label>
        {policy === "fixed" && <label className="min-w-0">Local rollover time<input name="time" type="time" className={field} required defaultValue={selected?.rollover?.time} /></label>}
        {policy === "maghrib" && <label className="min-w-0 sm:col-span-2">Verified Maghrib schedule (CSV)
          <input name="schedule" type="file" accept=".csv,text/csv" className={`${field} text-sm`} required={!selected?.rollover?.boundaries} />
          <span className="mt-1 block break-words text-sm text-slate-600">One civil date and UTC timestamp per row, for example 2024-02-01,2024-02-01T18:25Z.</span>
        </label>}
        <label className="min-w-0">Starting Hijri month<select name="month" className={field} required defaultValue={selected?.anchor?.hijriMonth ?? ""}>
          <option value="">Select month</option>
          {monthNames.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
        </select></label>
        <label className="min-w-0">Starting Hijri year<input name="year" type="number" inputMode="numeric" min={1} max={9999} className={field} required defaultValue={selected?.anchor?.hijriYear} /></label>
        <label className="min-w-0">Gregorian starting date<input name="civilDate" type="date" className={field} required defaultValue={selected?.anchor?.civilDate} />
          <span className="mt-1 block text-sm text-slate-600">Local date on which Hijri day 1 begins.</span>
        </label>
        <label className="min-w-0">Source of verification<input name="source" className={field} required maxLength={500} defaultValue={selected?.anchor?.source} /></label>
        {selected && <label className="min-w-0 sm:col-span-2">Reason for change<input name="reason" className={field} required maxLength={500} /></label>}
      </fieldset>
      {fileError && <p role="alert" className="text-sm text-red-800">{fileError}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={busy}>Save authority</button>
        <button type="button" className={secondary} disabled={busy} onClick={close}>Cancel</button>
      </div>
    </form>
  );
}

export function CityMappings({ data, busy, ask }) {
  const [cityId, setCityId] = useState("");
  const city = MANUAL_CITIES.find(({ id }) => id === cityId)
    ?? data.cities.find(({ id }) => id === cityId);
  const name = city?.city ?? city?.name;
  const options = [...cityOptions, ...data.cities
    .filter(({ id }) => !cityOptions.some(({ value }) => value === id))
    .map(({ id, name }) => ({ value: id, label: name }))];
  const mapping = data.cities.find(({ id }) => id === cityId);

  return (
    <form className={panel} onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      ask({ title: "Save city mapping?", message: `Apply the selected calendar mapping for ${name}.`,
        confirmLabel: "Save mapping", payload: { action: "map-city", cityId, cityName: name, calendarId: form.get("calendarId") || null,
          revision: mapping?.revision ?? 0, reason: form.get("reason") } });
    }}>
      <h3 className="text-lg font-semibold">City mappings</h3>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <SearchSelect label="City" options={options} value={cityId} onChange={setCityId} required />
        <label className="min-w-0">Calendar for city<select key={`${cityId}:${mapping?.revision}`} name="calendarId" className={field} defaultValue={mapping?.calendarId ?? ""}>
          <option value="">Setup required</option>
          {data.authorities.map(({ calendar }) => <option key={calendar.id} value={calendar.id}>{calendar.authorityName}</option>)}
        </select></label>
        <label className="min-w-0 sm:col-span-2">Mapping reason<input key={`${cityId}:${mapping?.revision}`} name="reason" className={field} required maxLength={500} /></label>
      </fieldset>
      <button className={primary} disabled={busy}>Save city mapping</button>
    </form>
  );
}
