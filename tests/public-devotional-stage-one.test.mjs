import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { devotionalReaderText } from "../src/lib/devotionalReaderText.js";

test("structured devotional copy retains chapter, verses, repetition and chorus context", () => {
  const text = devotionalReaderText({ moulidBlocks: [
    { type: "prose", chapterNumber: 1, chapterHeadingEn: "Opening", chapterHeadingKn: "ಆರಂಭ", text: "اَلْحَمْدُ لِلَّهِ", rows: [{ arabic: "اَلْحَمْدُ لِلَّهِ", repeatCount: 3 }] },
    { type: "baith", chapterNumber: 1, rows: [{ left: "يس", right: "طه", repeatCount: 2, chorus: true }] },
    { type: "prose", chapterNumber: 2, chapterHeadingEn: "Closing", chapterHeadingKn: "ಮುಕ್ತಾಯ", text: "آمين", rows: [{ arabic: "آمين" }] },
  ] }, "en");
  assert.match(text, /Opening/);
  assert.match(text, /× 3/);
  assert.match(text, /يس ۞ طه × 2 · Chorus/);
  assert.match(text, /Closing/);
  assert.equal((text.match(/Opening/g) || []).length, 1);
});

test("public devotional UI persists local collection context and exposes only Stage 1 controls", async () => {
  const library = await readFile(new URL("../src/app/app/features/devotionals/DevotionalLibrary.jsx", import.meta.url), "utf8");
  const reader = await readFile(new URL("../src/components/ArabicReader.jsx", import.meta.url), "utf8");
  const page = await readFile(new URL("../src/app/app/library/[contentId]/page.jsx", import.meta.url), "utf8");
  assert.match(library, /savedDevotionalIds/);
  assert.match(library, /libraryScrollY/);
  assert.match(library, /toggleSavedDevotionalId/);
  assert.match(reader, /navigator\.share/);
  assert.match(reader, /navigator\.clipboard\.writeText/);
  assert.match(reader, /autoScrollSpeed/);
  assert.match(reader, /Focus reading/);
  assert.match(page, /item\.topicId === state\.selectedTopicId/);
  assert.doesNotMatch(library + reader, /recitation target|My Routine|prayer-relative reminder/i);
});
