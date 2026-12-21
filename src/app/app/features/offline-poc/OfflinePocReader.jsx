"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  clearOfflinePocStorage,
  hasIndexedDb,
  OFFLINE_POC_DATASET_URL,
  readOfflinePocSnapshot,
  readOfflinePocState,
  validateOfflinePocDataset,
  writeOfflinePocSnapshot,
  writeOfflinePocState,
} from "../../../../lib/offlinePocDataset";

const SW_URL = "/sc002-offline-entry-sw.js";
const SW_SCOPE = "/app";
const SW_CACHE = "sc002-offline-entry-shell-v1";
const LEGACY_SW_SCOPE = "/app/offline-poc";
const LEGACY_SW_CACHE = "sc002-offline-poc-shell-v1";

function initialDiagnostics() {
  return {
    online: typeof navigator === "undefined" ? false : navigator.onLine,
    serviceWorker: "unsupported",
    controlled: false,
    cacheReady: false,
    datasetVersion: "none",
    indexedDb: hasIndexedDb(),
    lastSync: "never",
    source: "unavailable",
  };
}

async function serviceWorkerStatus(registration) {
  if (!registration?.active) return { serviceWorker: "registered", controlled: Boolean(navigator.serviceWorker.controller), cacheReady: false };
  const channel = new MessageChannel();
  const status = new Promise((resolve) => {
    const timeout = window.setTimeout(() => resolve({ cacheReady: false }), 1200);
    channel.port1.onmessage = (event) => {
      window.clearTimeout(timeout);
      resolve({ cacheReady: Boolean(event.data?.cacheReady) });
    };
  });
  registration.active.postMessage({ type: "SC002_ENTRY_STATUS" }, [channel.port2]);
  return { serviceWorker: "active", controlled: Boolean(navigator.serviceWorker.controller), ...(await status) };
}

