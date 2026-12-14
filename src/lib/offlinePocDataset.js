export const OFFLINE_POC_DB_NAME = "sc002-offline-poc-content";
export const OFFLINE_POC_DB_VERSION = 1;
export const OFFLINE_POC_DATASET_URL = "/sc002-offline-poc/dataset-v1.json";
export const OFFLINE_POC_SCHEMA_VERSION = 1;

const stores = Object.freeze({ generations: "generations", metadata: "metadata", state: "state" });

function fail(message) {
  throw new Error(`Offline POC dataset invalid: ${message}`);
}

export function hasIndexedDb() {
  return typeof window !== "undefined" && "indexedDB" in window;
}

export function validateOfflinePocDataset(dataset) {
  if (!dataset || dataset.schemaVersion !== OFFLINE_POC_SCHEMA_VERSION) fail("unsupported schema");
  if (typeof dataset.contentVersion !== "string" || !dataset.contentVersion) fail("missing content version");
  if (typeof dataset.source !== "string" || !dataset.source.includes("synthetic")) fail("content is not marked synthetic");
  if (!Array.isArray(dataset.entries) || !dataset.entries.length) fail("missing entries");
  const ids = new Set();
  let previousOrder = 0;
  dataset.entries.forEach((entry) => {
    if (!entry || typeof entry.id !== "string" || ids.has(entry.id)) fail("duplicate or missing entry ID");
    if (!entry.id.startsWith("synthetic-")) fail("non-synthetic entry ID");
    if (typeof entry.headingEn !== "string" || typeof entry.headingKn !== "string") fail("missing headings");
    if (typeof entry.syntheticText !== "string" || !entry.syntheticText.includes("SYNTHETIC TEST CONTENT")) fail("unmarked text");
    if (!Number.isInteger(entry.displayOrder) || entry.displayOrder <= previousOrder) fail("invalid display order");
    ids.add(entry.id);
    previousOrder = entry.displayOrder;
  });
  return dataset;
}

function openDatabase() {
  if (!hasIndexedDb()) return Promise.reject(new Error("IndexedDB is unavailable"));
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(OFFLINE_POC_DB_NAME, OFFLINE_POC_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(stores.generations)) db.createObjectStore(stores.generations, { keyPath: "version" });
      if (!db.objectStoreNames.contains(stores.metadata)) db.createObjectStore(stores.metadata, { keyPath: "key" });
      if (!db.objectStoreNames.contains(stores.state)) db.createObjectStore(stores.state, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
  });
}

function requestValue(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("IndexedDB request failed"));
  });
}

export async function readOfflinePocSnapshot() {
  const db = await openDatabase();
  const metadata = await requestValue(db.transaction(stores.metadata, "readonly").objectStore(stores.metadata).get("activeGeneration"));
  if (!metadata?.version) return null;
  return requestValue(db.transaction(stores.generations, "readonly").objectStore(stores.generations).get(metadata.version));
}

export async function readOfflinePocState() {
  const db = await openDatabase();
  return requestValue(db.transaction(stores.state, "readonly").objectStore(stores.state).get("reader"));
}

export async function writeOfflinePocState(state) {
  const db = await openDatabase();
  const transaction = db.transaction(stores.state, "readwrite");
  transaction.objectStore(stores.state).put({ key: "reader", ...state });
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("IndexedDB state write failed"));
  });
}

export async function writeOfflinePocSnapshot(dataset, syncedAt = new Date().toISOString()) {
  validateOfflinePocDataset(dataset);
  const db = await openDatabase();
  const transaction = db.transaction([stores.generations, stores.metadata], "readwrite");
  transaction.objectStore(stores.generations).put({ version: dataset.contentVersion, ...dataset, syncedAt });
  transaction.objectStore(stores.metadata).put({ key: "activeGeneration", version: dataset.contentVersion, syncedAt });
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve({ version: dataset.contentVersion, syncedAt });
    transaction.onerror = () => reject(transaction.error || new Error("IndexedDB snapshot write failed"));
  });
}

export async function clearOfflinePocStorage() {
  if (!hasIndexedDb()) return;
  await new Promise((resolve, reject) => {
    const request = window.indexedDB.deleteDatabase(OFFLINE_POC_DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error("IndexedDB delete failed"));
    request.onblocked = () => reject(new Error("IndexedDB delete is blocked"));
  });
}

export { stores as OFFLINE_POC_STORES };
