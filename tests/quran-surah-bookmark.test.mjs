import assert from "node:assert/strict";
import test from "node:test";
import { parseQuranBookmarkId, quranSurahBookmarkId } from "../src/lib/contentIdentifiers.js";
import { resolveQuranBookmark } from "../src/lib/quranBookmarkContent.js";

test("whole-Surah bookmark identity is distinct from existing Ayah identifiers", () => {
  assert.equal(quranSurahBookmarkId(1), "quran-surah:001");
  assert.equal(quranSurahBookmarkId(36), "quran-surah:036");
  assert.equal(quranSurahBookmarkId(114), "quran-surah:114");
  assert.equal(quranSurahBookmarkId(115), null);
  assert.deepEqual(parseQuranBookmarkId("quran-surah:036"), { kind: "surah", surah: 36 });
  assert.deepEqual(parseQuranBookmarkId("quran:036:012"), { kind: "ayah", surah: 36, ayah: 12 });
  assert.notEqual(quranSurahBookmarkId(36), "quran:036:001");
  assert.equal(parseQuranBookmarkId("quran-surah:000"), null);
  assert.equal(parseQuranBookmarkId("quran-surah:115"), null);
  assert.equal(parseQuranBookmarkId("quran:036:000"), null);
  assert.deepEqual(resolveQuranBookmark("quran-surah:036"), {
    type: "quran", id: "quran-surah:036", contentKind: "surah", surahNumber: 36,
    title: "Ya-Sin", href: "/app/quran/read?surah=36&ayah=1",
  });
  assert.deepEqual(resolveQuranBookmark("quran:036:012"), {
    type: "quran", id: "quran:036:012", contentKind: "ayah", surahNumber: 36, ayahNumber: 12,
    title: "Ya-Sin 12", href: "/app/quran/read?surah=36&ayah=12",
  });
  assert.equal(resolveQuranBookmark("quran-surah:115"), null);
});
