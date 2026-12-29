export const DEFAULT_QURAN_FONT_SIZE = 28;

const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function toArabicIndicNumber(value) {
  if (!Number.isInteger(value) || value < 0) return "";
  return String(value).replace(/\d/g, (digit) => ARABIC_INDIC_DIGITS[Number(digit)]);
}

export function quranAyahMarker(value) {
  const number = toArabicIndicNumber(value);
  return number ? `\u06DD${number}` : "";
}

export function paginateAyahRanges(ayahCount, availableHeight, measureRange) {
  if (!Number.isInteger(ayahCount) || ayahCount < 0 || typeof measureRange !== "function") return [];
  if (ayahCount === 0) return [];
  const height = Number.isFinite(availableHeight) ? Math.max(0, availableHeight) : 0;
  const pages = [];
  let start = 0;

  while (start < ayahCount) {
    let low = start + 1;
    let high = ayahCount;
    let end = start + 1;

    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const measured = measureRange(start, middle);
      if (Number.isFinite(measured) && measured <= height) {
        end = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }

    // Keep an Ayah that is taller than the available viewport on its own page.
    // The reader makes that page vertically scrollable so no text is clipped.
    pages.push({ start, end });
    start = end;
  }

  return pages;
}

export function pageIndexForAyah(pages, ayahIndex) {
  if (!Array.isArray(pages) || !pages.length) return 0;
  const index = Number.isInteger(ayahIndex) ? ayahIndex : 0;
  const pageIndex = pages.findIndex((page) => index >= page.start && index < page.end);
  return pageIndex < 0 ? pages.length - 1 : pageIndex;
}

export function ayahNumberForPage(ayahs, pages, pageIndex) {
  if (!Array.isArray(ayahs) || !Array.isArray(pages) || !Number.isInteger(pageIndex)) return null;
  const page = pages[pageIndex];
  return page ? ayahs[page.start]?.number ?? null : null;
}

export function resolveQuranSelectedIndex(requestedIndex, appliedRequestedIndex, persistedIndex) {
  if (Number.isInteger(requestedIndex) && requestedIndex >= 0 && requestedIndex !== appliedRequestedIndex) return requestedIndex;
  if (Number.isInteger(persistedIndex) && persistedIndex >= 0) return persistedIndex;
  return Number.isInteger(requestedIndex) && requestedIndex >= 0 ? requestedIndex : -1;
}
