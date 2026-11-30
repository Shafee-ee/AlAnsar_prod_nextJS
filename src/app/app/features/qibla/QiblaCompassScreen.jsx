"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Compass, LocateFixed } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import { bearingToKaaba, shortestAngle, smoothHeading } from "../prayer/prayerLogic";
import { magvar } from "magvar";

const copy = {
  en: { title: "Qibla Compass", instruction: "Place your phone flat, facing upwards.", guide: "Rotate your phone towards the Qibla.", bearing: "Qibla bearing", remaining: "Turn to align", aligned: "Aligned with the Qibla", start: "Start compass", starting: "Starting compass…", unsupported: "A compass sensor is not available on this device.", permission: "Allow compass access to find the Qibla direction.", calibration: "Move your phone in a figure eight to calibrate the compass.", tilt: "Keep the phone flat and facing upwards.", waiting: "Waiting for a reliable compass reading…", back: "Back to home", north: "N", accuracy: "Compass accuracy is low. Calibrate and try again." },
  kn: { title: "ಕಿಬ್ಲಾ ದಿಕ್ಸೂಚಿ", instruction: "ಫೋನ್ ಅನ್ನು ಸಮತಟ್ಟಾಗಿ, ಪರದೆ ಮೇಲ್ಮುಖವಾಗಿ ಇರಿಸಿ.", guide: "ಕಿಬ್ಲಾ ಕಡೆಗೆ ಫೋನ್ ತಿರುಗಿಸಿ.", bearing: "ಕಿಬ್ಲಾ ದಿಕ್ಕು", remaining: "ಹೊಂದಿಸಲು ತಿರುಗಿಸಿ", aligned: "ಕಿಬ್ಲಾ ದಿಕ್ಕಿಗೆ ಸರಿಹೊಂದಿದೆ", start: "ದಿಕ್ಸೂಚಿ ಪ್ರಾರಂಭಿಸಿ", starting: "ದಿಕ್ಸೂಚಿ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ…", unsupported: "ಈ ಸಾಧನದಲ್ಲಿ ದಿಕ್ಸೂಚಿ ಸೆನ್ಸರ್ ಲಭ್ಯವಿಲ್ಲ.", permission: "ಕಿಬ್ಲಾ ದಿಕ್ಕು ಕಂಡುಹಿಡಿಯಲು ದಿಕ್ಸೂಚಿ ಅನುಮತಿ ನೀಡಿ.", calibration: "ದಿಕ್ಸೂಚಿ ಸರಿಪಡಿಸಲು ಫೋನ್ ಅನ್ನು 8 ಆಕಾರದಲ್ಲಿ ಚಲಿಸಿ.", tilt: "ಫೋನ್ ಅನ್ನು ಸಮತಟ್ಟಾಗಿ, ಪರದೆ ಮೇಲ್ಮುಖವಾಗಿ ಇರಿಸಿ.", waiting: "ವಿಶ್ವಾಸಾರ್ಹ ದಿಕ್ಸೂಚಿ ಓದುವಿಕೆಗಾಗಿ ಕಾಯುತ್ತಿದೆ…", back: "ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ", north: "ಉ", accuracy: "ದಿಕ್ಸೂಚಿಯ ನಿಖರತೆ ಕಡಿಮೆಯಾಗಿದೆ. ಸರಿಪಡಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ." },
};
const normalize = (angle) => ((angle % 360) + 360) % 360;
const MAX_SENSOR_AGE_MS = 5000;

