"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronRight, ExternalLink, LocateFixed, MapPinned, RefreshCw, X } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import { bearingToKaaba, shortestAngle, smoothHeading } from "../prayer/prayerLogic";
import { magvar } from "magvar";
import { createAlignmentController, createAlignmentState } from "./qiblaAlignment";
import { createQiblaHaptics } from "./qiblaHaptics";
import { bindQiblaLifecycle } from "./qiblaLifecycle";
import { QIBLA_ORBIT, qiblaOrbitPoint } from "./qiblaVisuals";
import { googleMapsDirectionsUrl, mosqueLocationErrorKind, mosqueRefreshAllowed, rememberRecentMosqueResults } from "@/lib/mosqueDiscovery.js";
import { formatMosqueDistance, googleMapsMosqueSearchUrl, searchNearbyMosques } from "../mosques/mosqueSearchClient.js";

const copy = {
  en: { title: "Qibla", find: "Find your Qibla", facing: "Facing the Qibla.", connect: "Connect the pointer to the Kaaba.", direction: "Turn", left: "left", right: "right", start: "Start compass", starting: "Starting compass…", unsupported: "A compass sensor is not available on this device.", permission: "Allow compass access to find the Qibla direction.", calibration: "Move your phone in a figure eight to calibrate the compass.", tilt: "Keep your phone flat and facing upwards.", waiting: "Waiting for a reliable compass reading…", back: "Back to home", north: "N", east: "E", south: "S", west: "W", accuracy: "Compass accuracy is low. Calibrate and try again.", bearing: "Qibla bearing", heading: "Heading", mosques: "Find nearest mosques", sheetTitle: "Nearby mosques", directions: "Directions", viewAll: "View all nearby mosques", loadingMosques: "Finding nearby mosques…", emptyMosques: "No nearby mosques were found.", permissionMosques: "Location access was not granted. Allow it in device settings, then try again.", locationMosques: "Your location is unavailable. Check location services and try again.", providerMosques: "Mosque search is temporarily unavailable. You can search in Google Maps instead.", monthlyMosques: "Mosque search has reached its monthly request limit. Try Google Maps instead.", rateMosques: "Please wait a moment before refreshing.", maps: "Open Google Maps", approx: "Approx. straight-line distance", attribution: "Google Maps", closeMosques: "Close nearby mosques" },
  kn: { title: "ಕಿಬ್ಲಾ", find: "ಕಿಬ್ಲಾ ದಿಕ್ಕನ್ನು ಕಂಡುಕೊಳ್ಳಿ", facing: "ಕಿಬ್ಲಾ ದಿಕ್ಕಿಗೆ ಮುಖಮಾಡಿದ್ದೀರಿ.", connect: "ಸೂಚಕವನ್ನು ಕಅಬಾಕ್ಕೆ ಹೊಂದಿಸಿ.", direction: "ತಿರುಗಿಸಿ", left: "ಎಡಕ್ಕೆ", right: "ಬಲಕ್ಕೆ", start: "ದಿಕ್ಸೂಚಿ ಪ್ರಾರಂಭಿಸಿ", starting: "ದಿಕ್ಸೂಚಿ ಪ್ರಾರಂಭವಾಗುತ್ತಿದೆ…", unsupported: "ಈ ಸಾಧನದಲ್ಲಿ ದಿಕ್ಸೂಚಿ ಸೆನ್ಸರ್ ಲಭ್ಯವಿಲ್ಲ.", permission: "ಕಿಬ್ಲಾ ದಿಕ್ಕು ಕಂಡುಹಿಡಿಯಲು ದಿಕ್ಸೂಚಿ ಅನುಮತಿ ನೀಡಿ.", calibration: "ದಿಕ್ಸೂಚಿ ಸರಿಪಡಿಸಲು ಫೋನ್ ಅನ್ನು 8 ಆಕಾರದಲ್ಲಿ ಚಲಿಸಿ.", tilt: "ಫೋನ್ ಅನ್ನು ಸಮತಟ್ಟಾಗಿ, ಪರದೆ ಮೇಲ್ಮುಖವಾಗಿ ಇರಿಸಿ.", waiting: "ವಿಶ್ವಾಸಾರ್ಹ ದಿಕ್ಸೂಚಿ ಓದುವಿಕೆಗಾಗಿ ಕಾಯುತ್ತಿದೆ…", back: "ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ", north: "ಉ", east: "ಪೂ", south: "ದ", west: "ಪ", accuracy: "ದಿಕ್ಸೂಚಿಯ ನಿಖರತೆ ಕಡಿಮೆಯಾಗಿದೆ. ಸರಿಪಡಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", bearing: "ಕಿಬ್ಲಾ ದಿಕ್ಕು", heading: "ಫೋನ್ ದಿಕ್ಕು", mosques: "ಹತ್ತಿರದ ಮಸೀದಿಗಳನ್ನು ಹುಡುಕಿ", sheetTitle: "ಹತ್ತಿರದ ಮಸೀದಿಗಳು", directions: "ದಾರಿ ಪಡೆಯಿರಿ", viewAll: "ಹತ್ತಿರದ ಎಲ್ಲಾ ಮಸೀದಿಗಳನ್ನು ನೋಡಿ", loadingMosques: "ಹತ್ತಿರದ ಮಸೀದಿಗಳನ್ನು ಹುಡುಕಲಾಗುತ್ತಿದೆ…", emptyMosques: "ಹತ್ತಿರದಲ್ಲಿ ಮಸೀದಿಗಳು ಕಂಡುಬಂದಿಲ್ಲ.", permissionMosques: "ಸ್ಥಳ ಅನುಮತಿ ನೀಡಲಾಗಿಲ್ಲ. ಸಾಧನದ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅನುಮತಿ ನೀಡಿ, ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", locationMosques: "ನಿಮ್ಮ ಸ್ಥಳ ಲಭ್ಯವಿಲ್ಲ. ಸ್ಥಳ ಸೇವೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", providerMosques: "ಮಸೀದಿ ಹುಡುಕಾಟ ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ. ಬದಲಿಗೆ Google Maps ನಲ್ಲಿ ಹುಡುಕಿ.", monthlyMosques: "ಈ ತಿಂಗಳ ಮಸೀದಿ ಹುಡುಕಾಟ ಮಿತಿ ತಲುಪಿದೆ. ಬದಲಿಗೆ Google Maps ಬಳಸಿ.", rateMosques: "ಮತ್ತೆ ಹುಡುಕುವ ಮೊದಲು ಸ್ವಲ್ಪ ಕಾಯಿರಿ.", maps: "Google Maps ತೆರೆಯಿರಿ", approx: "ಅಂದಾಜು ನೇರ ದೂರ", attribution: "Google Maps", closeMosques: "ಹತ್ತಿರದ ಮಸೀದಿಗಳನ್ನು ಮುಚ್ಚಿ" },
};
const normalize = (angle) => ((angle % 360) + 360) % 360;
const MAX_SENSOR_AGE_MS = 5000;

