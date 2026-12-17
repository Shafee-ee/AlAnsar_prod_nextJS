import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { validateQuranDataset, normalizeQuranSearch } from "../src/lib/quranLocalStore.js";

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
