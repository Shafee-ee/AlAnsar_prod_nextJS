export function quranReaderHref(surah, ayah = 1) {
  const surahNumber = Number(surah);
  const ayahNumber = Number(ayah);
  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114
    || !Number.isInteger(ayahNumber) || ayahNumber < 1) return null;
  return `/app/quran/read?surah=${surahNumber}&ayah=${ayahNumber}`;
}
