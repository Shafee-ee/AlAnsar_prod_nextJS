export const QURAN_RECITATION_QUEUE = Object.freeze(Array.from({ length: 114 }, (_, index) => index + 1));
export const LISTENING_PROGRESS_KEY = "alansar-quran-listening-progress-v1";

export function queueNeighbor(surahNumber, direction, repeatMode = "off") {
  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114 || ![-1, 1].includes(direction)) return null;
  const next = surahNumber + direction;
  if (next >= 1 && next <= 114) return next;
  return repeatMode === "queue" ? (direction > 0 ? 1 : 114) : null;
}

export function normalizeListeningProgress(value) {
  if (!value || value.version !== 1 || !Number.isInteger(value.surahNumber) || value.surahNumber < 1 || value.surahNumber > 114) return null;
  if (!Number.isFinite(value.position) || value.position < 0 || !Number.isFinite(value.duration) || value.duration <= 0 || value.position >= value.duration) return null;
  if (typeof value.url !== "string") return null;
  let url;
  try { url = new URL(value.url); } catch { return null; }
  if (url.protocol !== "https:" || !/^(?:cdn|server\d+)\.mp3quran\.net$/.test(url.hostname)) return null;
  const metadata = value.metadata && value.metadata.number === value.surahNumber
    ? {
        number: value.surahNumber,
        canonicalName: typeof value.metadata.canonicalName === "string" ? value.metadata.canonicalName : `Surah ${value.surahNumber}`,
        arabicName: typeof value.metadata.arabicName === "string" ? value.metadata.arabicName : "",
        ayahCount: Number.isInteger(value.metadata.ayahCount) ? value.metadata.ayahCount : undefined,
        translatedMeaning: typeof value.metadata.translatedMeaning === "string" ? value.metadata.translatedMeaning : undefined,
        revelationClassification: typeof value.metadata.revelationClassification === "string" ? value.metadata.revelationClassification : undefined,
      }
    : { number: value.surahNumber, canonicalName: `Surah ${value.surahNumber}`, arabicName: "" };
  return { version: 1, surahNumber: value.surahNumber, position: value.position, duration: value.duration, url: url.toString(), metadata };
}

export function readDeferredListeningProgress(raw) {
  try { return normalizeListeningProgress(typeof raw === "string" ? JSON.parse(raw || "null") : raw); }
  catch { return null; }
}

export function completedProgressMatches(saved, completedTrack) {
  const normalized = normalizeListeningProgress(saved);
  return Boolean(normalized && completedTrack?.kind === "recitation" && normalized.surahNumber === completedTrack.surahNumber && normalized.url === completedTrack.url);
}
