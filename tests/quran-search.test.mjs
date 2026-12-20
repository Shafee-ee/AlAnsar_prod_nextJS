import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { normalizeQuranSearch, validateQuranDataset } from "../src/lib/quranLocalStore.js";
import { quranAyahContentId, searchQuran } from "../src/lib/quranSearch.js";
import { buildQuranSurahMetadata, canonicalSurahName, QURAN_SURAH_CANONICAL_NAMES } from "../src/lib/quranSurahMetadata.js";

const dataset = await readFile(new URL("../public/quran/quran.json", import.meta.url), "utf8").then(JSON.parse);

test("shared Surah metadata covers all bundled Surahs without changing their stable IDs", () => {
  validateQuranDataset(dataset);
  const metadata = buildQuranSurahMetadata(dataset.surahs);
  assert.equal(metadata.length, 114);
  assert.equal(QURAN_SURAH_CANONICAL_NAMES.length, 114);
  assert.equal(new Set(metadata.map(({ number }) => number)).size, 114);
  assert.deepEqual(metadata.map(({ number }) => number), Array.from({ length: 114 }, (_, index) => index + 1));
  assert.equal(new Set(metadata.map(({ number }) => quranAyahContentId(number, 1))).size, 114);
  for (const item of metadata) {
    const source = dataset.surahs[item.number - 1];
    assert.equal(item.canonicalName, canonicalSurahName(item.number));
    assert.equal(item.arabicName, source.nameAr);
    assert.equal(item.translatedMeaning, source.nameEn);
    assert.equal(item.ayahCount, source.ayahCount);
    assert.equal(item.revelationClassification, source.type);
    assert.ok(item.aliases.includes(source.nameTransliterated));
    assert.equal(quranAyahContentId(item.number, 1), `quran:${String(item.number).padStart(3, "0")}:001`);
  }
  assert.equal(quranAyahContentId(1, 1), "quran:001:001");
  assert.equal(quranAyahContentId(114, 6), "quran:114:006");
  assert.equal(dataset.schemaVersion, 1);
});

test("canonical names, verified aliases, Arabic names, translations and Surah numbers resolve locally", () => {
  for (const [query, number, canonical] of [
    ["Al Fatiha", 1, "Al-Fatihah"], ["Fatiha", 1, "Al-Fatihah"], ["Fatihah", 1, "Al-Fatihah"], ["AL FATIHA", 1, "Al-Fatihah"],
    ["Yaseen", 36, "Ya-Sin"], ["Yasin", 36, "Ya-Sin"], ["Ya Sin", 36, "Ya-Sin"],
    ["Baqara", 2, "Al-Baqarah"], ["Baqarah", 2, "Al-Baqarah"], ["Ali Imran", 3, "Ali 'Imran"],
    ["Rahman", 55, "Ar-Rahman"], ["Rehman", 55, "Ar-Rahman"],
    ["Mulk", 67, "Al-Mulk"], ["Al Mulk", 67, "Al-Mulk"],
    ["الفاتحة", 1, "Al-Fatihah"], ["The Opening", 1, "Al-Fatihah"], ["36", 36, "Ya-Sin"],
  ]) {
    const result = searchQuran(dataset, query);
    assert.equal(result[0]?.surah, number, query);
    assert.equal(result[0]?.ayah, 1, query);
    assert.equal(result[0]?.nameEn, canonical, query);
  }
  assert.equal(normalizeQuranSearch("Al-Fātiḥah"), normalizeQuranSearch("al fatihah"));
});

test("Surah-name and number plus Ayah queries validate the actual Ayah range", () => {
  for (const [query, surah, ayah] of [["Yaseen 12", 36, 12], ["Baqarah 255", 2, 255], ["36 12", 36, 12], ["الفاتحة 7", 1, 7]]) {
    const result = searchQuran(dataset, query);
    assert.equal(result.length, 1, query);
    assert.equal(result[0].surah, surah, query);
    assert.equal(result[0].ayah, ayah, query);
    assert.equal(result[0].contentId, quranAyahContentId(surah, ayah));
  }
  assert.deepEqual(searchQuran(dataset, "Yaseen 84"), []);
  assert.deepEqual(searchQuran(dataset, "Baqarah 287"), []);
  assert.deepEqual(searchQuran(dataset, "36 84"), []);
  assert.deepEqual(searchQuran(dataset, "999 1"), []);
});

test("empty, unmatched and existing Arabic verse-text searches behave locally", () => {
  assert.deepEqual(searchQuran(dataset, ""), []);
  assert.deepEqual(searchQuran(dataset, "no-such-surah-term"), []);
  assert.deepEqual(searchQuran(dataset, "115"), []);
  const verse = searchQuran(dataset, dataset.surahs[111].ayahs[0].text.split(" ").slice(-3).join(" "));
  assert.ok(verse.some(({ surah, ayah }) => surah === 112 && ayah === 1));
});
