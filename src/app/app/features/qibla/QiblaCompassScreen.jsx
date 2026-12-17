"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, LocateFixed } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import { bearingToKaaba, shortestAngle, smoothHeading } from "../prayer/prayerLogic";
import { magvar } from "magvar";
import { advanceAlignment, createAlignmentState } from "./qiblaAlignment";

const copy = {
  en: { title: "Qibla Compass", instruction: "Keep your phone flat and face the direction marker towards the Qibla.", guide: "Rotate gently until the marker points to the Kaaba.", approaching: "You are close to the Qibla", aligned: "Aligned with the Qibla", start: "Start compass", starting: "Starting compass…", unsupported: "A compass sensor is not available on this device.", permission: "Allow compass access to find the Qibla direction.", calibration: "Move your phone in a figure eight to calibrate the compass.", tilt: "Keep the phone flat and facing upwards.", waiting: "Waiting for a reliable compass reading…", back: "Back to home", north: "N", accuracy: "Compass accuracy is low. Calibrate and try again.", bearing: "Bearing" },
  kn: { title: "ಕಿಬ್ಲಾ ದಿಕ್ಸೂಚಿ", instruction: "ಫೋನ್ ಅನ್ನು ಸಮತಟ್ಟಾಗಿ ಇರಿಸಿ ಮತ್ತು ದಿಕ್ಕು ಗುರುತನ್ನು ಕಿಬ್ಲಾ ಕಡೆಗೆ ತಿರುಗಿಸಿ.", guide: "ಗುರುತು ಕಅಬಾ ಕಡೆಗೆ ತೋರಿಸುವವರೆಗೆ ನಿಧಾನವಾಗಿ ತಿರುಗಿಸಿ.", approaching: "ನೀವು ಕಿಬ್ಲಾ ದಿಕ್ಕಿಗೆ ಸಮೀಪದಲ್ಲಿದ್ದೀರಿ", aligned: "ಕಿಬ್ಲಾ ದಿಕ್ಕಿಗೆ ಸರಿಹೊಂದಿದೆ", start: "ದಿಕ್ಸೂಚಿ ಪ್ರಾರಂಭಿಸಿ", starting: "ದಿಕ್ಸೂಚಿ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ…", unsupported: "ಈ ಸಾಧನದಲ್ಲಿ ದಿಕ್ಸೂಚಿ ಸೆನ್ಸರ್ ಲಭ್ಯವಿಲ್ಲ.", permission: "ಕಿಬ್ಲಾ ದಿಕ್ಕು ಕಂಡುಹಿಡಿಯಲು ದಿಕ್ಸೂಚಿ ಅನುಮತಿ ನೀಡಿ.", calibration: "ದಿಕ್ಸೂಚಿ ಸರಿಪಡಿಸಲು ಫೋನ್ ಅನ್ನು 8 ಆಕಾರದಲ್ಲಿ ಚಲಿಸಿ.", tilt: "ಫೋನ್ ಅನ್ನು ಸಮತಟ್ಟಾಗಿ, ಪರದೆ ಮೇಲ್ಮುಖವಾಗಿ ಇರಿಸಿ.", waiting: "ವಿಶ್ವಾಸಾರ್ಹ ದಿಕ್ಸೂಚಿ ಓದುವಿಕೆಗಾಗಿ ಕಾಯುತ್ತಿದೆ…", back: "ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ", north: "ಉ", accuracy: "ದಿಕ್ಸೂಚಿಯ ನಿಖರತೆ ಕಡಿಮೆಯಾಗಿದೆ. ಸರಿಪಡಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", bearing: "ದಿಕ್ಕು" },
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
  const [alignment, setAlignment] = useState(createAlignmentState);
  const readingRef = useRef(null);
  const sampleCountRef = useRef(0);
  const handlesRef = useRef([]);
  const sensorTimeoutRef = useRef(null);
  const alignmentRef = useRef(createAlignmentState());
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

  useEffect(() => () => { clearTimeout(sensorTimeoutRef.current); void stopSensors(); }, [stopSensors]);

  async function startCompass() {
    setStarting(true); setMessage(""); setReading(null); readingRef.current = null; sampleCountRef.current = 0;
    alignmentRef.current = createAlignmentState(); setAlignment(alignmentRef.current);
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
  useEffect(() => {
    const result = advanceAlignment(alignmentRef.current, reliable ? remainingAngle : null, Date.now());
    alignmentRef.current = result.state;
    setAlignment(result.state);
    if (result.events.length) {
      void import("@capacitor/haptics").then(({ Haptics, ImpactStyle }) => Promise.all(result.events.map((event) => Haptics.impact({ style: event === "confirm" ? ImpactStyle.Heavy : ImpactStyle.Medium })))).catch(() => {});
    }
  }, [remainingAngle, reliable]);

  const aligned = alignment.phase === "aligned";

  return <main className="min-h-[calc(100dvh-205px)] w-full px-4 pb-8 pt-4 text-[#142C54]">
    <div className="flex items-center gap-3"><Link href="/app" aria-label={t.back} className="rounded-full border border-white/50 bg-white/90 p-2 text-[#104B84] shadow-sm"><ArrowLeft size={19}/></Link><div><h1 className="font-serif text-2xl font-bold text-white">{t.title}</h1><p className="text-xs text-white/85">{location.city}</p></div></div>
    <section className={`relative mt-5 overflow-hidden rounded-[28px] border px-5 pb-6 pt-6 text-center shadow-[0_10px_26px_rgba(20,44,84,0.14)] transition-colors duration-500 ${aligned ? "border-[#8BCBAC] bg-[#F3FBF6]" : "border-[#E4E8ED] bg-white"}`}>
      <p className="font-serif text-[17px] font-semibold leading-6 text-[#104B84]">{t.instruction}</p><p className="mt-1 text-sm text-[#42566C]">{t.guide}</p>
      <div className={`relative mx-auto mt-5 aspect-square w-full max-w-[330px] rounded-full border p-2 transition-colors duration-500 ${aligned ? "border-[#54A873] bg-[#E8F5ED]" : "border-[#C8D9E5] bg-[radial-gradient(circle,#FFFFFF_0%,#F4F8FB_70%,#EAF2F8_100%)]"}`}>
        <div className="relative h-full w-full rounded-full border-[3px] border-[#2677AE] bg-white shadow-[0_4px_14px_rgba(24,77,121,.14)]">
          <div className="absolute inset-[12%] rounded-full border border-dashed border-[#B5C9D7]"/>
          <span className="absolute left-1/2 top-[5%] -translate-x-1/2 font-bold text-[#142C54]">{t.north}</span>
          {remainingAngle != null && <div className="absolute inset-0 transition-transform duration-300 ease-out" style={{ transform: `rotate(${remainingAngle}deg)` }}><div className="absolute left-1/2 top-[8%] -translate-x-1/2"><svg viewBox="0 0 72 96" className={`h-[126px] w-[94px] drop-shadow-md transition-colors duration-500 ${aligned ? "text-[#218656]" : "text-[#1763A0]"}`} role="img" aria-label="Kaaba direction marker"><path d="M10 25 36 12 62 25 36 38Z" fill="currentColor"/><path d="M10 25v39l26 15V38Z" fill="#D7A94B"/><path d="M62 25v39L36 79V38Z" fill="#B6832E"/><path d="M10 25 36 38 62 25" fill="none" stroke="#fff" strokeWidth="3"/><path d="M18 29h36v7H18z" fill="#fff" opacity=".9"/></svg></div></div>}
        </div>
      </div>
      <div className={`mt-5 min-h-12 rounded-2xl px-4 py-3 transition-colors duration-500 ${aligned ? "bg-[#DDF2E5] text-[#218656]" : "bg-[#F5F8FB] text-[#52657A]"}`}><strong className="block font-serif text-lg" aria-live="polite">{aligned ? t.aligned : alignment.phase === "approaching" ? t.approaching : !started ? t.calibration : accuracy != null && accuracy < 2 ? t.accuracy : !flat && reading ? t.tilt : !reliable ? t.waiting : t.guide}</strong>{remainingAngle != null && <span className="mt-1 block text-xs">{t.bearing}: {Math.round(bearing)}° · {Math.round(Math.abs(remainingAngle))}°</span>}</div>
      {message && <p role="status" className="mt-2 text-sm text-[#9B3D32]">{message}</p>}
      {!started ? <button type="button" onClick={startCompass} disabled={starting} className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#0C5598] px-6 text-sm font-semibold text-white shadow-md disabled:opacity-70"><LocateFixed size={18}/>{starting ? t.starting : t.start}</button> : <p className="mt-4 text-xs text-[#758396]">{reading ? t.bearing + ` ${Math.round(reading.heading)}°` : t.waiting}</p>}
    </section>
  </main>;
}
