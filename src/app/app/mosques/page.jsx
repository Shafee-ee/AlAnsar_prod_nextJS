"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowLeft, ExternalLink, MapPinned, LocateFixed, RefreshCw } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { useAppLanguage } from "../AppLanguageContext";
import { googleMapsDirectionsUrl, mosqueLocationErrorKind, mosqueRefreshAllowed, sortMosquesByDistance } from "../../../lib/mosqueDiscovery.js";

const copy = {
  en: {
    title: "Nearby Mosques", back: "Back to home", intro: "Find mosques near your current location.",
    find: "Find mosques near me", refresh: "Refresh", loading: "Finding nearby mosques…", empty: "No nearby mosques were found.",
    permission: "Location access was not granted. Allow location access in your device settings, then try again.",
    location: "Your location is unavailable. Check location services and try again.",
    provider: "Mosque search is temporarily unavailable. You can search in Google Maps instead.",
    monthly: "Mosque search has reached its monthly request limit. Try Google Maps instead.",
    rate: "Please wait a moment before refreshing.", maps: "Open Google Maps", directions: "Get directions",
    approx: "Approx. straight-line distance", distance: (meters) => meters < 1000 ? `${Math.max(50, Math.round(meters / 50) * 50)} m` : `${(meters / 1000).toFixed(1)} km`, attribution: "Google Maps",
  },
  kn: {
    title: "ಹತ್ತಿರದ ಮಸೀದಿಗಳು", back: "ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ", intro: "ನಿಮ್ಮ ಪ್ರಸ್ತುತ ಸ್ಥಳದ ಹತ್ತಿರದ ಮಸೀದಿಗಳನ್ನು ಹುಡುಕಿ.",
    find: "ನನ್ನ ಹತ್ತಿರದ ಮಸೀದಿಗಳನ್ನು ಹುಡುಕಿ", refresh: "ಮತ್ತೆ ಹುಡುಕಿ", loading: "ಹತ್ತಿರದ ಮಸೀದಿಗಳನ್ನು ಹುಡುಕಲಾಗುತ್ತಿದೆ…", empty: "ಹತ್ತಿರದಲ್ಲಿ ಮಸೀದಿಗಳು ಕಂಡುಬಂದಿಲ್ಲ.",
    permission: "ಸ್ಥಳ ಅನುಮತಿ ನೀಡಲಾಗಿಲ್ಲ. ಸಾಧನದ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಸ್ಥಳ ಅನುಮತಿ ನೀಡಿ, ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    location: "ನಿಮ್ಮ ಸ್ಥಳ ಲಭ್ಯವಿಲ್ಲ. ಸ್ಥಳ ಸೇವೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    provider: "ಮಸೀದಿ ಹುಡುಕಾಟ ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ. ಬದಲಿಗೆ Google Maps ನಲ್ಲಿ ಹುಡುಕಿ.",
    monthly: "ಈ ತಿಂಗಳ ಮಸೀದಿ ಹುಡುಕಾಟ ಮಿತಿ ತಲುಪಿದೆ. ಬದಲಿಗೆ Google Maps ಬಳಸಿ.",
    rate: "ಮತ್ತೆ ಹುಡುಕುವ ಮೊದಲು ಸ್ವಲ್ಪ ಕಾಯಿರಿ.", maps: "Google Maps ತೆರೆಯಿರಿ", directions: "ದಾರಿ ಪಡೆಯಿರಿ",
    approx: "ಅಂದಾಜು ನೇರ ದೂರ", distance: (meters) => meters < 1000 ? `${Math.max(50, Math.round(meters / 50) * 50)} ಮೀ.` : `${(meters / 1000).toFixed(1)} ಕಿ.ಮೀ.`, attribution: "Google Maps",
  },
};

function mapFallbackUrl() {
  return "https://www.google.com/maps/search/?api=1&query=mosque";
}

async function readPhysicalPosition() {
  if (Capacitor.isNativePlatform()) {
    const { Geolocation } = await import("@capacitor/geolocation");
    let permission = await Geolocation.checkPermissions();
    if (permission.location !== "granted" && permission.coarseLocation !== "granted") permission = await Geolocation.requestPermissions();
    if (permission.location !== "granted" && permission.coarseLocation !== "granted") {
      const error = new Error("permission_denied"); error.kind = "permission"; throw error;
    }
    const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 30_000 });
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  }
  if (!navigator.geolocation) throw new Error("location_unavailable");
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
    (error) => {
      const failure = new Error(error.message || "location_unavailable");
      failure.kind = error.code === error.PERMISSION_DENIED ? "permission" : "location";
      reject(failure);
    },
    { enableHighAccuracy: false, timeout: 15_000, maximumAge: 30_000 },
  ));
}

