import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { classifyOpenAzkarTopicCleanup, isUnmodifiedOpenAzkarTopic } from "../src/lib/openAzkarTopicCleanup.js";

test("recognizes untouched topics from the legacy Open Azkar importer without updatedBy", () => {
  assert.equal(isUnmodifiedOpenAzkarTopic({
    topicId: "openazkar_abc123",
    source: "open-azkar",
    sourceTopicOriginal: "أذكار الصباح",
    createdBy: "legacy-import-admin",
    active: true,
  }), true);
});

test("keeps manually created, edited and referenced topics out of cleanup", () => {
  const topics = [
    { topicId: "openazkar_unused", source: "open-azkar", sourceTopicOriginal: "Group A", createdBy: "importer", active: true },
    { topicId: "openazkar_edited", source: "open-azkar", sourceTopicOriginal: "Group B", createdBy: "importer", updatedBy: "editor", topicRevision: 2, active: true },
    { topicId: "openazkar_edited-by-creator", source: "open-azkar", sourceTopicOriginal: "Group B2", createdBy: "importer", updatedBy: "importer", active: true },
    { topicId: "openazkar_referenced", source: "open-azkar", sourceTopicOriginal: "Group C", createdBy: "importer", active: true },
    { topicId: "manual-topic", source: "manual", sourceTopicOriginal: "Group D", createdBy: "editor", active: true },
  ];
  const entries = [{ contentId: "retained-entry", topicId: "openazkar_referenced" }];
  const result = classifyOpenAzkarTopicCleanup(topics, entries, new Set());
  assert.deepEqual(result.eligible.map((topic) => topic.topicId), ["openazkar_unused"]);
  assert.deepEqual(result.blockedReasons, { "edited-or-versioned": 2, "referenced-by-preserved-entry": 1 });
  assert.deepEqual(result.openAzkarTopics.map((topic) => topic.topicId), ["openazkar_unused", "openazkar_edited", "openazkar_edited-by-creator", "openazkar_referenced"]);
});

test("only ignores references belonging to entries that are in the cleanup set", () => {
  const topics = [{ topicId: "openazkar_used", source: "open-azkar", sourceTopicOriginal: "Group", createdBy: "importer", active: true }];
  const entries = [{ contentId: "eligible-entry", topicId: "openazkar_used" }];
  assert.equal(classifyOpenAzkarTopicCleanup(topics, entries, new Set(["eligible-entry"])).eligible.length, 1);
});

test("master import panel exposes cleanup state to admins while server keeps superadmin enforcement", () => {
  const panel = readFileSync(new URL("../src/components/devotionals/MasterDevotionalImportPanel.jsx", import.meta.url), "utf8");
  const route = readFileSync(new URL("../src/app/api/admin/devotionals/master-import/route.js", import.meta.url), "utf8");
  assert.match(panel, /Superadmin approval required for cleanup/);
  assert.match(panel, /importedTopicsFound/);
  assert.match(route, /actor\.role !== ROLE\.SUPERADMIN/);
  assert.match(route, /transaction\.get\(adminDB\.collection\(DEVOTIONAL_COLLECTION\)/);
});