function CompassGraphic({ language, hasHeading, t, dialRef, labelsRef, kaabaRef, needleRef }) {
  const ticks = Array.from({ length: 72 }, (_, i) => {
    const major = i % 6 === 0;
    return <line key={i} x1="150" y1="34" x2="150" y2={major ? "43" : "38"} stroke="var(--qibla-text-muted)" strokeWidth={major ? 1 : 0.5} transform={`rotate(${i * 5} 150 150)`} />;
  });
  const labels = [["N", "north", 150, 54], ["E", "east", 246, 150], ["S", "south", 150, 246], ["W", "west", 54, 150]];
  return <svg viewBox="0 0 300 300" className="block h-full w-full overflow-visible" role="img" aria-label={language === "kn" ? "ಕಿಬ್ಲಾ ದಿಕ್ಕಿನ ದಿಕ್ಸೂಚಿ" : "Qibla direction compass"}>
    <circle cx="150" cy="150" r="120" fill="var(--qibla-dial)" stroke="var(--qibla-border)" strokeWidth="0.8" />
    <g ref={dialRef} transform="rotate(0 150 150)">
      {ticks}
    </g>
    <line className="qibla-aim-line qibla-aim-dashed" x1="150" y1="68" x2="150" y2={150 - QIBLA_ORBIT.radius} />
    <line className="qibla-aim-line qibla-aim-solid" x1="150" y1="68" x2="150" y2={150 - QIBLA_ORBIT.radius} />
    <g ref={needleRef}>
      <path className="qibla-arrow" d="M150 68L178 160L150 143L122 160Z" fill="var(--qibla-needle-primary)" />
    </g>
    <g ref={kaabaRef} className="qibla-kaaba" visibility={hasHeading ? "visible" : "hidden"} transform={`translate(150 ${150 - QIBLA_ORBIT.radius}) scale(${QIBLA_ORBIT.markerScale})`}>
      <path d="M-11 -8L0 -13L11 -8V10L0 15L-11 10Z" fill="#17191C" stroke="#C5A86C" strokeWidth="0.8" />
      <path d="M-11 -2L0 3L11 -2" stroke="#D9BD7D" strokeWidth="3.5" fill="none" />
      <path d="M0 4V15" stroke="#80745C" strokeWidth="0.8" />
    </g>
    <g ref={labelsRef} transform="rotate(0 150 150)">
      {labels.map(([, key, x, y]) => <text key={key} data-upright-label="true" transform={`rotate(0 ${x} ${y})`} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fill="var(--qibla-text)" fontSize="11" fontWeight="600">{t[key]}</text>)}
    </g>
  </svg>;
}

