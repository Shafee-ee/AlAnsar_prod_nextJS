import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readOpenAzkarDataset } from "../src/lib/openAzkarDataset.js";
import { DEVOTIONAL_CATEGORIES } from "../src/lib/devotionalCategories.js";

test("pinned Open Azkar candidate has stable IDs, Arabic and preserved topic groups", () => {
  const { audit, entries, topics, sourceCommit } = readOpenAzkarDataset();
  assert.equal(sourceCommit, "e88933583a2348c4d60e766de682a1d30193f785");
  assert.equal(audit.files.adhkarGroups, 133);
  assert.equal(audit.candidates, 392);
  assert.equal(audit.missingReferences, 352);
  assert.equal(audit.missingRepetitionCounts, 102);
  assert.equal(audit.excludedNamesOfAllah, 82);
  assert.equal(audit.sourceIdsUnique, true);
  assert.equal(audit.sourceIdsValid, true);
  assert.equal(audit.invalidRepetitionCounts, 0);
  assert.equal(audit.allArabicNonEmpty, true);
  assert.equal(topics.length, 136);
  assert.deepEqual(new Set(entries.map((entry) => entry.categoryId)), new Set(["adkar", "dua"]));
  assert.equal(DEVOTIONAL_CATEGORIES.length, 11);
  const source = JSON.parse(readFileSync(new URL("../data/devotional/open-azkar/1_athkar.json", import.meta.url), "utf8"));
  const first = entries[0];
  assert.equal(first.textArabic, source[first.sourceTopic][0].text);
  assert.equal(first.repetitionCount, source[first.sourceTopic][0].counter);
});

test("dataset license file contains upstream CC0 declaration and dry run is offline", () => {
  const license = readFileSync(new URL("../data/devotional/open-azkar/LICENSE", import.meta.url), "utf8");
  assert.match(license, /CC0 1\.0 Universal/);
  const route = readFileSync(new URL("../src/app/api/admin/devotionals/external-import/route.js", import.meta.url), "utf8");
  const dryRunHandler = route.split("export const GET")[1]?.split("export const POST")[0] || "";
  assert.doesNotMatch(dryRunHandler, /geminiTranslateBatch|adminDB\.runTransaction|createDevotionalDraft/);
});

test("external import uses stable source IDs, preserves existing records and Arabic", () => {
  const route = readFileSync(new URL("../src/app/api/admin/devotionals/external-import/route.js", import.meta.url), "utf8");
  assert.match(route, /entry:\$\{sourceId\}/);
  assert.match(route, /DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION/);
  assert.match(route, /alreadyImported: existing\.exists/);
  assert.match(route, /textArabic: record\.textArabic/);
  assert.match(route, /current\.labelEn/);
  assert.match(route, /current\.labelKn/);
  assert.match(route, /retryOffset/);
  assert.doesNotMatch(route, /entry_\$\{index\}/);
});
