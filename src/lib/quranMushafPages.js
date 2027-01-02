import { QURAN_MUSHAF_PAGE_STARTS } from "./quranMushafPageStarts.js";

export const QURAN_MUSHAF_PAGE_COUNT = 604;

function globalIndexFor(surah, ayah, surahs) {
  const chapter = surahs[surah - 1];
  if (!chapter || !Number.isInteger(ayah) || ayah < 1 || ayah > chapter.ayahs.length) return -1;
  let index = ayah - 1;
  for (let chapterIndex = 0; chapterIndex < surah - 1; chapterIndex += 1) index += surahs[chapterIndex].ayahs.length;
  return index;
}

export function validateQuranMushafPageStarts(dataset, pageStarts = QURAN_MUSHAF_PAGE_STARTS) {
  if (!Array.isArray(dataset?.surahs) || dataset.surahs.length !== 114
    || dataset.surahs.reduce((count, surah) => count + (Array.isArray(surah.ayahs) ? surah.ayahs.length : 0), 0) !== 6236) {
    throw new Error("Mushaf pagination requires the complete 6,236-Ayah Quran dataset");
  }
  if (!Array.isArray(pageStarts) || pageStarts.length !== QURAN_MUSHAF_PAGE_COUNT) {
    throw new Error("Medina Mushaf metadata must contain exactly 604 page starts");
  }

  let previousIndex = -1;
  const starts = pageStarts.map(([surah, ayah], index) => {
    const globalIndex = globalIndexFor(surah, ayah, dataset.surahs);
    if (globalIndex < 0 || globalIndex <= previousIndex || (index === 0 && globalIndex !== 0)) {
      throw new Error(`Invalid Medina Mushaf page start at page ${index + 1}`);
    }
    previousIndex = globalIndex;
    return { pageNumber: index + 1, surah, ayah, globalIndex };
  });
  return starts;
}

function buildJuzStarts(dataset) {
  if (!Array.isArray(dataset?.juz) || dataset.juz.length !== 30) throw new Error("Mushaf pages require all 30 Juz boundaries");
  return dataset.juz.map((juz) => ({
    number: juz.number,
    globalIndex: globalIndexFor(juz.surah, juz.ayah, dataset.surahs),
  }));
}

export function buildQuranMushafPages(dataset, pageStarts = QURAN_MUSHAF_PAGE_STARTS) {
  const starts = validateQuranMushafPageStarts(dataset, pageStarts);
  const juzStarts = buildJuzStarts(dataset);
  if (juzStarts.some((juz, index) => juz.globalIndex < 0 || (index > 0 && juz.globalIndex <= juzStarts[index - 1].globalIndex))) {
    throw new Error("Quran Juz boundaries are invalid or out of canonical order");
  }

  const ayahs = dataset.surahs.flatMap((surah) => surah.ayahs.map((ayah) => ({
    ...ayah,
    surah: surah.number,
    surahNameAr: surah.nameAr,
  })));
  if (ayahs.some((ayah, index) => ayah.globalIndex !== index + 1)) throw new Error("Quran Ayahs are not in canonical order");

  const pages = starts.map((start, index) => {
    const endGlobalIndex = starts[index + 1]?.globalIndex ?? ayahs.length;
    const pageAyahs = ayahs.slice(start.globalIndex, endGlobalIndex);
    if (pageAyahs.length !== endGlobalIndex - start.globalIndex || !pageAyahs.length
      || pageAyahs[0].surah !== start.surah || pageAyahs[0].number !== start.ayah) {
      throw new Error(`Mushaf page ${start.pageNumber} does not match its canonical start`);
    }
    const juzAtPageStart = juzStarts.filter((juz) => juz.globalIndex <= start.globalIndex).at(-1);
    const juzNumbers = [
      ...(juzAtPageStart ? [juzAtPageStart.number] : []),
      ...juzStarts.filter((juz) => juz.globalIndex > start.globalIndex && juz.globalIndex < endGlobalIndex).map((juz) => juz.number),
    ];
    const surahNumbers = [...new Set(pageAyahs.map((ayah) => ayah.surah))];
    return {
      number: start.pageNumber,
      startIndex: start.globalIndex,
      endIndex: endGlobalIndex - 1,
      ayahs: pageAyahs,
      juzNumbers,
      surahNumbers,
    };
  });

  const covered = pages.flatMap((page) => page.ayahs);
  if (covered.length !== 6236 || covered.some((ayah, index) => ayah.globalIndex !== index + 1)) {
    throw new Error("Medina Mushaf pages do not cover every Quran Ayah exactly once in canonical order");
  }
  return pages;
}

export function quranMushafPageIndexForAyah(pages, surah, ayah) {
  if (!Array.isArray(pages) || !Number.isInteger(Number(surah)) || !Number.isInteger(Number(ayah))) return -1;
  return pages.findIndex((page) => page.ayahs.some((item) => item.surah === Number(surah) && item.number === Number(ayah)));
}

export function quranMushafPageIndexForEntryId(pages, entryId) {
  const match = /^quran:(\d{3}):(\d{3})$/.exec(String(entryId || ""));
  return match ? quranMushafPageIndexForAyah(pages, Number(match[1]), Number(match[2])) : -1;
}

export function quranMushafAdjacentPageIndex(pageIndex, step, pageCount = QURAN_MUSHAF_PAGE_COUNT) {
  if (!Number.isInteger(pageIndex) || !Number.isInteger(step) || !Number.isInteger(pageCount) || pageCount < 1) return -1;
  return Math.max(0, Math.min(pageCount - 1, pageIndex + step));
}

export function quranMushafPageIndexForGlobalIndex(pages, globalIndex) {
  if (!Array.isArray(pages) || !Number.isInteger(globalIndex)) return -1;
  const index = globalIndex - 1;
  return pages.findIndex((page) => index >= page.startIndex && index <= page.endIndex);
}

export function quranMushafRtlSwipeStep(deltaX, deltaY, threshold = 48) {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY) || Math.abs(deltaX) < threshold || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return 0;
  return deltaX > 0 ? 1 : -1;
}
