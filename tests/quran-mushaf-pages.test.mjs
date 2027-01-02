import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import dataset from "../public/quran/quran.json" with { type: "json" };
import { quranAyahContentId } from "../src/lib/quranSearch.js";
import { displayedSurahAyahText, hasSurahOpeningBismillah, surahOpeningBismillah } from "../src/lib/quranSurahOpening.js";
import {
  buildQuranMushafPages,
  quranMushafAdjacentPageIndex,
  quranMushafPageIndexForAyah,
  quranMushafPageIndexForEntryId,
  quranMushafPageIndexForGlobalIndex,
  quranMushafRtlSwipeStep,
  validateQuranMushafPageStarts,
} from "../src/lib/quranMushafPages.js";
import { QURAN_MUSHAF_PAGE_STARTS } from "../src/lib/quranMushafPageStarts.js";

const xml = await readFile(new URL("../public/quran/source/tanzil-quran-data.xml", import.meta.url), "utf8");
const sourceStarts = [...xml.matchAll(/<page index="(\d+)" sura="(\d+)" aya="(\d+)"\s*\/>/g)]
  .map((match) => [Number(match[2]), Number(match[3])]);
const pages = buildQuranMushafPages(dataset);

test("all 604 page boundaries match retained Tanzil metadata and resolve to dataset Ayahs", () => {
  assert.equal(sourceStarts.length, 604);
  assert.deepEqual(QURAN_MUSHAF_PAGE_STARTS, sourceStarts);
  const validated = validateQuranMushafPageStarts(dataset);
  assert.equal(validated.length, 604);
  assert.deepEqual(validated[0], { pageNumber: 1, surah: 1, ayah: 1, globalIndex: 0 });
  assert.equal(validated[603].pageNumber, 604);
});

test("canonical pages cover all 6,236 Ayahs once, in order, with no gaps or duplicates", () => {
  assert.equal(pages.length, 604);
  const covered = pages.flatMap((page) => page.ayahs);
  assert.equal(covered.length, 6236);
  assert.deepEqual(covered.map((ayah) => ayah.globalIndex), Array.from({ length: 6236 }, (_, index) => index + 1));
  covered.forEach((ayah, index) => {
    const sourceSurah = dataset.surahs[ayah.surah - 1];
    const sourceAyah = sourceSurah.ayahs[ayah.number - 1];
    assert.equal(ayah.text, sourceAyah.text, `Ayah text preserved at ${ayah.surah}:${ayah.number}`);
    assert.equal(ayah.globalIndex, sourceAyah.globalIndex, `stable dataset identifier preserved at index ${index + 1}`);
  });
  assert.deepEqual(pages[0].ayahs.at(-1).globalIndex, 7);
  assert.deepEqual(pages[1].ayahs[0].globalIndex, 8);
});

test("pages include multiple Surahs and identify Juz transitions, including pages 1, 2, 299 and 604", () => {
  assert.deepEqual([1, 2, 299, 604].map((number) => pages[number - 1].number), [1, 2, 299, 604]);
  assert.ok(pages.some((page) => page.surahNumbers.length > 1));
  assert.ok(pages.some((page) => page.juzNumbers.length > 1));
  for (const juz of dataset.juz) {
    const pageIndex = quranMushafPageIndexForAyah(pages, juz.surah, juz.ayah);
    assert.ok(pageIndex >= 0, `Juz ${juz.number} starts inside a canonical page`);
    assert.ok(pages[pageIndex].juzNumbers.includes(juz.number), `Juz ${juz.number} is represented in the page header`);
  }
  const finalPage = pages.at(-1);
  assert.deepEqual([finalPage.ayahs[0].surah, finalPage.ayahs[0].number], [112, 1]);
  assert.deepEqual([finalPage.ayahs.at(-1).surah, finalPage.ayahs.at(-1).number], [114, 6]);
});

test("Surah and Ayah deep links and existing persisted content IDs resolve to canonical pages", () => {
  const id = quranAyahContentId(9, 1);
  const pageIndex = quranMushafPageIndexForEntryId(pages, id);
  assert.equal(pageIndex, quranMushafPageIndexForAyah(pages, 9, 1));
  assert.equal(quranMushafPageIndexForGlobalIndex(pages, dataset.surahs[8].ayahs[0].globalIndex), pageIndex);
  assert.ok(pages[pageIndex].ayahs.some((ayah) => quranAyahContentId(ayah.surah, ayah.number) === id));
  assert.equal(quranMushafPageIndexForEntryId(pages, "invalid"), -1);
  assert.ok(quranMushafPageIndexForAyah(pages, 2, 142) >= 0);
});

test("Bismillah rendering preserves source text and applies the existing Surah exceptions", () => {
  assert.equal(hasSurahOpeningBismillah(1), false);
  assert.equal(hasSurahOpeningBismillah(9), false);
  assert.equal(hasSurahOpeningBismillah(2), true);
  assert.ok(surahOpeningBismillah());
  const alBaqarahAyahOne = dataset.surahs[1].ayahs[0];
  assert.equal(displayedSurahAyahText(2, alBaqarahAyahOne).startsWith("الٓمٓ"), true);
  assert.equal(displayedSurahAyahText(1, dataset.surahs[0].ayahs[0]), dataset.surahs[0].ayahs[0].text);
  assert.equal(displayedSurahAyahText(9, dataset.surahs[8].ayahs[0]), dataset.surahs[8].ayahs[0].text);
});

test("RTL swipe step advances on right, returns on left, ignores vertical and short gestures", () => {
  assert.equal(quranMushafRtlSwipeStep(80, 4), 1);
  assert.equal(quranMushafRtlSwipeStep(-80, 4), -1);
  assert.equal(quranMushafRtlSwipeStep(20, 3), 0);
  assert.equal(quranMushafRtlSwipeStep(90, 100), 0);
});

test("page navigation is clamped at the first and final canonical pages", () => {
  assert.equal(quranMushafAdjacentPageIndex(0, -1), 0);
  assert.equal(quranMushafAdjacentPageIndex(0, 1), 1);
  assert.equal(quranMushafAdjacentPageIndex(603, 1), 603);
  assert.equal(quranMushafAdjacentPageIndex(603, -1), 602);
});
