export const QURAN_RECENT_KEY = "alansar-quran-recent-surahs-v1";
export const QURAN_DEFAULT_SHORTCUTS = [36, 67, 18];

export function normalizeRecentSurahs(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.map(Number).filter((number) => Number.isInteger(number) && number >= 1 && number <= 114 && !seen.has(number) && seen.add(number)).slice(0, 12);
}

export function recordRecentSurah(value, surahNumber) {
  return normalizeRecentSurahs([Number(surahNumber), ...normalizeRecentSurahs(value)]);
}

export function selectQuranShortcuts(recent, defaults = QURAN_DEFAULT_SHORTCUTS) {
  return normalizeRecentSurahs([...normalizeRecentSurahs(recent), ...normalizeRecentSurahs(defaults)]).slice(0, 3);
}

export function readRecentSurahs() {
  try { return normalizeRecentSurahs(JSON.parse(localStorage.getItem(QURAN_RECENT_KEY) || "[]")); }
  catch { return []; }
}

export function saveRecentSurah(surahNumber) {
  const next = recordRecentSurah(readRecentSurahs(), surahNumber);
  try { localStorage.setItem(QURAN_RECENT_KEY, JSON.stringify(next)); } catch {}
  if (typeof window !== "undefined") window.dispatchEvent(new Event("alansar:quran-recent"));
  return next;
}
