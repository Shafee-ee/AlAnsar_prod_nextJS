import assert from "node:assert/strict";
import test from "node:test";
import { getSurahArtworkFamily, SURAH_ARTWORK_ASSIGNMENTS, SURAH_ARTWORK_FAMILIES } from "../src/lib/quranArtwork.js";

test("all 114 Surahs have stable assignments balanced across the six approved families", () => {
  const counts = new Map(SURAH_ARTWORK_FAMILIES.map(({ id }) => [id, 0]));
  const firstPass = Array.from({ length: 114 }, (_, index) => getSurahArtworkFamily(index + 1).id);
  for (const number of Array.from({ length: 114 }, (_, index) => index + 1)) {
    const family = getSurahArtworkFamily(number);
    assert.equal(SURAH_ARTWORK_ASSIGNMENTS[number], family);
    counts.set(family.id, counts.get(family.id) + 1);
  }
  assert.equal(new Set(firstPass).size, 6);
  assert.deepEqual([...counts.values()], [19, 19, 19, 19, 19, 19]);
  assert.deepEqual(firstPass, Array.from({ length: 114 }, (_, index) => getSurahArtworkFamily(index + 1).id));
  assert.deepEqual(SURAH_ARTWORK_FAMILIES.map(({ start, end }) => [start, end]), [
    ["#081C36", "#69B9CC"], ["#092E29", "#8BBF9F"], ["#21152F", "#BD91BD"],
    ["#493525", "#D9BC8C"], ["#111827", "#647DA8"], ["#492C36", "#D3A39A"],
  ]);
});
