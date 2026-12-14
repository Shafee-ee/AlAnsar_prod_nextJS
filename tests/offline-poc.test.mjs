import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  OFFLINE_POC_DATASET_URL,
  OFFLINE_POC_DB_NAME,
  hasIndexedDb,
  validateOfflinePocDataset,
} from "../src/lib/offlinePocDataset.js";

const datasetUrl = new URL("../public/sc002-offline-poc/dataset-v1.json", import.meta.url);

test("offline POC dataset is synthetic, ordered and local", async () => {
  const dataset = JSON.parse(await readFile(datasetUrl, "utf8"));
  const validated = validateOfflinePocDataset(dataset);
  assert.equal(validated.contentVersion, "synthetic-v1");
  assert.equal(validated.entries.length, 3);
  assert.deepEqual(validated.entries.map(({ id }) => id), [
    "synthetic-entry-1", "synthetic-entry-2", "synthetic-entry-3",
  ]);
  assert.ok(validated.entries.every(({ syntheticText }) => syntheticText.includes("SYNTHETIC TEST CONTENT")));
  assert.equal(OFFLINE_POC_DATASET_URL, "/sc002-offline-poc/dataset-v1.json");
  assert.equal(OFFLINE_POC_DB_NAME, "sc002-offline-poc-content");
});

test("offline POC validation rejects non-synthetic or unordered content", () => {
  assert.throws(() => validateOfflinePocDataset({
    schemaVersion: 1,
    contentVersion: "bad",
    source: "production content",
    entries: [],
  }), /synthetic/);
});

test("IndexedDB is not assumed to exist in the Node test environment", () => {
  assert.equal(hasIndexedDb(), false);
});
