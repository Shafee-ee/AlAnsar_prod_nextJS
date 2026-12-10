"use client";

import { authenticatedFetch } from "@/lib/authenticatedFetch";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import PlaceSearch from "@/app/app/features/location/PlaceSearch";
import { HEADERS, TIME_KEYS } from "@/lib/namazColumns";
import { MAX_RADIUS_KM, MAX_RAMADAN_ADHAN_OFFSET, parseTimetableSelection, timetableDocumentId, timetableMonthLengths } from "@/lib/namazTimetable";
import { placeLabel } from "@/lib/placeSearch";

const ENDPOINT = "/api/admin/namaz-timetables";
const primary = "rounded bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
const secondary = "rounded border border-gray-300 px-3 py-2 text-sm disabled:opacity-50";
const sourceInput = "mt-1 block w-full rounded border border-gray-300 px-3 py-2";
const sourceFields = [
  ["sourceName", "Source name", "text", 120],
  ["sourceUrl", "Source URL", "url", 2048],
  ["sourcePublicationDate", "Publication date", "date"],
];

function sourceForm(metadata) {
  return {
    sourceName: metadata?.name || "",
    sourceUrl: metadata?.url || "",
    sourcePublicationDate: metadata?.publicationDate || "",
    sourceFileReferences: metadata?.fileReferences?.join("\n") || "",
  };
}

function timetableLabel({ type, year }) {
  return type === "year-specific" ? `Specific year (${year})` : "Recurring annually";
}

function ramadanForm(rule) {
  return { mode: rule?.mode ?? "none", offset: rule?.offsetMinutes?.toString() ?? "" };
}

function ramadanLabel(rule) {
  if (rule.mode === "included") return "Source already accounts for Ramadan";
  return `Ramadan Fajr Adhan ${Math.abs(rule.offsetMinutes)} minutes ${rule.offsetMinutes < 0 ? "earlier" : "later"}`;
}

