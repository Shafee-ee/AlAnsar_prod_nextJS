import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { QURAN_ESSENTIAL_AYAH_ANCHORS, QURAN_ESSENTIAL_SURAH_NUMBERS } from "../src/lib/quranEssentials.js";
import { QURAN_DEFAULT_SHORTCUTS, normalizeRecentSurahs, recordRecentSurah, selectQuranShortcuts } from "../src/lib/quranRecent.js";

const dataset = JSON.parse(await readFile(new URL("../public/quran/quran.json", import.meta.url), "utf8"));
const normalizeArabic = (text) => text.normalize("NFKD").replace(/\p{M}+/gu, "").replace(/[ٱإأآ]/g, "ا").replace(/ـ/g, "").replace(/\s+/g, " ").trim();

test("Quran Essentials Surahs exist in canonical dataset order", () => {
  assert.deepEqual(QURAN_ESSENTIAL_SURAH_NUMBERS.map((number) => dataset.surahs[number - 1].number), QURAN_ESSENTIAL_SURAH_NUMBERS);
  assert.equal(new Set(QURAN_ESSENTIAL_SURAH_NUMBERS).size, 12);
});

test("Quran Essentials Ayah anchors address existing dataset verses", () => {
  for (const item of QURAN_ESSENTIAL_AYAH_ANCHORS) {
    const verse = dataset.surahs[item.surah - 1]?.ayahs.find((ayah) => ayah.number === item.ayah);
    assert.ok(verse, `${item.key} should resolve to ${item.surah}:${item.ayah}`);
    if (item.key !== "ayat-al-kursi") assert.ok(normalizeArabic(verse.text).includes(normalizeArabic(item.phrase)), `${item.key} phrase should be present at its anchor`);
  }
});

test("recent Surahs stay first, are unique and fall back to the three defaults", () => {
  assert.deepEqual(QURAN_DEFAULT_SHORTCUTS, [36, 67, 18]);
  assert.deepEqual(selectQuranShortcuts([]), [36, 67, 18]);
  assert.deepEqual(recordRecentSurah([67, 36, 67], 18), [18, 67, 36]);
  assert.deepEqual(selectQuranShortcuts([55, 55, 0, 114]), [55, 114, 36]);
  assert.deepEqual(normalizeRecentSurahs([1, 1, 115, -1, "2"]), [1, 2]);
});

test("homepage Quran sections and full selected Surahs screen use the approved bilingual labels", async () => {
  const homepage = await readFile(new URL("../src/app/app/features/home/HomeLibraryGrid.jsx", import.meta.url), "utf8");
  const copy = await readFile(new URL("../src/app/app/features/home/homeCopy.js", import.meta.url), "utf8");
  const screen = await readFile(new URL("../src/app/app/features/quran/QuranEssentialsScreen.jsx", import.meta.url), "utf8");

  assert.ok(homepage.indexOf("t.quranReadListen") < homepage.indexOf("t.selectedSurahs"));
  assert.ok(homepage.indexOf("t.selectedSurahs") < homepage.indexOf("t.library"));
  assert.match(copy, /selectedSurahs: "Selected Surahs"/);
  assert.match(copy, /selectedSurahs: "ಪ್ರಮುಖ ಸೂರತ್‌ಗಳು"/);
  assert.match(screen, /kn \? "ಪ್ರಮುಖ ಸೂರತ್‌ಗಳು ಮತ್ತು ಆಯತ್‌ಗಳು" : "Selected Surahs & Ayahs"/);
  assert.match(homepage, /`\/app\/quran\?surah=\$\{metadata\.number\}&ayah=1`/);
});
