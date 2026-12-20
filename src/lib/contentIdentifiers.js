export const BOOKMARK_TYPES = Object.freeze(["qna", "article", "digipaper", "devotional", "quran"]);

export function quranSurahBookmarkId(number) {
  const surah = Number(number);
  return Number.isInteger(surah) && surah >= 1 && surah <= 114
    ? `quran-surah:${String(surah).padStart(3, "0")}`
    : null;
}

export function parseQuranBookmarkId(id) {
  if (typeof id !== "string") return null;
  const surahMatch = /^quran-surah:(\d{3})$/.exec(id);
  if (surahMatch) {
    const surah = Number(surahMatch[1]);
    return surah >= 1 && surah <= 114 ? { kind: "surah", surah } : null;
  }
  const ayahMatch = /^quran:(\d{3}):(\d{3})$/.exec(id);
  if (ayahMatch) {
    const surah = Number(ayahMatch[1]);
    const ayah = Number(ayahMatch[2]);
    return surah >= 1 && surah <= 114 && ayah >= 1 ? { kind: "ayah", surah, ayah } : null;
  }
  return null;
}

export function isContentId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 240
    && value === value.trim() && value !== "." && value !== ".."
    && !/^__.*__$/.test(value) && !/[/%\\\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
}