export default function NearbyMosquesPage() {
  const { language } = useAppLanguage();
  const t = copy[language] || copy.en;
  const [mosques, setMosques] = useState([]);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busyRef = useRef(false);
  const lastSearchRef = useRef(0);

  async function search() {
    const gate = mosqueRefreshAllowed({ now: Date.now(), lastStartedAt: lastSearchRef.current, busy: busyRef.current });
    if (!gate.allowed && gate.reason === "busy") return;
    if (!gate.allowed) { setNotice(t.rate); return; }
    busyRef.current = true;
    lastSearchRef.current = Date.now();
    setStatus("loading"); setError(""); setNotice("");
    try {
      const location = await readPhysicalPosition();
      const response = await fetch("/api/mosques/nearby", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...location, language: language === "kn" ? "kn" : "en" }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = payload.error === "monthly_limit" ? t.monthly : payload.error === "rate_limited" ? t.rate : t.provider;
        throw Object.assign(new Error(message), { kind: "provider" });
      }
      const sorted = sortMosquesByDistance(Array.isArray(payload.mosques) ? payload.mosques : [], location);
      setMosques(sorted);
      setNotice("");
      setStatus(sorted.length ? "results" : "empty");
    } catch (failure) {
      const kind = mosqueLocationErrorKind(failure);
      const message = kind === "permission" ? t.permission : kind === "location" ? t.location : failure.message || t.provider;
      if (mosques.length) { setNotice(message); setStatus("results"); }
      else { setError(message); setStatus("error"); }
    } finally {
      busyRef.current = false;
    }
  }

  return <main className="fixed inset-0 z-[70] overflow-y-auto bg-[var(--mobile-page)] text-[var(--mobile-text)]" data-testid="nearby-mosques-screen">
    <div className="mx-auto min-h-full w-full max-w-2xl px-4 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[calc(env(safe-area-inset-top)+10px)] sm:px-6">
      <header className="mb-6 flex min-h-12 items-center gap-3">
        <Link href="/app" aria-label={t.back} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[var(--mobile-text)] hover:bg-[var(--mobile-surface-secondary)]"><ArrowLeft size={21} /></Link>
        <h1 className="min-w-0 flex-1 text-center text-lg font-semibold">{t.title}</h1>
        <span className="w-10 shrink-0" aria-hidden="true" />
      </header>
      <p className="mb-5 text-center text-sm text-[var(--mobile-text-muted)]">{t.intro}</p>
      {(status === "idle" || status === "error" || status === "empty") && <button type="button" onClick={search} className="mx-auto flex min-h-12 w-full max-w-sm items-center justify-center gap-2 rounded-xl bg-[var(--mobile-brand)] px-4 py-3 text-sm font-semibold text-[var(--mobile-on-brand)] shadow-[var(--mobile-shadow-card)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
        {status === "idle" ? <LocateFixed size={18} /> : <RefreshCw size={17} />}{status === "idle" ? t.find : t.refresh}
      </button>}
      {status === "loading" && <div role="status" className="mx-auto flex min-h-14 max-w-sm items-center justify-center gap-2 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-4 text-sm text-[var(--mobile-text-muted)]"><RefreshCw size={17} className="animate-spin" />{t.loading}</div>}
      {status === "error" && <section className="mx-auto mt-4 max-w-sm rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-4 text-center" aria-live="polite">
        <p className="text-sm text-[var(--mobile-text)]">{error}</p>
        <a href={mapFallbackUrl()} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[var(--mobile-border)] px-4 text-sm font-semibold text-[var(--mobile-brand)]">{t.maps}<ExternalLink size={15} /></a>
      </section>}
      {status === "empty" && <p role="status" className="mt-5 text-center text-sm text-[var(--mobile-text-muted)]">{t.empty}</p>}
      {status === "results" && <section aria-label={t.title}>
        {notice && <p role="status" className="mb-3 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-3 text-sm">{notice}</p>}
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-xs text-[var(--mobile-text-muted)]">{t.approx}</p>
          <button type="button" onClick={search} aria-label={t.refresh} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-xs font-semibold text-[var(--mobile-brand)]"><RefreshCw size={14} />{t.refresh}</button>
        </div>
        <div className="space-y-2.5">
          {mosques.map((mosque) => <article key={mosque.id} className="flex min-w-0 gap-3 rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-3.5 shadow-[var(--mobile-shadow-card)]">
            <div aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--mobile-surface-secondary)] text-[var(--mobile-brand)]"><MapPinned size={20} /></div>
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-sm font-semibold leading-5">{mosque.name}</h2>
              {mosque.address && <p className="mt-1 break-words text-xs leading-5 text-[var(--mobile-text-muted)]">{mosque.address}</p>}
              <p className="mt-1 text-xs text-[var(--mobile-text-muted)]">{t.distance(mosque.distanceMeters)}</p>
              <a href={googleMapsDirectionsUrl(mosque)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[var(--mobile-brand)] hover:bg-[var(--mobile-surface-secondary)]">{t.directions}<ExternalLink size={14} /></a>
            </div>
          </article>)}
        </div>
        <p className="mt-4 text-center text-[12px] font-medium text-[var(--mobile-text-muted)]" translate="no">{t.attribution}</p>
      </section>}
    </div>
  </main>;
}
