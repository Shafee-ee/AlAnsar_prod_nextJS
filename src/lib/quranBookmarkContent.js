import { parseQuranBookmarkId } from "./contentIdentifiers.js";
import { canonicalSurahName } from "./quranSurahMetadata.js";

export function resolveQuranBookmark(id) {
  const target = parseQuranBookmarkId(id);
  if (!target) return null;
  const canonicalName = canonicalSurahName(target.surah);
  if (target.kind === "surah") return {
    type: "quran", id, contentKind: "surah", surahNumber: target.surah,
    title: canonicalName, href: "/app/quran?surah=" + target.surah + "&ayah=1",
  };
  return {
    type: "quran", id, contentKind: "ayah", surahNumber: target.surah, ayahNumber: target.ayah,
    title: canonicalName + " " + target.ayah,
    href: "/app/quran?surah=" + target.surah + "&ayah=" + target.ayah,
  };
}
