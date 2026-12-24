import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { cleanupBackupManifest, cleanupProgress, DEVOTIONAL_OPERATION_BATCH_SIZE, MASTER_IMPORT_JOB_COLLECTION, nextCleanupStage } from "../src/lib/devotionalImportCheckpoints.js";

test("cleanup backup manifest covers each entry, revision, registry, audit and topic", () => {
  const manifest = cleanupBackupManifest({
    registryIds: ["registry-1"],
    entries: [{ contentId: "entry-1", revisionIds: ["rev-1", "rev-2"] }],
    auditIds: ["audit-1"],
    topicIds: ["topic-1"],
  });
  assert.equal(manifest.length, 6);
  assert.deepEqual(manifest.map((item) => item.kind), ["registry", "entry", "revision", "revision", "audit", "topic"]);
  assert.equal(manifest.find((item) => item.kind === "revision").revisionId, "rev-1");
});

test("API persists and resumes cleanup and master import cursors without raising timeout configuration", () => {
  const route = readFileSync(new URL("../src/app/api/admin/devotionals/master-import/route.js", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../src/components/devotionals/MasterDevotionalImportPanel.jsx", import.meta.url), "utf8");
  assert.match(route, /state: "backing_up"/);
  assert.match(route, /backupCursor: start \+ descriptors\.length/);
  assert.match(route, /state: "cleanup_in_progress"/);
  assert.match(route, /entryCursor: cursor/);
  assert.match(route, /MASTER_IMPORT_JOB_COLLECTION/);
  assert.match(route, /current\.data\(\)\.nextOffset !== offset/);
  assert.match(panel, /while \(!done\)/);
  assert.match(panel, /Resume master import/);
  assert.doesNotMatch(route, /maxDuration\s*=/);
});

test("cleanup progress is server-checkpoint based and each work request is capped at 20", () => {
  const plan = { registryIds: ["r1"], entries: [{ contentId: "e1", revisionIds: ["v1"] }], auditIds: [], topicIds: [] };
  const progress = cleanupProgress({ state: "cleanup_in_progress", backupCursor: 3, entryCursor: 0 }, plan);
  assert.equal(DEVOTIONAL_OPERATION_BATCH_SIZE, 20);
  assert.equal(progress.totalBackupRecords, 3);
  assert.equal(progress.backedUpRecords, 3);
  assert.equal(nextCleanupStage({ state: "cleanup_in_progress", entryCursor: 0 }, plan), "entries");
  assert.equal(nextCleanupStage({ state: "cleanup_in_progress", entryCursor: 1 }, plan), "complete");
  assert.equal(MASTER_IMPORT_JOB_COLLECTION, "devotional_master_import_jobs");
});
