import { parseQuranBookmarkId } from "./contentIdentifiers.js";
import { canonicalSurahName } from "./quranSurahMetadata.js";
import { quranReaderHref } from "./quranReaderNavigation.js";

export function resolveQuranBookmark(id) {
  const target = parseQuranBookmarkId(id);
  if (!target) return null;
  const canonicalName = canonicalSurahName(target.surah);
  if (target.kind === "surah") return {
    type: "quran", id, contentKind: "surah", surahNumber: target.surah,
    title: canonicalName, href: quranReaderHref(target.surah, 1),
  };
  return {
    type: "quran", id, contentKind: "ayah", surahNumber: target.surah, ayahNumber: target.ayah,
    title: canonicalName + " " + target.ayah,
    href: quranReaderHref(target.surah, target.ayah),
  };
}
