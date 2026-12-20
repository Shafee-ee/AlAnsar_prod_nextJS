import { normalizeQuranSearch } from "./quranLocalStore.js";
import { buildQuranSurahMetadata } from "./quranSurahMetadata.js";

export function quranAyahContentId(surah, ayah) {
  return `quran:${String(surah).padStart(3, "0")}:${String(ayah).padStart(3, "0")}`;
}

function exactNameMatch(metadata, query) {
  if (normalizeQuranSearch(metadata.canonicalName) === query) return 0;
  if (normalizeQuranSearch(metadata.arabicName) === query) return 1;
  if (normalizeQuranSearch(metadata.translatedMeaning) === query) return 2;
  if (metadata.aliases.some((alias) => normalizeQuranSearch(alias) === query)) return 1;
  return null;
}

function makeResult(surah, metadata, ayahNumber, matchKind) {
  const ayah = surah.ayahs?.[ayahNumber - 1];
  if (!ayah || ayah.number !== ayahNumber) return null;
  return {
    surah: metadata.number,
    ayah: ayah.number,
    nameEn: metadata.canonicalName,
    nameKn: metadata.canonicalName,
    text: ayah.text,
    contentId: quranAyahContentId(metadata.number, ayah.number),
    matchKind,
  };
}

export function searchQuran(dataset, query) {
  const normalized = normalizeQuranSearch(query);
  if (!normalized || !Array.isArray(dataset?.surahs) || dataset.surahs.length !== 114) return [];
  const surahs = dataset.surahs;
  const metadata = buildQuranSurahMetadata(surahs);
  const directNumberAyah = normalized.match(/^(\d{1,3})\s+(\d{1,3})$/);
  if (directNumberAyah) {
    const number = Number(directNumberAyah[1]);
    const ayah = Number(directNumberAyah[2]);
    const meta = metadata[number - 1];
    return meta && ayah >= 1 && ayah <= meta.ayahCount ? [makeResult(surahs[number - 1], meta, ayah, "ayah")] : [];
  }

  const namedAyah = normalized.match(/^(.+?)\s+(\d{1,3})$/);
  if (namedAyah) {
    const name = namedAyah[1];
    const exact = metadata.find((item) => exactNameMatch(item, name) !== null);
    if (exact) {
      const ayah = Number(namedAyah[2]);
      return ayah >= 1 && ayah <= exact.ayahCount ? [makeResult(surahs[exact.number - 1], exact, ayah, "ayah")] : [];
    }
  }

  if (/^\d{1,3}$/.test(normalized)) {
    const number = Number(normalized);
    const meta = metadata[number - 1];
    return meta ? [makeResult(surahs[number - 1], meta, 1, "surah-number")] : [];
  }

  const matches = [];
  for (const item of metadata) {
    const canonical = normalizeQuranSearch(item.canonicalName);
    const translated = normalizeQuranSearch(item.translatedMeaning);
    const aliases = item.aliases.map(normalizeQuranSearch);
    let priority = exactNameMatch(item, normalized);
    let kind = "name";
    if (priority === null) {
      if (canonical.startsWith(normalized)) priority = 3;
      else if (aliases.some((alias) => alias.startsWith(normalized))) priority = 4;
      else if (translated.includes(normalized)) priority = 5;
      else if (canonical.includes(normalized) || aliases.some((alias) => alias.includes(normalized))) priority = 6;
    }
    if (priority !== null) matches.push({ priority, result: makeResult(surahs[item.number - 1], item, 1, kind) });
  }

  for (const surah of surahs) {
    const item = metadata[surah.number - 1];
    for (const ayah of surah.ayahs || []) {
      if (normalizeQuranSearch(ayah.text).includes(normalized)) {
        matches.push({ priority: 7, result: makeResult(surah, item, ayah.number, "verse-text") });
      }
    }
  }

  const unique = new Map();
  for (const match of matches) {
    if (!match.result) continue;
    const previous = unique.get(match.result.contentId);
    if (!previous || match.priority < previous.priority) unique.set(match.result.contentId, match);
  }
  return [...unique.values()].sort((a, b) => a.priority - b.priority || a.result.surah - b.result.surah || a.result.ayah - b.result.ayah).map(({ result }) => result);
}
