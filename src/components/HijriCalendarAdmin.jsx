"use client";

import { authenticatedFetch } from "@/lib/authenticatedFetch";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { MANUAL_CITIES } from "@/app/app/features/location/locationService";
import { AuthorityForm, CityMappings } from "./hijri-admin/AuthoritySetup";
import { ConfirmationDialog, field, panel, primary, secondary } from "./hijri-admin/controls";
import MoonSightingCard, { datePreview } from "./hijri-admin/MoonSightingCard";
import { mobileCalendarCopy } from "./hijri-admin/mobileCopy";

const endpoint = "/api/admin/hijri-calendars";
const eventLabels = { confirmation: "Sighting confirmed", correction: "Confirmation withdrawn", configuration: "Configuration saved", "city-mapping": "City mapping changed", "occasion-configuration": "Occasion configuration saved" };

function History({ authority, page, load, ask, canConfigure, busy, close, mobileLanguage }) {
  const t = mobileCalendarCopy[mobileLanguage];
  const labels = t?.events ?? eventLabels;
  const { calendar, current } = authority;
  return (
    <section className={t ? "space-y-2 border-t border-[#DCE4ED] pt-3" : panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="break-words font-semibold">{t?.history ?? "Confirmation history"}{!t && ` · ${calendar.authorityName}`}</h3>
        <button type="button" className={secondary} onClick={close} disabled={busy}>{t?.closeHistory ?? "Close history"}</button>
      </div>
      {page.events.length === 0 && <p role="status">{t?.noHistory ?? "No history yet."}</p>}
      <ul className="divide-y divide-gray-200">
        {page.events.map((event) => (
          <li key={event.id} className="space-y-2 py-3 text-sm">
            <p className="font-medium">{labels[event.type]} {event.month && `· ${event.month}`}</p>
            {t ? <>
              <p>{new Date(event.at).toLocaleString(mobileLanguage === "kn" ? "kn-IN" : "en-GB", { timeZone: calendar.timeZone })}</p>
              {event.type === "confirmation" && event.next?.day29Date && (
                <p>{t.recordedStart} · {datePreview(event.next.day29Date, 1, mobileLanguage)}</p>
              )}
            </> : <>
              <p className="break-words">{new Date(event.at).toLocaleString()} · Administrator {event.uid}</p>
              {event.reason && <p className="whitespace-pre-wrap break-words">{event.reason}</p>}
              <details>
                <summary className="min-h-11 cursor-pointer py-3">Audit details</summary>
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all">{JSON.stringify({ previous: event.previous, next: event.next }, null, 2)}</pre>
              </details>
            </>}
            {canConfigure && event.active && current && current.month.id !== `${calendar.id}:${event.month}` && (
              <form className="space-y-2" onSubmit={(submit) => {
                submit.preventDefault();
                const reason = new FormData(submit.currentTarget).get("reason");
                ask({ title: "Withdraw confirmation?", message: `Withdraw the confirmation for ${event.month} and recalculate subsequent dates.`,
                  confirmLabel: "Withdraw sighting", payload: { action: "correct", calendarId: calendar.id, revision: calendar.revision, month: event.month, reason } });
              }}>
                <label className="block">Correction reason<input name="reason" className={field} disabled={busy} required maxLength={500} /></label>
                <button className={secondary} disabled={busy}>Withdraw confirmation</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {page.nextCursor && <button type="button" className={secondary} disabled={busy} onClick={() => load(page.nextCursor)}>{t?.older ?? "Load older history"}</button>}
    </section>
  );
}

export default function HijriCalendarAdmin() {
  const { user } = useAuth();
  return <HijriCalendarManager user={user} />;
}

export function HijriCalendarManager({ user, mobileLanguage, hideTitle = false, focusAuthority }) {
  const t = mobileCalendarCopy[mobileLanguage];
  const mobile = Boolean(t);
  const [data, setData] = useState(null);
  const [history, setHistory] = useState(null);
  const [editing, setEditing] = useState(null);
  const [setup, setSetup] = useState(false);
  const [question, setQuestion] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [denied, setDenied] = useState(false);
  const [reload, setReload] = useState(0);

  const request = useCallback(async (query = "", payload, signal) => {
    const response = await authenticatedFetch(endpoint + query, {
      method: payload ? "POST" : "GET",
      headers: { "Content-Type": "application/json" },
      body: payload && JSON.stringify(payload),
      signal,
    }, user);
    const body = await response.json().catch(() => null);
    if (mobile && !signal?.aborted && (response.status === 401 || response.status === 403)
      && body?.code !== "email-unverified") {
      setDenied(true);
      setData(null);
      setHistory(null);
      setQuestion(null);
      setNotice("");
    }
    if (!response.ok) {
      const error = new Error(body?.error || "The calendar request failed.");
      error.code = body.code;
      error.status = response.status;
      throw error;
    }
    return body;
  }, [mobile, user]);

  useEffect(() => {
    if (!user || busy || denied) return;
    const controller = new AbortController();
    let timer;
    async function load() {
      try {
        const next = await request("", undefined, controller.signal);
        if (controller.signal.aborted) return;
        setData(next);
        setLoadError("");
        const boundaries = next.authorities.flatMap(({ current }) => current ? [current.nextRolloverAt - current.asOf] : []);
        timer = setTimeout(load, Math.max(100, Math.min(60_000, ...boundaries)));
      } catch (failure) {
        if (!controller.signal.aborted) {
          setLoadError(failure.code === "email-unverified" ? "email-unverified" : failure.message);
          if (mobile) setQuestion(null);
          timer = setTimeout(load, 60_000);
        }
      }
    }
    load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [busy, denied, mobile, reload, request, user]);

  async function refresh() {
    try {
      setData(await request());
      setLoadError("");
    } catch (failure) {
      setLoadError(failure.code === "email-unverified" ? "email-unverified" : failure.message);
    }
  }

  async function loadHistory(id, cursor) {
    const query = new URLSearchParams({ history: id });
    if (cursor) query.set("cursor", cursor);
    const page = await request(`?${query}`);
    setHistory((previous) => ({
      id,
      ...page,
      events: cursor && previous?.id === id ? [...previous.events, ...page.events] : page.events,
    }));
  }

  async function run(task, failType = "historyError") {
    setBusy(true);
    setError("");
    setNotice("");
    try { await task(); }
    catch (failure) {
      setError(mobile ? (failure.status === 409 ? "conflict" : failType) : failure.message);
    }
    finally { setBusy(false); }
  }

  function save(payload) {
    return run(async () => {
      try {
        await request("", payload);
      } catch (failure) {
        if (failure.status !== 401 && failure.status !== 403) await refresh();
        throw failure;
      }
      setNotice(payload.action === "confirm" ? "Moon sighting saved." : "Changes saved.");
      if (payload.action === "configure") {
        setEditing(null);
        if (!payload.calendarId) setSetup(false);
      }
      await refresh();
      if (history) {
        try {
          await loadHistory(history.id);
        } catch (failure) {
          setError(mobile ? "historyError" : failure.message);
        }
      }
    }, "confirmError");
  }

  const selected = data?.authorities.find(({ calendar }) => calendar.id === editing)?.calendar;
  const historyAuthority = data?.authorities.find(({ calendar }) => calendar.id === history?.id);
  const unmapped = !mobile && data && MANUAL_CITIES.filter(({ id }) => !data.cities.some((city) => city.id === id && city.calendarId));

  function switchView(nextSetup) {
    setSetup(nextSetup);
    setEditing(null);
    setHistory(null);
    setError("");
    setNotice("");
  }

  const canConfigure = !mobile && data?.canConfigure;
  const inSetup = setup && canConfigure;
  const showData = !denied && (!mobile || !loadError);
  const historyPanel = historyAuthority && (
    <History authority={historyAuthority} page={history} canConfigure={canConfigure} busy={busy}
      mobileLanguage={mobileLanguage} load={(cursor) => run(() => loadHistory(history.id, cursor))}
      ask={setQuestion} close={() => setHistory(null)} />
  );
  const errorMessage = denied ? t.denied : (loadError === "email-unverified" ? t.verification : (loadError ? (t?.error ?? loadError) : (t?.[error] ?? error)));
  return (
    <div className="min-w-0 space-y-4" aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!hideTitle && <h2 className="text-xl font-semibold">{inSetup ? "Calendar setup" : (t?.title ?? "Moon Sighting")}</h2>}
        {canConfigure && (data.authorities.length > 0 || inSetup) && (
          <button type="button" className={secondary} disabled={busy} onClick={() => switchView(!inSetup)}>
            {inSetup ? "Back to moon sighting" : "Calendar setup"}
          </button>
        )}
      </div>
      {errorMessage && <p role="alert" className="break-words text-sm text-red-800">{errorMessage}</p>}
      {mobile && !denied && loadError && (
        <button type="button" className={secondary} disabled={busy} onClick={() => {
          setLoadError("");
          setError("");
          setData(null);
          setReload((value) => value + 1);
        }}>{t.retry}</button>
      )}
      {!denied && notice && <p role="status" className="text-sm text-green-800">{t?.saved ?? notice}</p>}
      {showData && !data && !loadError && <p role="status">{t?.loading ?? "Loading calendar authorities…"}</p>}
      {showData && data && !inSetup && <>
        {data.authorities.length === 0 && (
          <div className={panel}>
            <p role="status">{t?.empty ?? "Setup required · No verified calendar authorities are configured."}</p>
            {canConfigure && <button type="button" className={primary} disabled={busy} onClick={() => {
              switchView(true);
              setEditing("");
            }}>Set up a calendar</button>}
          </div>
        )}
        {!mobile && data.authorities.length > 0 && unmapped.length > 0 && (
          <details className="text-sm text-slate-700">
            <summary className="min-h-11 cursor-pointer py-3">Cities awaiting setup</summary>
            <p>{unmapped.map(({ city }) => city).join(", ")}</p>
          </details>
        )}
        {data.authorities.map((authority) => (
          <MoonSightingCard key={authority.calendar.id} authority={authority} busy={busy} ask={setQuestion}
            focused={focusAuthority === authority.calendar.id}
            cities={data.cities.filter(({ calendarId }) => calendarId === authority.calendar.id)}
            mobileLanguage={mobileLanguage} showHistory={() => run(() => loadHistory(authority.calendar.id))}>
            {mobile && history?.id === authority.calendar.id && historyPanel}
          </MoonSightingCard>
        ))}
        {!mobile && historyPanel}
      </>}
      {inSetup && <>
        {unmapped.length > 0 && <p className="text-sm">Cities awaiting setup · {unmapped.map(({ city }) => city).join(", ")}</p>}
        {editing === null && <>
          {data.authorities.map(({ calendar }) => (
            <section key={calendar.id} className={`${panel} flex flex-wrap items-center justify-between gap-2 space-y-0`}>
              <h3 className="min-w-0 break-words font-semibold">{calendar.authorityName}</h3>
              <button type="button" className={secondary} disabled={busy} onClick={() => setEditing(calendar.id)}>Edit authority</button>
            </section>
          ))}
          <button type="button" className={primary} disabled={busy} onClick={() => setEditing("")}>Add authority</button>
          {data.authorities.length > 0 && <CityMappings data={data} busy={busy} ask={setQuestion} />}
        </>}
        {editing !== null && <AuthorityForm key={`${editing}:${selected?.revision}`} selected={selected} cities={data.cities} busy={busy}
          ask={setQuestion} close={() => setEditing(null)} />}
      </>}
      {showData && question && <ConfirmationDialog question={question} cancelLabel={t?.cancel} onCancel={() => setQuestion(null)} onConfirm={() => {
        setQuestion(null);
        save(question.payload);
      }} />}
    </div>
  );
}
