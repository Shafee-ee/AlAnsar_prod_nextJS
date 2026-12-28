const BASMALAH = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";

function normalizeArabicPrefix(value) {
  return String(value || "").normalize("NFC").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/\s+/g, " ").trim();
}

export function hasSurahOpeningBismillah(surah) {
  return Number(surah) !== 1 && Number(surah) !== 9;
}

export function surahOpeningBismillah() {
  return BASMALAH;
}

export function displayedSurahAyahText(surah, ayah) {
  const text = typeof ayah?.text === "string" ? ayah.text : "";
  if (Number(surah) === 1 || Number(ayah?.number) !== 1) return text;
  const prefix = normalizeArabicPrefix(BASMALAH);
  if (!normalizeArabicPrefix(text).startsWith(prefix)) return text;
  // Remove only the leading copy already represented by the separate opening line.
  const leading = text.match(/^\s*بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/u);
  return leading ? text.slice(leading[0].length) : text;
}
