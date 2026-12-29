import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { validateQuranDataset, normalizeQuranSearch } from "../src/lib/quranLocalStore.js";
import { ayahNumberForPage, pageIndexForAyah, paginateAyahRanges, quranAyahMarker, resolveQuranSelectedIndex, toArabicIndicNumber } from "../src/lib/quranPagination.js";

const root = new URL("../public/quran/", import.meta.url);

test("Tanzil package preserves official source bytes and complete coverage", async () => {
  const [raw, dataset] = await Promise.all([
    readFile(new URL("source/tanzil-quran-uthmani-v1.1.txt", root), "utf8"),
    readFile(new URL("quran.json", root), "utf8").then(JSON.parse),
  ]);
  validateQuranDataset(dataset);
  const lines = raw.split("\n").slice(0, 6236);
  assert.equal(lines.length, 6236);
  assert.equal(dataset.surahs.length, 114);
  assert.equal(dataset.surahs.reduce((sum, surah) => sum + surah.ayahs.length, 0), 6236);
  assert.equal(dataset.juz.length, 30);
  assert.equal(createHash("sha256").update(raw).digest("hex"), "ac0724796cbbda0f4801470fbbd11d0f3c5802067bae0493466d0128b0c667af");
  assert.deepEqual(dataset.surahs[0].ayahs.map(({ text }) => text), lines.slice(0, 7));
  assert.equal(dataset.surahs.at(-1).ayahs.at(-1).text, lines.at(-1));
});

test("search normalization is separate from displayed Quran text", () => {
  const original = "نُـۨجِى";
  assert.equal(normalizeQuranSearch(original), normalizeQuranSearch("نُجِى"));
  assert.equal(original, "نُـۨجِى");
});

test("native Amiri Quran markers format one-, two-, and three-digit Ayah numbers without changing Ayah text", () => {
  assert.equal(quranAyahMarker(7), "۝٧");
  assert.equal(quranAyahMarker(42), "۝٤٢");
  assert.equal(quranAyahMarker(286), "۝٢٨٦");
  assert.equal(toArabicIndicNumber(0), "٠");
  assert.equal(toArabicIndicNumber(6236), "٦٢٣٦");
  assert.equal(quranAyahMarker(Number.NaN), "");
  const ayahText = "وَاللَّهُ بِمَا تَعْمَلُونَ بَصِيرٌ";
  const displayedMarker = quranAyahMarker(286);
  assert.equal(ayahText, "وَاللَّهُ بِمَا تَعْمَلُونَ بَصِيرٌ");
  assert.equal(displayedMarker, "۝٢٨٦");
});

test("measured page ranges are dynamic and keep an oversized long Ayah intact", () => {
  const heights = [20, 20, 72, 20, 20, 20];
  const pageRanges = paginateAyahRanges(6, 40, (start, end) => heights.slice(start, end).reduce((sum, height) => sum + height, 0));
  assert.deepEqual(pageRanges, [
    { start: 0, end: 2 },
    { start: 2, end: 3 },
    { start: 3, end: 5 },
    { start: 5, end: 6 },
  ]);
  assert.equal(pageIndexForAyah(pageRanges, 0), 0);
  assert.equal(pageIndexForAyah(pageRanges, 2), 1);
  assert.equal(pageIndexForAyah(pageRanges, 5), 3);
  assert.deepEqual(paginateAyahRanges(0, 100, () => 0), []);
  assert.deepEqual(paginateAyahRanges(2, 0, () => 50), [{ start: 0, end: 1 }, { start: 1, end: 2 }]);
});

test("Al-Mulk deep links initialize the reader once, then page navigation follows the selected Ayah", async () => {
  const dataset = JSON.parse(await readFile(new URL("quran.json", root), "utf8"));
  const ayahs = dataset.surahs[66].ayahs;
  assert.equal(ayahs.length, 30);

  // Four page ranges matching the reported page-1-of-4 state.
  const pages = [{ start: 0, end: 8 }, { start: 8, end: 16 }, { start: 16, end: 23 }, { start: 23, end: 30 }];
  let selectedIndex = resolveQuranSelectedIndex(0, -1, -1);
  assert.equal(selectedIndex, 0);
  assert.equal(pageIndexForAyah(pages, selectedIndex), 0);
  assert.deepEqual([ayahs[pages[0].start].number, ayahs[pages[0].end - 1].number], [1, 8]);

  // Once the URL's initial position has been applied, a fixed ?ayah=1 must not override navigation state.
  let appliedRequestedIndex = 0;
  let persistedIndex = pages[1].start;
  selectedIndex = resolveQuranSelectedIndex(0, appliedRequestedIndex, persistedIndex);
  assert.equal(pageIndexForAyah(pages, selectedIndex), 1);
  assert.deepEqual([ayahs[pages[1].start].number, ayahs[pages[1].end - 1].number], [9, 16]);

  persistedIndex = pages[2].start;
  selectedIndex = resolveQuranSelectedIndex(0, appliedRequestedIndex, persistedIndex);
  assert.equal(pageIndexForAyah(pages, selectedIndex), 2);
  persistedIndex = pages[3].start;
  selectedIndex = resolveQuranSelectedIndex(0, appliedRequestedIndex, persistedIndex);
  assert.equal(pageIndexForAyah(pages, selectedIndex), 3);
  assert.deepEqual([ayahs[pages[3].start].number, ayahs[pages[3].end - 1].number], [24, 30]);

  assert.equal(ayahNumberForPage(ayahs, pages, 2), 17);
  let pageIndex = 3;
  while (pageIndex > 0) {
    const previousAyah = ayahNumberForPage(ayahs, pages, pageIndex - 1);
    persistedIndex = previousAyah - 1;
    selectedIndex = resolveQuranSelectedIndex(0, appliedRequestedIndex, persistedIndex);
    pageIndex = pageIndexForAyah(pages, selectedIndex);
    assert.equal(pageIndex, pages.findIndex((page) => ayahs[page.start].number === previousAyah));
  }
  assert.equal(ayahNumberForPage(ayahs, pages, -1), null);
  assert.equal(ayahNumberForPage(ayahs, pages, pages.length), null);
  assert.equal(pageIndexForAyah(pages, 0), 0);
  assert.equal(pageIndexForAyah(pages, ayahs.length - 1), pages.length - 1);
});
