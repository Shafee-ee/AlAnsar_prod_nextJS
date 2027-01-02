import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { versePresentation } from "../src/app/app/features/quran/ornaments/versePresentation.js";

const { surahs } = JSON.parse(readFileSync(new URL("../public/quran/quran.json", import.meta.url)));

test("ornament presentation preserves every character and each complete final word", () => {
  let headings = 0;
  let openings = 0;
  for (const surah of surahs) {
    for (const ayah of surah.ayahs) {
      const { heading, opening, body, lastWord } = versePresentation({ ...ayah, surah: surah.number, surahNameAr: surah.nameAr });
      assert.equal(heading, ayah.number === 1 ? `سورة ${surah.nameAr}` : null);
      assert.equal(Boolean(opening), ayah.number === 1 && ![1, 9].includes(surah.number));
      assert.match(lastWord, /^\S+$/u);
      assert.equal((opening ? opening + " " : "") + body + lastWord, ayah.text);
      headings += Number(Boolean(heading));
      openings += Number(Boolean(opening));
    }
  }
  assert.equal(headings, 114);
  assert.equal(openings, 112);
});
