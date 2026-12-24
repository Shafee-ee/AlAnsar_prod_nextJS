import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditMasterDevotionalDataset, masterDatasetDigest, masterExternalSourceId, masterTopicId, readMasterDevotionalDataset } from "../src/lib/masterDevotionalDataset.js";
import { topicsUsedByPublishedItems } from "../src/lib/devotionalReleaseTopicFilter.js";

const dataset = readMasterDevotionalDataset();

test("master dataset validates all 321 drafts and 24 bilingual category topics", () => {
  const audit = auditMasterDevotionalDataset(dataset);
  assert.equal(audit.valid, true, audit.errors.join("; "));
  assert.equal(audit.entryCount, 321);
  assert.equal(audit.topicCount, 24);
  assert.equal(audit.structuredWorksKeptSeparate, 3);
  assert.deepEqual(audit.entryCountsByCategory, { adkar: 107, dua: 89, swalath: 5, aurad: 0, prayer: 96, moulid: 0, "qasida-baith": 0, "rathib-mala": 0, jalsa: 1, "hajj-umrah": 17, ramadan: 6 });
  assert.equal(audit.entriesWithSourceReference, 317);
  assert.equal(audit.entriesMissingSourceReference, 4);
  assert.equal(audit.duplicateRecordIds, 0);
  assert.equal(audit.duplicateArabicTextGroups, 0);
});

test("stable source/topic identifiers and dataset digest are repeat-safe", () => {
  assert.match(masterExternalSourceId(dataset.entries[0].recordId), /^masterv1_[a-f0-9]{64}$/);
  assert.equal(masterExternalSourceId(dataset.entries[0].recordId), masterExternalSourceId(dataset.entries[0].recordId));
  assert.equal(masterTopicId("adkar", "daily-life"), "masterv1_adkar_daily-life");
  assert.equal(masterDatasetDigest(dataset), masterDatasetDigest(dataset));
});

test("published release topics omit catalogs without a published entry", () => {
  const topics = [{ topicId: "empty", categoryId: "adkar" }, { topicId: "used", categoryId: "dua" }];
  const entries = [{ contentId: "dv_a", topicId: "used" }];
  assert.deepEqual(topicsUsedByPublishedItems(topics, entries), [topics[1]]);
});

test("master import route requires dry-run approval and has no translation dependency", () => {
  const route = readFileSync(new URL("../src/app/api/admin/devotionals/master-import/route.js", import.meta.url), "utf8");
  const adminPage = readFileSync(new URL("../src/app/admin/devotionals/page.jsx", import.meta.url), "utf8");
  assert.match(route, /DRY_RUN_APPROVAL_REQUIRED/);
  assert.match(route, /createDevotionalDraft/);
  assert.match(route, /masterExternalSourceId\(record\.recordId\)/);
  assert.match(route, /result\.alreadyImported/);
  assert.match(route, /textArabic: record\.textArabic/);
  assert.match(route, /MASTER_IMPORT_BATCH_LIMIT/);
  assert.doesNotMatch(route, /geminiTranslate|translation API/i);
  assert.match(route, /cleanup-open-azkar/);
  assert.match(route, /backup_complete/);
  assert.match(adminPage, /MasterDevotionalImportPanel/);
  assert.doesNotMatch(adminPage, /OpenAzkarImportPanel|External dataset import/);
});
