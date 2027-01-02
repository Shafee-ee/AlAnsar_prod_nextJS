import test from "node:test";
import assert from "node:assert/strict";
import { quranReaderHref } from "../src/lib/quranReaderNavigation.js";
import { resolveQuranBookmark } from "../src/lib/quranBookmarkContent.js";

test("Quran destinations preserve the requested Surah and Ayah on the Mushaf route", () => {
  assert.equal(quranReaderHref(2, 255), "/app/quran/read?surah=2&ayah=255");
  assert.equal(quranReaderHref(67), "/app/quran/read?surah=67&ayah=1");
  assert.equal(quranReaderHref("9", "128"), "/app/quran/read?surah=9&ayah=128");
  assert.equal(quranReaderHref(0, 1), null);
  assert.equal(quranReaderHref(115, 1), null);
  assert.equal(quranReaderHref(1, 0), null);
});

test("existing Surah and Ayah bookmarks open the same canonical destination in the Mushaf", () => {
  assert.equal(resolveQuranBookmark("quran:002:001").href, "/app/quran/read?surah=2&ayah=1");
  assert.equal(resolveQuranBookmark("quran:067:030").href, "/app/quran/read?surah=67&ayah=30");
});