const MemoCompassGraphic = memo(CompassGraphic);

export default function QiblaCompassScreen() {
  const { language } = useAppLanguage();
  const t = copy[language] || copy.en;
  const { location } = useAppLocation();
  const bearing = useMemo(() => bearingToKaaba(location.latitude, location.longitude), [location]);
  const [started, setStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [alignment, setAlignment] = useState(createAlignmentState);
  const [mosqueSheetOpen, setMosqueSheetOpen] = useState(false);
  const [mosqueStatus, setMosqueStatus] = useState("idle");
  const [nearbyMosques, setNearbyMosques] = useState([]);
  const [mosqueError, setMosqueError] = useState("");
  const [mosqueNotice, setMosqueNotice] = useState("");
  const mosqueBusyRef = useRef(false);
  const mosqueLastSearchRef = useRef(0);
  const [, setFreshnessEpoch] = useState(0);
  const accuracyRef = useRef(null);
  const readingRef = useRef(null); const sampleCountRef = useRef(0); const handlesRef = useRef([]);
  const sensorTimeoutRef = useRef(null); const freshnessTimeoutRef = useRef(null); const alignmentRef = useRef(createAlignmentState());
  const alignmentControllerRef = useRef(null); const hapticsRef = useRef(null);
  const latestSnapshotRef = useRef(null); const bearingRef = useRef(bearing);
  bearingRef.current = bearing;
  accuracyRef.current = accuracy;
  async function searchNearby() {
    const gate = mosqueRefreshAllowed({ now: Date.now(), lastStartedAt: mosqueLastSearchRef.current, busy: mosqueBusyRef.current });
    if (!gate.allowed && gate.reason === "busy") return;
    if (!gate.allowed) { setMosqueNotice(t.rateMosques); return; }
    mosqueBusyRef.current = true;
    mosqueLastSearchRef.current = Date.now();
    setMosqueStatus("loading"); setMosqueError(""); setMosqueNotice("");
    try {
      const results = await searchNearbyMosques(language);
      setNearbyMosques(results);
      rememberRecentMosqueResults({ mosques: results, language });
      setMosqueStatus(results.length ? "results" : "empty");
    } catch (failure) {
      const kind = mosqueLocationErrorKind(failure);
      const error = kind === "permission" ? t.permissionMosques : kind === "location" ? t.locationMosques
        : failure.message === "monthly_limit" ? t.monthlyMosques : failure.message === "rate_limited" ? t.rateMosques : t.providerMosques;
      if (nearbyMosques.length) { setMosqueNotice(error); setMosqueStatus("results"); }
      else { setMosqueError(error); setMosqueStatus("error"); }
    } finally {
      mosqueBusyRef.current = false;
    }
  }

  function openMosqueSheet() {
    setMosqueSheetOpen(true);
    if (mosqueStatus === "idle" || mosqueStatus === "error") void searchNearby();
  }

  useEffect(() => {
    if (!mosqueSheetOpen) return undefined;
    const closeOnEscape = (event) => { if (event.key === "Escape") setMosqueSheetOpen(false); };
    const closeOnNativeBack = () => setMosqueSheetOpen(false);
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("alansar:mobile-sheet-back", closeOnNativeBack);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("alansar:mobile-sheet-back", closeOnNativeBack);
    };
  }, [mosqueSheetOpen]);
  const sensorRef = useRef(null); const nativeRef = useRef(false);
  const dialRef = useRef(null); const labelsRef = useRef(null); const kaabaRef = useRef(null); const needleRef = useRef(null);
  const visualHeadingRef = useRef(null); const visualTargetRef = useRef(null); const visualFrameRef = useRef(null);
  const visualTimeRef = useRef(null);
  const applyVisualHeading = useCallback((heading) => {
    const rotation = -heading;
    dialRef.current?.setAttribute("transform", `rotate(${rotation} 150 150)`);
    labelsRef.current?.setAttribute("transform", `rotate(${rotation} 150 150)`);
    labelsRef.current?.querySelectorAll("[data-upright-label]").forEach((label) => {
      const x = label.getAttribute("x");
      const y = label.getAttribute("y");
      label.setAttribute("transform", `rotate(${heading} ${x} ${y})`);
    });
    const orbitPoint = qiblaOrbitPoint(heading, bearing);
    kaabaRef.current?.setAttribute("transform", `translate(${orbitPoint.x} ${orbitPoint.y}) scale(${QIBLA_ORBIT.markerScale})`);
  }, [bearing]);
  const queueVisualHeading = useCallback((heading, updatedAt) => {
    visualTargetRef.current = { heading, updatedAt };
    if (visualHeadingRef.current == null) {
      visualHeadingRef.current = 0;
      applyVisualHeading(0);
    }
    if (visualFrameRef.current != null) return;
    const tick = (time) => {
      const target = visualTargetRef.current;
      if (!target || Date.now() - target.updatedAt >= MAX_SENSOR_AGE_MS) {
        visualFrameRef.current = null;
        visualTimeRef.current = null;
        return;
      }
      if (visualTimeRef.current == null) visualTimeRef.current = time;
      const elapsed = Math.min(time - visualTimeRef.current, 64);
      visualTimeRef.current = time;
      const delta = shortestAngle(visualHeadingRef.current, target.heading);
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const next = reduceMotion || Math.abs(delta) < 0.15
        ? target.heading
        : normalize(visualHeadingRef.current + delta * (1 - Math.exp(-elapsed / 16)));
      visualHeadingRef.current = next;
      applyVisualHeading(next);
      if (next === target.heading) {
        visualFrameRef.current = null;
        visualTimeRef.current = null;
        return;
      }
      visualFrameRef.current = window.requestAnimationFrame(tick);
    };
    visualFrameRef.current = window.requestAnimationFrame(tick);
  }, [applyVisualHeading]);
  const stopVisualAnimation = useCallback(() => {
    if (visualFrameRef.current != null) window.cancelAnimationFrame(visualFrameRef.current);
    visualFrameRef.current = null;
    visualTimeRef.current = null;
    visualTargetRef.current = null;
  }, []);
  const consumeHeading = useCallback((value, basis = "true") => {
    if (!Number.isFinite(value)) return;
    const raw = basis === "magnetic" ? value + magvar(location.latitude, location.longitude, 0, new Date()) : value;
    const next = { ...readingRef.current, heading: smoothHeading(readingRef.current?.heading ?? null, normalize(raw)), updatedAt: Date.now() };
    readingRef.current = next;
    sampleCountRef.current += 1;
    const initialPoseReliable = sampleCountRef.current >= 2
      && Number.isFinite(next.pitch) && Number.isFinite(next.roll)
      && Math.abs(next.pitch) <= 15 && Math.abs(next.roll) <= 15
      && Number.isFinite(next.tiltAt) && Date.now() - next.tiltAt < MAX_SENSOR_AGE_MS
      && (accuracyRef.current == null || accuracyRef.current >= 2);
    if (visualHeadingRef.current != null || initialPoseReliable) queueVisualHeading(normalize(raw), next.updatedAt);
    setReading(next);
  }, [location.latitude, location.longitude, queueVisualHeading]);
  const consumeTilt = useCallback((event) => {
    if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    const next = { ...(readingRef.current || {}), pitch: event.beta, roll: event.gamma, tiltAt: Date.now() }; readingRef.current = next; setReading(next);
  }, []);
  const handleOrientation = useCallback((event) => {
    consumeTilt(event);
    const screenAngle = Number(window.screen?.orientation?.angle ?? window.orientation ?? 0);
    if (nativeRef.current) return;
    if (Number.isFinite(event.webkitCompassHeading)) consumeHeading(normalize(event.webkitCompassHeading + screenAngle), "magnetic");
    else if (event.absolute === true && Number.isFinite(event.alpha)) consumeHeading(normalize(360 - event.alpha + screenAngle), "true");
  }, [consumeHeading, consumeTilt]);
  const stopSensors = useCallback(async () => {
    window.removeEventListener("deviceorientation", handleOrientation, true); window.removeEventListener("deviceorientationabsolute", handleOrientation, true);
    for (const handle of handlesRef.current) { try { await handle.remove(); } catch {} } handlesRef.current = [];
    if (nativeRef.current && sensorRef.current) { try { await sensorRef.current.stopListening(); } catch {} try { await sensorRef.current.unwatchAccuracy(); } catch {} }
    nativeRef.current = false;
  }, [handleOrientation]);
  useEffect(() => () => { clearTimeout(sensorTimeoutRef.current); stopVisualAnimation(); void stopSensors(); }, [stopSensors, stopVisualAnimation]);
  async function startCompass() {
    setStarting(true); setMessage(""); stopVisualAnimation(); visualHeadingRef.current = null; setReading(null); readingRef.current = null; sampleCountRef.current = 0; alignmentRef.current = createAlignmentState(); setAlignment(alignmentRef.current); alignmentControllerRef.current?.reset(); hapticsRef.current?.stop(); clearTimeout(sensorTimeoutRef.current); clearTimeout(freshnessTimeoutRef.current);
    try {
      if (Capacitor.isNativePlatform()) {
        const compass = await import("@capgo/capacitor-compass"); const permission = await compass.CapgoCompass.requestPermissions();
        if (permission.compass !== "granted") { setMessage(t.permission); return; }
        nativeRef.current = true; sensorRef.current = compass.CapgoCompass;
        handlesRef.current.push(await compass.CapgoCompass.addListener("headingChange", ({ value }) => {
          consumeHeading(value, Capacitor.getPlatform() === "android" ? "magnetic" : "true");
        }));
        if (Capacitor.getPlatform() === "android") { handlesRef.current.push(await compass.CapgoCompass.addListener("accuracyChange", ({ accuracy: a }) => { accuracyRef.current = a; setAccuracy(a); })); await compass.CapgoCompass.watchAccuracy(); }
        await compass.CapgoCompass.startListening({ minInterval: 20, minHeadingChange: 0.5 });
        if (Capacitor.getPlatform() === "android") { try { const nextAccuracy = (await compass.CapgoCompass.getAccuracy()).accuracy; accuracyRef.current = nextAccuracy; setAccuracy(nextAccuracy); } catch {} }
        const tp = window.DeviceOrientationEvent?.requestPermission; if (typeof tp === "function") { try { if (await tp.call(window.DeviceOrientationEvent) !== "granted") setMessage(t.tilt); } catch { setMessage(t.tilt); } }
        window.addEventListener("deviceorientation", handleOrientation, true);
      } else {
        const OE = window.DeviceOrientationEvent; if (!OE) { setMessage(t.unsupported); return; }
        if (typeof OE.requestPermission === "function" && await OE.requestPermission() !== "granted") { setMessage(t.permission); return; }
        window.addEventListener("deviceorientation", handleOrientation, true); window.addEventListener("deviceorientationabsolute", handleOrientation, true);
      }
      setStarted(true); sensorTimeoutRef.current = window.setTimeout(() => { if (!sampleCountRef.current) { stopVisualAnimation(); setMessage(t.unsupported); setStarted(false); void stopSensors(); } }, 5000);
    } catch (e) { stopVisualAnimation(); await stopSensors(); setMessage(e?.message ? `${t.unsupported} ${e.message}` : t.unsupported); }
    finally { setStarting(false); }
  }
  const remainingAngle = reading?.heading == null ? null : shortestAngle(reading.heading, bearing);
  const fresh = reading && Date.now() - reading.updatedAt < MAX_SENSOR_AGE_MS && Date.now() - reading.tiltAt < MAX_SENSOR_AGE_MS;
  const flat = reading && Math.abs(reading.pitch) <= 15 && Math.abs(reading.roll) <= 15;
  const reliable = Boolean(started && sampleCountRef.current >= 2 && fresh && flat && (accuracy == null || accuracy >= 2) && remainingAngle != null);
  latestSnapshotRef.current = { angle: remainingAngle, reliable, fresh: Boolean(fresh), flat: Boolean(flat), started, bearing };

  const readLatestSnapshot = useCallback(() => {
    const base = latestSnapshotRef.current;
    const currentReading = readingRef.current;
    if (!base || !currentReading) return { angle: null, reliable: false, fresh: false, flat: false, aligned: false };
    const freshNow = Date.now() - currentReading.updatedAt < MAX_SENSOR_AGE_MS
      && Date.now() - currentReading.tiltAt < MAX_SENSOR_AGE_MS;
    const flatNow = Math.abs(currentReading.pitch) <= 15 && Math.abs(currentReading.roll) <= 15;
    const angle = shortestAngle(currentReading.heading, bearingRef.current);
    const reliableNow = Boolean(base.started && sampleCountRef.current >= 2 && freshNow && flatNow
      && (accuracyRef.current == null || accuracyRef.current >= 2) && Number.isFinite(angle));
    return {
      angle,
      reliable: reliableNow,
      fresh: Boolean(freshNow),
      flat: Boolean(flatNow),
      aligned: alignmentControllerRef.current?.getPhase() === "aligned",
    };
  }, []);

  useEffect(() => {
    const impact = async (style) => {
      const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
      return Haptics.impact({ style: style === "Heavy" ? ImpactStyle.Heavy : ImpactStyle.Light });
    };
    const haptics = createQiblaHaptics({ readSnapshot: readLatestSnapshot, impact });
    const alignmentController = createAlignmentController({
      readSnapshot: readLatestSnapshot,
      onChange: (phase) => {
        alignmentRef.current = { ...alignmentRef.current, phase };
        setAlignment(alignmentRef.current);
      },
      onConfirm: () => {
        void haptics.confirm();
      },
    });
    hapticsRef.current = haptics;
    alignmentControllerRef.current = alignmentController;
    return () => {
      alignmentController.dispose();
      haptics.dispose();
      alignmentControllerRef.current = null;
      hapticsRef.current = null;
    };
  }, [readLatestSnapshot]);

  useEffect(() => {
    const snapshot = readLatestSnapshot();
    const controller = alignmentControllerRef.current;
    const haptics = hapticsRef.current;
    if (!controller || !haptics) return;
    controller.update(snapshot);
    haptics.update({ ...snapshot, aligned: controller.getPhase() === "aligned" });
  }, [readLatestSnapshot, remainingAngle, reliable, fresh, flat]);

  useEffect(() => {
    clearTimeout(freshnessTimeoutRef.current);
    const currentReading = readingRef.current;
    if (!currentReading) return undefined;
    const timestamps = [currentReading.updatedAt, currentReading.tiltAt].filter(Number.isFinite);
    if (!timestamps.length) return undefined;
    const deadline = Math.min(...timestamps) + MAX_SENSOR_AGE_MS + 1;
    const delay = deadline - Date.now();
    if (delay <= 0) return undefined;
    freshnessTimeoutRef.current = window.setTimeout(() => {
      const snapshot = readLatestSnapshot();
      if (!snapshot.fresh || !snapshot.reliable) {
        alignmentControllerRef.current?.reset();
        hapticsRef.current?.stop();
      }
      setFreshnessEpoch((epoch) => epoch + 1);
    }, delay);
    return () => clearTimeout(freshnessTimeoutRef.current);
  }, [reading, readLatestSnapshot]);

  useEffect(() => {
    const stopForBackground = () => {
      alignmentControllerRef.current?.reset();
      hapticsRef.current?.stop();
    };
    const resumeFromBackground = () => {
      if (document.visibilityState === "hidden") return;
      const snapshot = readLatestSnapshot();
      alignmentControllerRef.current?.update(snapshot);
      hapticsRef.current?.update({ ...snapshot, aligned: alignmentControllerRef.current?.getPhase() === "aligned" });
    };
    return bindQiblaLifecycle({
      documentTarget: document,
      windowTarget: window,
      addAppListener: (listener) => App.addListener("appStateChange", listener),
      stop: stopForBackground,
      resume: resumeFromBackground,
    });
  }, [readLatestSnapshot]);

  const aligned = reliable && alignment.phase === "aligned";
  const correction = remainingAngle == null ? null : Math.round(Math.abs(remainingAngle));
  return <>
    <main className={`qibla-screen ${aligned ? "qibla-aligned" : "qibla-unaligned"}`}>
    <header className="qibla-header"><Link href="/app" aria-label={t.back} className="qibla-back"><ArrowLeft size={21}/></Link><h1>{t.title}</h1><span aria-hidden="true" className="qibla-header-spacer"/></header>
    <section className="qibla-content">
      <h2>{aligned ? t.facing : t.find}</h2>
      <p className="qibla-support" aria-hidden={aligned}>{aligned ? "\u00a0" : t.connect}</p>
      <div className={`qibla-status-icon ${aligned ? "is-aligned" : ""}`} aria-hidden="true">
        <svg className="qibla-status-x" viewBox="0 0 48 48"><circle cx="24" cy="24" r="16"/><path d="M19 19l10 10m0-10L19 29"/></svg>
        <svg className="qibla-status-tick" viewBox="0 0 48 48"><circle cx="24" cy="24" r="16"/><path d="M16 24l6 6 11-13"/></svg>
      </div>
      <div className="qibla-dial"><MemoCompassGraphic language={language} hasHeading={visualHeadingRef.current != null} t={t} dialRef={dialRef} labelsRef={labelsRef} kaabaRef={kaabaRef} needleRef={needleRef}/></div>
      <div className="qibla-guidance" aria-live="polite">{aligned ? "\u00a0" : correction != null && reliable ? <>{t.direction} {correction}° {remainingAngle < 0 ? t.left : t.right}</> : !started ? t.calibration : accuracy != null && accuracy < 2 ? t.accuracy : !flat && reading ? t.tilt : t.waiting}</div>
      {message && <p role="status" className="qibla-error">{message}</p>}
      {!started && <button type="button" onClick={startCompass} disabled={starting} className="qibla-start"><LocateFixed size={18}/>{starting ? t.starting : t.start}</button>}
      <footer className="qibla-readings"><span>{t.bearing} <b>{Math.round(bearing)}°</b></span><span>{t.heading} <b>{reading?.heading == null ? "—" : `${Math.round(reading.heading)}°`}</b></span></footer>
      <button type="button" onClick={openMosqueSheet} className="qibla-mosques"><MapPinned size={17} aria-hidden="true" /><span>{t.mosques}</span><ChevronRight size={17} aria-hidden="true" /></button>
    </section>
    <style jsx>{`
      .qibla-screen{
        --qibla-bg:var(--mobile-surface);--qibla-text:var(--mobile-text);--qibla-text-muted:var(--mobile-text-muted);--qibla-dial:var(--mobile-surface-secondary);--qibla-border:var(--mobile-border);--qibla-markings:var(--mobile-text-muted);--qibla-arrow:var(--mobile-qibla-brand);--qibla-aim:var(--mobile-qibla-brand);--qibla-status:var(--mobile-text-muted);--qibla-accent:var(--mobile-qibla-aligned-accent);
        position:fixed;inset:0;z-index:60;min-height:100dvh;background:var(--qibla-bg);color:var(--qibla-text);padding:var(--mobile-safe-top) 20px var(--mobile-safe-bottom);display:flex;flex-direction:column;transition:background-color var(--mobile-motion-emphasis) ease,color var(--mobile-motion-emphasis) ease;overflow:auto
      }
      .qibla-aligned{--qibla-bg:var(--mobile-qibla-aligned);--qibla-text:var(--mobile-on-header);--qibla-text-muted:#E0EAF4;--qibla-dial:var(--mobile-qibla-aligned-surface);--qibla-border:var(--mobile-border);--qibla-markings:var(--mobile-text-muted);--qibla-arrow:var(--mobile-qibla-aligned-accent);--qibla-aim:var(--mobile-qibla-aligned-accent)}
      .qibla-header{height:54px;display:grid;grid-template-columns:44px 1fr 44px;align-items:center;text-align:center;flex:none}
      .qibla-header h1{font-size:16px;font-weight:600}
      .qibla-back{height:40px;width:40px;display:grid;place-items:center;border-radius:50%;color:inherit}
      .qibla-header-spacer{width:44px}
      .qibla-content{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;text-align:center;padding:clamp(10px,2vh,20px) 0 8px}
      .qibla-content h2{font-family:var(--mobile-font-sans);font-size:clamp(27px,7vw,38px);font-weight:600;line-height:1.18;margin:0}
      .qibla-support{color:var(--qibla-text-muted);font-size:16px;margin:7px 0 0;transition:color 300ms}
      .qibla-status-icon{height:58px;width:48px;flex:none;position:relative;display:grid;place-items:center;margin-top:5px}
      .qibla-status-icon svg{position:absolute;width:42px;height:42px;overflow:visible;transition:opacity 300ms ease,transform 300ms ease}
      .qibla-status-icon circle{fill:none;stroke-width:1.5;transition:stroke 300ms ease}
      .qibla-status-icon path{fill:none;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;transition:stroke 300ms ease}
      .qibla-status-x{opacity:1;transform:scale(1)}
      .qibla-status-x circle,.qibla-status-x path{stroke:var(--qibla-status)}
      .qibla-status-tick{opacity:0;transform:scale(.94)}
      .qibla-status-tick circle,.qibla-status-tick path{stroke:var(--qibla-accent)}
      .qibla-status-icon.is-aligned .qibla-status-x{opacity:0;transform:scale(.94)}
      .qibla-status-icon.is-aligned .qibla-status-tick{opacity:1;transform:scale(1)}
      .qibla-dial{width:min(100vw,64vh,540px);height:min(100vw,64vh,540px);margin:0 0 8px;flex:none;overflow:visible}
      .qibla-screen :global(.qibla-dial text){fill:var(--qibla-text);transition:fill 300ms}
      .qibla-screen :global(.qibla-dial line:not(.qibla-aim-line)){stroke:var(--qibla-markings);transition:stroke 300ms}
      .qibla-screen :global(.qibla-dial circle){transition:fill 300ms,stroke 300ms}
      .qibla-screen :global(.qibla-dial .qibla-arrow){fill:var(--qibla-arrow);transition:fill 300ms}
      .qibla-screen :global(.qibla-aim-line){stroke:var(--qibla-aim);stroke-width:1.2;stroke-linecap:round;vector-effect:non-scaling-stroke;transition:stroke 300ms,opacity 300ms}
      .qibla-screen :global(.qibla-aim-dashed){stroke-dasharray:3 3;opacity:1}
      .qibla-screen :global(.qibla-aim-solid){stroke-dasharray:none;opacity:0}
      .qibla-aligned :global(.qibla-aim-dashed){opacity:0}
      .qibla-aligned :global(.qibla-aim-solid){opacity:1}
      .qibla-guidance{min-height:32px;font-size:17px;font-weight:600;color:var(--qibla-text);padding:3px;transition:color 300ms}
      .qibla-readings{display:flex;justify-content:center;gap:24px;color:var(--qibla-text-muted);font-size:12px;padding:8px 0 4px;transition:color 300ms}
      .qibla-readings b{color:var(--qibla-text);margin-left:3px}
      .qibla-mosques{display:flex;align-items:center;justify-content:center;gap:8px;margin:8px auto 0;min-height:44px;padding:9px 16px;border:1px solid var(--qibla-border);border-radius:999px;background:transparent;color:var(--qibla-text);font:inherit;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer}
      .qibla-start{display:flex;align-items:center;gap:8px;margin:6px auto 0;padding:9px 18px;border:1px solid var(--qibla-border);border-radius:999px;color:var(--qibla-text);font-weight:600}
      .qibla-error{color:var(--mobile-error);font-size:13px;margin:6px 0}
      .qibla-aligned .qibla-error{color:#ffe6df}
      @media(prefers-reduced-motion:reduce){
        .qibla-screen,.qibla-guidance,.qibla-readings,.qibla-support,.qibla-status-icon svg{transition:none}
        .qibla-screen :global(.qibla-dial text),.qibla-screen :global(.qibla-dial line:not(.qibla-aim-line)),.qibla-screen :global(.qibla-dial circle),.qibla-screen :global(.qibla-dial .qibla-arrow),.qibla-screen :global(.qibla-aim-line){transition:none}
      }
      @media(max-height:650px){.qibla-content{padding-top:4px}.qibla-status-icon{height:46px}.qibla-dial{width:min(100vw,58vh,540px);height:min(100vw,58vh,540px)}}
    `}</style>
    </main>
    {mosqueSheetOpen && <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[var(--mobile-overlay)]" onMouseDown={(event) => { if (event.target === event.currentTarget) setMosqueSheetOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="nearby-mosque-sheet-title" className="max-h-[82dvh] w-full max-w-[520px] overflow-y-auto rounded-t-[24px] border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-4 pb-[calc(env(safe-area-inset-bottom)+18px)] pt-4 text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)]">
        <header className="mb-3 flex items-center gap-3">
          <MapPinned size={19} aria-hidden="true" className="shrink-0 text-[var(--mobile-brand)]" />
          <h2 id="nearby-mosque-sheet-title" className="min-w-0 flex-1 font-serif text-lg font-semibold">{t.sheetTitle}</h2>
          <button type="button" onClick={() => setMosqueSheetOpen(false)} aria-label={t.closeMosques} className="grid size-10 shrink-0 place-items-center rounded-full text-[var(--mobile-text-secondary)] hover:bg-[var(--mobile-surface-secondary)]"><X size={19} /></button>
        </header>
        {mosqueNotice && <p role="status" className="mb-3 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] p-3 text-xs leading-5">{mosqueNotice}</p>}
        {mosqueStatus === "loading" && <div role="status" className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] p-3 text-sm text-[var(--mobile-text-secondary)]"><RefreshCw size={16} className="animate-spin" />{t.loadingMosques}</div>}
        {mosqueStatus === "error" && <div role="alert" className="rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] p-3 text-sm leading-5"><p>{mosqueError}</p><a href={googleMapsMosqueSearchUrl()} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[var(--mobile-brand)]">{t.maps}<ExternalLink size={14} aria-hidden="true" /></a></div>}
        {mosqueStatus === "empty" && <p role="status" className="rounded-xl bg-[var(--mobile-surface-secondary)] p-3 text-sm text-[var(--mobile-text-secondary)]">{t.emptyMosques}</p>}
        {mosqueStatus === "results" && <>
          <p className="mb-2 text-[11px] text-[var(--mobile-text-muted)]">{t.approx}</p>
          <ul className="divide-y divide-[var(--mobile-border)] rounded-xl border border-[var(--mobile-border)]">
            {nearbyMosques.slice(0, 3).map((mosque) => <li key={mosque.id} className="flex min-w-0 items-start gap-3 px-3 py-3">
              <MapPinned size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-[var(--mobile-brand)]" />
              <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold leading-5">{mosque.name}</p><p className="mt-1 text-xs text-[var(--mobile-text-muted)]">{formatMosqueDistance(mosque.distanceMeters, language)}</p></div>
              <a href={googleMapsDirectionsUrl(mosque)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--mobile-brand)] hover:bg-[var(--mobile-surface-secondary)]">{t.directions}<ExternalLink size={13} aria-hidden="true" /></a>
            </li>)}
          </ul>
          <p className="mt-2 text-right text-[11px] text-[var(--mobile-text-muted)]" translate="no">{t.attribution}</p>
        </>}
        {mosqueStatus !== "loading" && <button type="button" onClick={() => void searchNearby()} className="mt-3 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--mobile-border)] px-3 text-xs font-semibold text-[var(--mobile-brand)]"><RefreshCw size={14} aria-hidden="true" />{mosqueStatus === "idle" || mosqueStatus === "error" ? t.mosques : language === "kn" ? "ಮತ್ತೆ ಹುಡುಕಿ" : "Refresh"}</button>}
        <Link href="/app/mosques" className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--mobile-brand)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)] shadow-[var(--mobile-shadow-card)]">{t.viewAll}<ChevronRight size={17} aria-hidden="true" /></Link>
      </section>
    </div>}
  </>;
}