export default function OfflinePocReader() {
  const [diagnostics, setDiagnostics] = useState(initialDiagnostics);
  const [snapshot, setSnapshot] = useState(null);
  const [state, setState] = useState({ entryId: null, language: "en", background: "paper" });
  const [message, setMessage] = useState("Synthetic offline proof of concept — not religious content.");
  const [busy, setBusy] = useState(false);

  const selectedIndex = useMemo(() => {
    const index = snapshot?.entries.findIndex((entry) => entry.id === state.entryId) ?? -1;
    return index < 0 ? 0 : index;
  }, [snapshot, state.entryId]);
  const selected = snapshot?.entries[selectedIndex] || null;

  const refreshDiagnostics = useCallback(async (registration = null) => {
    const activeRegistration = registration || ("serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration(SW_SCOPE) : null);
    const sw = "serviceWorker" in navigator
      ? await serviceWorkerStatus(activeRegistration)
      : { serviceWorker: "unsupported", controlled: false, cacheReady: false };
    setDiagnostics((current) => ({ ...current, online: navigator.onLine, indexedDb: hasIndexedDb(), ...sw }));
  }, []);

  const loadLocal = useCallback(async () => {
    if (!hasIndexedDb()) return;
    try {
      const [localSnapshot, localState] = await Promise.all([readOfflinePocSnapshot(), readOfflinePocState()]);
      if (localSnapshot) {
        setSnapshot(localSnapshot);
        setDiagnostics((current) => ({ ...current, datasetVersion: localSnapshot.contentVersion, lastSync: localSnapshot.syncedAt || "unknown", source: "IndexedDB local snapshot" }));
      }
      if (localState) setState((current) => ({ ...current, ...localState }));
    } catch (error) {
      setMessage(`Local storage unavailable: ${error.message}`);
    }
  }, []);

  const synchronize = useCallback(async () => {
    if (!navigator.onLine) {
      setMessage("Offline: using the last valid local snapshot.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(OFFLINE_POC_DATASET_URL, { cache: "no-store" });
      if (!response.ok) throw new Error(`Synthetic dataset request failed (${response.status})`);
      const dataset = validateOfflinePocDataset(await response.json());
      const syncedAt = new Date().toISOString();
      await writeOfflinePocSnapshot(dataset, syncedAt);
      setSnapshot({ ...dataset, syncedAt });
      setDiagnostics((current) => ({ ...current, datasetVersion: dataset.contentVersion, lastSync: syncedAt, source: "Network download → IndexedDB" }));
      setMessage("Synthetic dataset synchronized successfully.");
    } catch (error) {
      setMessage(`Synchronization failed: ${error.message}`);
      await loadLocal();
    } finally {
      setBusy(false);
      await refreshDiagnostics();
    }
  }, [loadLocal, refreshDiagnostics]);

  useEffect(() => {
    let disposed = false;
    async function start() {
      await loadLocal();
      if ("serviceWorker" in navigator) {
        try {
          const registration = await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
          const legacy = await navigator.serviceWorker.getRegistration(LEGACY_SW_SCOPE);
          if (legacy && legacy.scope !== registration?.scope) await legacy.unregister();
          if (!disposed) await refreshDiagnostics(registration);
          if (registration.waiting) registration.waiting.postMessage({ type: "SKIP_WAITING" });
        } catch (error) {
          setDiagnostics((current) => ({ ...current, serviceWorker: "registration failed" }));
          setMessage(`Service worker registration failed: ${error.message}`);
        }
      }
      if (!disposed) await synchronize();
    }
    void start();
    const online = () => { setDiagnostics((current) => ({ ...current, online: true })); void synchronize(); };
    const offline = () => setDiagnostics((current) => ({ ...current, online: false }));
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      disposed = true;
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, [loadLocal, refreshDiagnostics, synchronize]);

  const selectedId = selected?.id;
  useEffect(() => {
    if (!selectedId || state.entryId === selectedId) return;
    const nextState = { ...state, entryId: selectedId };
    setState(nextState);
    void writeOfflinePocState(nextState).catch(() => {});
  }, [selectedId, state]);

  async function updateState(changes) {
    const nextState = { ...state, ...changes };
    setState(nextState);
    await writeOfflinePocState(nextState).catch(() => {});
  }

  async function removeLocalData() {
    setBusy(true);
    await clearOfflinePocStorage().catch((error) => setMessage(`Local data removal failed: ${error.message}`));
    const registration = await navigator.serviceWorker?.getRegistration(SW_SCOPE);
    await registration?.unregister();
    await window.caches?.delete(SW_CACHE);
    const legacy = await navigator.serviceWorker?.getRegistration(LEGACY_SW_SCOPE);
    await legacy?.unregister();
    await window.caches?.delete(LEGACY_SW_CACHE);
    setSnapshot(null);
    setState({ entryId: null, language: "en", background: "paper" });
    setDiagnostics((current) => ({ ...current, datasetVersion: "none", lastSync: "never", source: "unavailable" }));
    setDiagnostics((current) => ({ ...current, serviceWorker: "removed", controlled: false, cacheReady: false }));
    setMessage("POC IndexedDB data, cache and service worker removed. Reconnect and reload to restore them.");
    setBusy(false);
  }

  async function updateServiceWorker() {
    const registration = await navigator.serviceWorker?.getRegistration(SW_SCOPE);
    await registration?.update();
    setMessage("Service-worker update check completed.");
    await refreshDiagnostics(registration);
  }

  const isPaper = state.background === "paper";
  return <main className={`min-h-screen p-4 text-slate-900 ${isPaper ? "bg-[#f8f3e8]" : "bg-slate-950 text-slate-100"}`}>
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--mobile-interactive)]">SC-002 Stage 3B</p>
        <h1 className="mt-2 text-2xl font-bold">Offline reader proof of concept</h1>
        <p className="mt-2 text-sm">Synthetic test content only. This isolated route is not part of normal production navigation.</p>
        <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">{message}</p>
      </header>

      <section aria-labelledby="diagnostics-heading" className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
        <h2 id="diagnostics-heading" className="text-lg font-bold">Diagnostics</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {Object.entries({
            "Connectivity": diagnostics.online ? "Online" : "Offline",
            "Service worker": `${diagnostics.serviceWorker}${diagnostics.controlled ? " / controlling" : " / not controlling"}`,
            "Cache readiness": diagnostics.cacheReady ? "Ready" : "Not ready",
            "Local dataset": diagnostics.datasetVersion,
            "IndexedDB": diagnostics.indexedDb ? "Available" : "Unavailable",
            "Last synchronization": diagnostics.lastSync,
            "Content source": diagnostics.source,
          }).map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><dt className="font-semibold text-slate-600">{label}</dt><dd className="mt-1 break-words">{value}</dd></div>)}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void synchronize()} className="min-h-11 rounded-lg bg-[var(--mobile-interactive)] px-4 py-2 text-sm font-semibold text-[var(--mobile-on-brand)] disabled:opacity-50">Synchronize</button>
          <button type="button" disabled={busy} onClick={() => void updateServiceWorker()} className="min-h-11 rounded-lg border border-slate-400 px-4 py-2 text-sm font-semibold">Check service-worker update</button>
          <button type="button" disabled={busy} onClick={() => void removeLocalData()} className="min-h-11 rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700">Remove local POC data</button>
        </div>
      </section>

      <section aria-labelledby="reader-heading" className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 id="reader-heading" className="text-lg font-bold">Synthetic local reader</h2><p className="text-sm text-slate-600">{selected ? `${selectedIndex + 1} of ${snapshot.entries.length}` : "No local dataset"}</p></div>
          <div className="flex gap-2">
            <label className="text-sm font-semibold">Language <select aria-label="POC language" value={state.language} onChange={(event) => void updateState({ language: event.target.value })} className="ml-1 min-h-11 rounded border px-2"><option value="en">English</option><option value="kn">ಕನ್ನಡ</option></select></label>
            <label className="text-sm font-semibold">Background <select aria-label="POC background" value={state.background} onChange={(event) => void updateState({ background: event.target.value })} className="ml-1 min-h-11 rounded border px-2"><option value="paper">Paper</option><option value="dark">Dark</option></select></label>
          </div>
        </div>
        {selected ? <article className="mt-5 rounded-xl border border-slate-200 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{selected.category}</p>
          <h3 className="mt-2 text-xl font-bold">{state.language === "kn" ? selected.headingKn : selected.headingEn}</h3>
          <p dir="rtl" lang="ar" className="mt-5 text-right text-2xl leading-loose">{selected.rtlText}</p>
          <p className="mt-5 whitespace-pre-wrap text-base leading-7">{selected.syntheticText}</p>
          <div className="mt-5 flex justify-between gap-2"><button type="button" disabled={selectedIndex === 0} onClick={() => void updateState({ entryId: snapshot.entries[selectedIndex - 1].id })} className="min-h-11 rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-40">Previous</button><button type="button" disabled={selectedIndex === snapshot.entries.length - 1} onClick={() => void updateState({ entryId: snapshot.entries[selectedIndex + 1].id })} className="min-h-11 rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-40">Next</button></div>
        </article> : <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm">Synchronize once online to download the synthetic dataset. The reader has no network fallback.</p>}
      </section>
    </div>
  </main>;
}