export default function QiblaCompassScreen() {
  const { language } = useAppLanguage();
  const t = copy[language];
  const { location } = useAppLocation();
  const bearing = useMemo(() => bearingToKaaba(location.latitude, location.longitude), [location]);
  const [started, setStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [aligned, setAligned] = useState(false);
  const readingRef = useRef(null);
  const sampleCountRef = useRef(0);
  const handlesRef = useRef([]);
  const alignmentTimerRef = useRef(null);
  const alignmentStartedAtRef = useRef(null);
  const sensorTimeoutRef = useRef(null);
  const confirmedRef = useRef(false);
  const sensorRef = useRef(null);
  const nativeRef = useRef(false);

  const consumeHeading = useCallback((value, basis = "true") => {
    if (!Number.isFinite(value)) return;
    const rawTrueNorth = basis === "magnetic" ? value + magvar(location.latitude, location.longitude, 0, new Date()) : value;
    const previous = readingRef.current;
    const filtered = smoothHeading(previous?.heading ?? null, normalize(rawTrueNorth));
    const next = { ...previous, heading: filtered, updatedAt: Date.now() };
    readingRef.current = next;
    sampleCountRef.current += 1;
    setReading(next);
  }, [location.latitude, location.longitude]);

  const consumeTilt = useCallback((event) => {
    if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    const next = { ...(readingRef.current || {}), pitch: event.beta, roll: event.gamma, tiltAt: Date.now() };
    readingRef.current = next;
    setReading(next);
  }, []);

  const handleOrientation = useCallback((event) => {
    consumeTilt(event);
    const screenAngle = Number(window.screen?.orientation?.angle ?? window.orientation ?? 0);
    if (nativeRef.current) return;
    if (Number.isFinite(event.webkitCompassHeading)) consumeHeading(normalize(event.webkitCompassHeading + screenAngle), "magnetic");
    else if (event.absolute === true && Number.isFinite(event.alpha)) consumeHeading(normalize(360 - event.alpha + screenAngle), "true");
  }, [consumeHeading, consumeTilt]);

  const stopSensors = useCallback(async () => {
    window.removeEventListener("deviceorientation", handleOrientation, true);
    window.removeEventListener("deviceorientationabsolute", handleOrientation, true);
    for (const handle of handlesRef.current) { try { await handle.remove(); } catch {} }
    handlesRef.current = [];
    if (nativeRef.current && sensorRef.current) {
      try { await sensorRef.current.stopListening(); } catch {}
      try { await sensorRef.current.unwatchAccuracy(); } catch {}
    }
    nativeRef.current = false;
  }, [handleOrientation]);

  useEffect(() => () => { clearTimeout(alignmentTimerRef.current); clearTimeout(sensorTimeoutRef.current); void stopSensors(); }, [stopSensors]);

  async function startCompass() {
    setStarting(true); setMessage(""); setReading(null); readingRef.current = null; sampleCountRef.current = 0;
    clearTimeout(sensorTimeoutRef.current);
    try {
      if (Capacitor.isNativePlatform()) {
        const compass = await import("@capgo/capacitor-compass");
        const permission = await compass.CapgoCompass.requestPermissions();
        if (permission.compass !== "granted") { setMessage(t.permission); return; }
        nativeRef.current = true; sensorRef.current = compass.CapgoCompass;
        const headingHandle = await compass.CapgoCompass.addListener("headingChange", ({ value }) => consumeHeading(value, Capacitor.getPlatform() === "android" ? "magnetic" : "true"));
        handlesRef.current.push(headingHandle);
        if (Capacitor.getPlatform() === "android") {
          const accuracyHandle = await compass.CapgoCompass.addListener("accuracyChange", ({ accuracy: current }) => setAccuracy(current));
          handlesRef.current.push(accuracyHandle);
          await compass.CapgoCompass.watchAccuracy();
        }
        await compass.CapgoCompass.startListening({ minInterval: 100, minHeadingChange: 1 });
        if (Capacitor.getPlatform() === "android") {
          try { const currentAccuracy = await compass.CapgoCompass.getAccuracy(); setAccuracy(currentAccuracy.accuracy); } catch {}
        }
        const tiltPermission = window.DeviceOrientationEvent?.requestPermission;
        if (typeof tiltPermission === "function") { try { if (await tiltPermission.call(window.DeviceOrientationEvent) !== "granted") setMessage(t.tilt); } catch { setMessage(t.tilt); } }
        window.addEventListener("deviceorientation", handleOrientation, true);
      } else {
        const OrientationEvent = window.DeviceOrientationEvent;
        if (!OrientationEvent) { setMessage(t.unsupported); return; }
        if (typeof OrientationEvent.requestPermission === "function" && await OrientationEvent.requestPermission() !== "granted") { setMessage(t.permission); return; }
        window.addEventListener("deviceorientation", handleOrientation, true);
        window.addEventListener("deviceorientationabsolute", handleOrientation, true);
      }
      setStarted(true);
      sensorTimeoutRef.current = window.setTimeout(() => {
        if (sampleCountRef.current === 0) {
          setMessage(t.unsupported);
          setStarted(false);
          void stopSensors();
        }
      }, 5000);
    } catch (reason) {
      await stopSensors();
      setMessage(reason?.message ? `${t.unsupported} ${reason.message}` : t.unsupported);
    } finally { setStarting(false); }
  }

  const remainingAngle = reading?.heading == null ? null : shortestAngle(reading.heading, bearing);
  const fresh = reading && Date.now() - reading.updatedAt < MAX_SENSOR_AGE_MS && Date.now() - reading.tiltAt < MAX_SENSOR_AGE_MS;
  const flat = reading && Math.abs(reading.pitch) <= 15 && Math.abs(reading.roll) <= 15;
  const accuracyReliable = accuracy == null || accuracy >= 2;
  const reliable = Boolean(started && sampleCountRef.current >= 2 && fresh && flat && accuracyReliable && remainingAngle != null);
  const insideAlignment = reliable && Math.abs(remainingAngle) <= 3;

  useEffect(() => {
    clearTimeout(alignmentTimerRef.current);
    if (insideAlignment) {
      if (alignmentStartedAtRef.current == null) alignmentStartedAtRef.current = Date.now();
      if (confirmedRef.current) setAligned(true);
      if (!confirmedRef.current) alignmentTimerRef.current = window.setTimeout(async () => {
        const current = readingRef.current;
        if (!current || Date.now() - current.updatedAt > MAX_SENSOR_AGE_MS || Date.now() - current.tiltAt > MAX_SENSOR_AGE_MS || Math.abs(current.pitch) > 15 || Math.abs(current.roll) > 15 || Math.abs(shortestAngle(current.heading, bearing)) > 3) return;
        confirmedRef.current = true;
        alignmentStartedAtRef.current = null;
        setAligned(true);
        try {
          const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
          await Haptics.impact({ style: ImpactStyle.Light });
        } catch { /* Haptics are optional on unsupported browsers. */ }
      }, Math.max(0, 500 - (Date.now() - alignmentStartedAtRef.current)));
    } else {
      alignmentStartedAtRef.current = null;
      setAligned(false);
      if (remainingAngle != null && Math.abs(remainingAngle) > 7) confirmedRef.current = false;
    }
    return () => clearTimeout(alignmentTimerRef.current);
  }, [insideAlignment, remainingAngle, reliable]);

  return <main className="min-h-[calc(100dvh-205px)] w-full px-4 pb-8 pt-4 text-[#142C54]">
    <div className="flex items-center gap-3"><Link href="/app" aria-label={t.back} className="rounded-full border border-white/50 bg-white/90 p-2 text-[#104B84] shadow-sm"><ArrowLeft size={19}/></Link><div><h1 className="font-serif text-2xl font-bold text-white">{t.title}</h1><p className="text-xs text-white/85">{location.city}</p></div></div>
    <section className="relative mt-5 overflow-hidden rounded-[24px] border border-[#E4E8ED] bg-white px-5 pb-6 pt-6 text-center shadow-[0_10px_26px_rgba(20,44,84,0.14)]">
      <span className="pointer-events-none absolute right-0 top-0 h-[76px] w-[76px] bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-top bg-no-repeat opacity-45" aria-hidden="true"/>
      <p className="relative z-10 font-serif text-[17px] font-semibold leading-6 text-[#104B84]">{t.instruction}</p><p className="relative z-10 mt-1 text-sm text-[#42566C]">{t.guide}</p>
      <div className="relative mx-auto mt-5 aspect-square w-full max-w-[300px] rounded-full border border-[#C8D9E5] bg-[radial-gradient(circle,#FFFFFF_0%,#F4F8FB_70%,#EAF2F8_100%)] p-3 shadow-inner">
        <div className="relative h-full w-full rounded-full border-[3px] border-[#2677AE] bg-white shadow-[0_4px_14px_rgba(24,77,121,.14)]">
          <div className="absolute inset-[12%] rounded-full border border-dashed border-[#B5C9D7]"/>
          <span className="absolute left-1/2 top-[5%] -translate-x-1/2 font-bold text-[#142C54]">{t.north}</span>
          <Compass className="absolute left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 text-[#9BB1C4]"/>
          {remainingAngle != null && <div className="absolute inset-0 transition-transform duration-200 ease-out" style={{ transform: `rotate(${remainingAngle}deg)` }}><div className="absolute left-1/2 top-[11%] -translate-x-1/2"><svg viewBox="0 0 64 104" className={`h-[120px] w-[74px] drop-shadow-md ${aligned ? "text-[#218656]" : "text-[#1763A0]"}`} aria-hidden="true"><path d="M32 2 58 77 32 65 6 77Z" fill="currentColor"/><path d="M32 2 32 65 6 77Z" fill={aligned ? "#8BCBAC" : "#77B5D5"}/><path d="M32 65 58 77 32 101 6 77Z" fill="#DCE6EC"/></svg></div></div>}
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-[#F5F8FB] px-3 py-3"><span className="block text-[11px] font-semibold uppercase tracking-wide text-[#708094]">{t.bearing}</span><strong className="mt-1 block font-serif text-xl text-[#104B84]">{Math.round(bearing)}°</strong></div><div className={`rounded-xl px-3 py-3 ${aligned ? "bg-[#E8F5ED]" : "bg-[#F5F8FB]"}`}><span className="block text-[11px] font-semibold uppercase tracking-wide text-[#708094]">{t.remaining}</span><strong className={`mt-1 block font-serif text-xl ${aligned ? "text-[#218656]" : "text-[#104B84]"}`}>{remainingAngle == null ? "—" : `${Math.round(Math.abs(remainingAngle))}° ${remainingAngle >= 0 ? "↻" : "↺"}`}</strong></div></div>
      <p className={`mt-4 min-h-5 text-sm font-medium ${aligned ? "text-[#218656]" : "text-[#52657A]"}`} aria-live="polite">{aligned ? t.aligned : !started ? t.calibration : accuracy != null && accuracy < 2 ? t.accuracy : !flat && reading ? t.tilt : !reliable ? t.waiting : t.guide}</p>
      {message && <p role="status" className="mt-2 text-sm text-[#9B3D32]">{message}</p>}
      {!started ? <button type="button" onClick={startCompass} disabled={starting} className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#0C5598] px-6 text-sm font-semibold text-white shadow-md disabled:opacity-70"><LocateFixed size={18}/>{starting ? t.starting : t.start}</button> : <p className="mt-4 text-xs text-[#758396]">{reading ? t.bearing + ` ${Math.round(reading.heading)}°` : t.waiting}</p>}
    </section>
  </main>;
}
