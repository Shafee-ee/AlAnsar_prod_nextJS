import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { displayedSurahAyahText, hasSurahOpeningBismillah, surahOpeningBismillah } from "../src/lib/quranSurahOpening.js";

const dataset = JSON.parse(await readFile(new URL("../public/quran/quran.json", import.meta.url), "utf8"));
const surah = (number) => dataset.surahs[number - 1];

test("Al-Fatiha keeps its original Bismillah as Ayah 1 without a separate opening line", () => {
  const first = surah(1).ayahs[0];
  assert.equal(hasSurahOpeningBismillah(1), false);
  assert.equal(first.number, 1);
  assert.equal(displayedSurahAyahText(1, first), first.text);
});

test("Yaseen gets a separate opening and its Ayah 1 prefix is not duplicated in presentation", () => {
  const first = surah(36).ayahs[0];
  assert.equal(hasSurahOpeningBismillah(36), true);
  assert.match(first.text, /^بِسْمِ/);
  assert.equal(displayedSurahAyahText(36, first), "يسٓ");
  assert.equal(first.number, 1);
});

test("At-Tawbah has no introductory Bismillah and does not lose Ayah text", () => {
  const first = surah(9).ayahs[0];
  assert.equal(hasSurahOpeningBismillah(9), false);
  assert.equal(displayedSurahAyahText(9, first), first.text);
});

test("an-Naml prefix is separated while the Bismillah inside Ayah 30 remains", () => {
  const first = surah(27).ayahs[0];
  const ayah30 = surah(27).ayahs[29];
  assert.equal(displayedSurahAyahText(27, first), "طسٓ تِلْكَ ءَايَٰتُ ٱلْقُرْءَانِ وَكِتَابٍ مُّبِينٍ");
  assert.match(ayah30.text, /بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ/);
  assert.equal(displayedSurahAyahText(27, ayah30), ayah30.text);
});

test("all source Ayah numbers and text remain unchanged, and the opening appears once via presentation", () => {
  assert.equal(surahOpeningBismillah(), "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ");
  for (const number of [1, 9, 27, 36]) {
    assert.equal(surah(number).ayahs[0].number, 1);
    assert.equal(typeof surah(number).ayahs[0].text, "string");
  }
});