function TimetableTable({ ranges }) {
  return (
    <div className="max-h-80 overflow-auto rounded border border-gray-200">
      <table className="w-full whitespace-nowrap text-left text-sm">
        <thead className="sticky top-0 bg-gray-100">
          <tr>{HEADERS.map((header) => <th key={header} scope="col" className="px-3 py-2">{header}</th>)}</tr>
        </thead>
        <tbody>
          {ranges.map(({ month, fromDay, toDay, timings }) => (
            <tr key={`${month}-${fromDay}`} className="border-t border-gray-200">
              {[month, fromDay, toDay, ...TIME_KEYS.map((key) => timings[key] || "—")].map((value, index) => (
                <td key={HEADERS[index]} className="px-3 py-2">{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function NamazTimetableAdmin() {
  const { user } = useAuth();
  const [location, setLocation] = useState(null);
  const [type, setType] = useState("recurring");
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [radius, setRadius] = useState("");
  const [source, setSource] = useState(() => sourceForm());
  const [ramadan, setRamadan] = useState(() => ramadanForm());
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [records, setRecords] = useState(null);
  const [view, setView] = useState(null);
  const [errors, setErrors] = useState([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [fileVersion, setFileVersion] = useState(0);
  const selection = parseTimetableSelection(type, type === "year-specific" ? year : null);
  const existing = findRecord(location, selection);
  const dayCount = timetableMonthLengths(selection?.year).reduce((total, days) => total + days, 0);

  function findRecord(place, scope) {
    return scope && records?.find((record) => record.location.id === place?.id && record.year === scope.year);
  }

  const request = useCallback(async (query = "", options = {}, workbook = false) => {
    const response = await authenticatedFetch(ENDPOINT + query, {
      ...options,
    }, user);
    if (response.ok) return workbook ? response.blob() : response.json();
    const body = await response.json().catch(() => ({}));
    const error = new Error(body.error || "The timetable request failed.");
    error.validation = body.errors;
    throw error;
  }, [user]);

  const reload = useCallback(async () => setRecords(await request()), [request]);
  useEffect(() => {
    if (user) reload().catch((error) => setErrors([error.message]));
  }, [reload, user]);

  async function run(task) {
    setBusy(true);
    setErrors([]);
    setNotice("");
    try { await task(); }
    catch (error) { setErrors(error.validation || [error.message]); }
    finally { setBusy(false); }
  }

  function selectPlace(place, record = findRecord(place, selection)) {
    setLocation(place);
    setRadius(record?.coverage?.radiusKm?.toString() || "");
    setSource(sourceForm(record?.sourceMetadata));
    setRamadan(ramadanForm(record?.ramadanFajr));
    setPreview(null);
  }

  function selectScope(nextType, nextYear) {
    setType(nextType);
    setYear(nextYear);
    const scope = parseTimetableSelection(nextType, nextType === "year-specific" ? nextYear : null);
    const record = findRecord(location, scope);
    setRadius(record?.coverage?.radiusKm?.toString() || "");
    setSource(sourceForm(record?.sourceMetadata));
    setRamadan(ramadanForm(record?.ramadanFajr));
    setPreview(null);
  }

  function updateSource(field, value) {
    setSource((previous) => ({ ...previous, [field]: value }));
    setPreview(null);
  }

  function upload(action) {
    if (!file || !location || !selection) return;
    const label = `${placeLabel(location)} · ${timetableLabel(selection)}`;
    if (action === "publish" && existing && !window.confirm(`Replace the timetable for ${label}?`)) return;
    if (action === "preview") setPreview(null);
    return run(async () => {
      const body = new FormData();
      body.set("action", action);
      body.set("file", file);
      body.set("locationId", location.id);
      body.set("radiusKm", radius);
      body.set("type", selection.type);
      body.set("ramadanFajrMode", ramadan.mode);
      if (ramadan.mode === "adhan-offset") body.set("ramadanFajrOffset", ramadan.offset);
      for (const [field, value] of Object.entries(source)) body.set(field, value);
      if (selection.year !== null) body.set("year", year);
      const result = await request("", { method: "POST", body });
      if (action === "preview") {
        setPreview(result.ranges);
      } else {
        setPreview(null);
        setView(null);
        setFile(null);
        setFileVersion((version) => version + 1);
        setNotice(`Timetable published for ${label}.`);
        await reload();
      }
    });
  }

  function updateRecord(record, action) {
    const { location: place, type, year } = record;
    if (action === "delete" && !window.confirm(`Permanently delete the timetable for ${placeLabel(place)} · ${timetableLabel(record)}?`)) return;
    return run(async () => {
      await request("", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locationId: place.id, type, year: year === null ? null : String(year).padStart(4, "0"), action }),
      });
      if (action === "delete" && view?.location.id === place.id && view.year === year) setView(null);
      setNotice(`Timetable ${{ delete: "deleted", unpublish: "unpublished", republish: "published" }[action]}.`);
      await reload();
    });
  }

  function downloadTemplate() {
    if (!selection) return;
    return run(async () => {
      const params = new URLSearchParams({ template: "", type });
      if (selection.year !== null) params.set("year", year);
      const url = URL.createObjectURL(await request(`?${params}`, {}, true));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${timetableDocumentId("namaz-timetable", selection.year)}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-lg bg-white p-5 shadow-sm" aria-label="Import a timetable">
        <h2 className="text-xl font-semibold">Import a timetable</h2>
        <PlaceSearch disabled={busy || !records} onSelect={(place) => selectPlace(place)} />
        {location && <p className="text-sm"><strong>{placeLabel(location)}</strong> · {location.timeZone}</p>}
        <label className="block text-sm">
          Timetable type
          <select value={type} disabled={busy} onChange={(event) => selectScope(event.target.value, year)}
            className="mt-1 block rounded border border-gray-300 px-3 py-2">
            <option value="recurring">Recurring annually</option>
            <option value="year-specific">Specific year</option>
          </select>
        </label>
        {type === "year-specific" && (
          <label className="block text-sm">
            Gregorian year
            <input inputMode="numeric" maxLength={4} value={year} disabled={busy}
              onChange={(event) => selectScope(type, event.target.value)}
              className="mt-1 block rounded border border-gray-300 px-3 py-2" />
          </label>
        )}
        <label className="block text-sm">
          Approved coverage radius in km (optional)
          <input type="number" step="any" min="0" max={MAX_RADIUS_KM} value={radius} disabled={busy || !location}
            onChange={(event) => { setRadius(event.target.value); setPreview(null); }}
            className="mt-1 block rounded border border-gray-300 px-3 py-2" />
        </label>
        <p className="text-sm text-gray-600">Leave coverage blank to match only this selected place. A radius also serves nearby GPS locations and selected places in the same timezone.</p>
        <button type="button" className={secondary} disabled={busy || !selection} onClick={downloadTemplate}>Download Excel template</button>
        <label className="block text-sm font-medium">
          Timetable workbook
          <input key={fileVersion} type="file" accept=".xlsx" disabled={busy}
            onChange={(event) => { setFile(event.target.files?.[0] || null); setPreview(null); }}
            className="mt-1 block w-full text-sm" />
        </label>
        <p className="text-sm text-gray-600">Cover January 1 through December 31{selection && dayCount === 366 ? ", including February 29" : ""}. Split a template row when timings change within the month. Hanafi times are optional.</p>
        <fieldset disabled={busy} className="space-y-2">
          <legend className="text-sm font-medium">Source attribution (optional)</legend>
          {sourceFields.map(([field, label, inputType, maxLength]) => (
            <label key={field} className="block text-sm">
              {label}
              <input type={inputType} maxLength={maxLength} value={source[field]} className={sourceInput}
                onChange={(event) => updateSource(field, event.target.value)} />
            </label>
          ))}
          <label className="block text-sm">
            Source file references (one filename or reference per line)
            <textarea rows={3} maxLength={8000} value={source.sourceFileReferences} className={sourceInput}
              onChange={(event) => updateSource("sourceFileReferences", event.target.value)} />
          </label>
        </fieldset>
        <fieldset disabled={busy || !location} className="space-y-2">
          <legend className="text-sm font-medium">Ramadan Fajr Adhan</legend>
          <label className="block text-sm">
            Timetable rule
            <select value={ramadan.mode} className={sourceInput}
              onChange={(event) => { setRamadan(ramadanForm({ mode: event.target.value })); setPreview(null); }}>
              <option value="none">No adjustment</option>
              <option value="included">Source already accounts for Ramadan</option>
              <option value="adhan-offset">Separate Adhan offset</option>
            </select>
          </label>
          {ramadan.mode === "adhan-offset" && (
            <label className="block text-sm">
              Minutes relative to published Fajr (negative for earlier)
              <input type="number" step="1" min={-MAX_RAMADAN_ADHAN_OFFSET} max={MAX_RAMADAN_ADHAN_OFFSET}
                value={ramadan.offset} className={sourceInput}
                onChange={(event) => { setRamadan({ ...ramadan, offset: event.target.value }); setPreview(null); }} />
            </label>
          )}
        </fieldset>
        <button type="button" className={secondary} disabled={busy || !location || !file || !selection} onClick={() => upload("preview")}>Validate and preview</button>
        {preview && (
          <div className="space-y-3">
            <p className="text-sm font-medium text-green-800">Validated {preview.length} ranges covering all {dayCount} dates.</p>
            <TimetableTable ranges={preview} />
            <button type="button" className={primary} disabled={busy} onClick={() => upload("publish")}>
              {existing ? "Replace timetable and publish" : "Publish timetable"}
            </button>
          </div>
        )}
        {busy && <p role="status" className="text-sm">Working…</p>}
        {notice && <p role="status" className="text-sm text-green-800">{notice}</p>}
        {errors.length > 0 && (
          <ul role="alert" className="list-disc space-y-1 pl-5 text-sm text-red-700">
            {errors.map((error) => <li key={error}>{error}</li>)}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="text-xl font-semibold">Saved timetables</h2>
        {!records && <button type="button" className={secondary} disabled={busy} onClick={() => run(reload)}>Reload list</button>}
        {records?.length === 0 && <p className="text-sm text-gray-600">No timetables saved yet.</p>}
        {records?.map((record) => {
          const { location: place, status, coverage, updatedAt, type, year } = record;
          const yearText = year === null ? "" : String(year).padStart(4, "0");
          return (
            <div key={timetableDocumentId(place.id, year)} className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-3">
              <div>
                <p className="font-medium">{placeLabel(place)}</p>
                <p className="text-sm text-gray-600">
                  {timetableLabel(record)} · {status === "published" ? "Published" : "Unpublished"} · {coverage ? `${coverage.radiusKm} km coverage` : "Selected place only"} · Updated {new Date(updatedAt).toLocaleDateString()}
                  {record.sourceMetadata?.name && ` · ${record.sourceMetadata.name}`}
                </p>
                {record.ramadanFajr && <p className="text-sm text-gray-600">{ramadanLabel(record.ramadanFajr)}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondary} disabled={busy} onClick={() => run(async () => {
                  const params = new URLSearchParams({ locationId: place.id, type, year: yearText });
                  const result = await request(`?${params}`);
                  setView({ ...record, ranges: result.ranges });
                })}>View</button>
                <button type="button" className={secondary} disabled={busy} onClick={() => {
                  setType(type);
                  if (yearText) setYear(yearText);
                  selectPlace(place, record);
                }}>Select for replacement</button>
                <button type="button" className={secondary} disabled={busy} onClick={() => updateRecord(record, status === "published" ? "unpublish" : "republish")}>
                  {status === "published" ? "Unpublish" : "Republish"}
                </button>
                <button type="button" className={secondary} disabled={busy} onClick={() => updateRecord(record, "delete")}>Delete</button>
              </div>
            </div>
          );
        })}
        {view && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-medium">{placeLabel(view.location)} · {timetableLabel(view)}</h3>
              <button type="button" className={secondary} onClick={() => setView(null)}>Close preview</button>
            </div>
            {view.sourceMetadata && (
              <dl className="space-y-1 break-words text-sm">
                {Object.entries({
                  "Source name": view.sourceMetadata.name,
                  "Source URL": view.sourceMetadata.url,
                  "Publication date": view.sourceMetadata.publicationDate,
                  "Source files": view.sourceMetadata.fileReferences?.join("\n"),
                }).filter(([, value]) => value).map(([label, value]) => (
                  <div key={label}>
                    <dt className="font-medium">{label}</dt>
                    <dd className="whitespace-pre-line">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <TimetableTable ranges={view.ranges} />
          </div>
        )}
      </section>
    </div>
  );
}
