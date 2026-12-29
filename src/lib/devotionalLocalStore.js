import { validateMoulidBlocks } from "./devotionalStructure.js";
import { richTextDocumentToPlainText, validateRichTextDocument } from "./richText.js";
import { DEVOTIONAL_CATEGORIES, canonicalDevotionalCategoryId } from "./devotionalCategories.js";

export const DEVOTIONAL_LOCAL_DB = "alansar-devotional-library";
export const DEVOTIONAL_LOCAL_VERSION = 1;
const stores = { generations: "generations", metadata: "metadata", state: "state" };

function requestValue(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error || new Error("Local devotional storage request failed"));
  });
}

function openDatabase() {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.reject(new Error("IndexedDB is unavailable"));
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DEVOTIONAL_LOCAL_DB, DEVOTIONAL_LOCAL_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(stores.generations)) db.createObjectStore(stores.generations, { keyPath: "releaseId" });
      if (!db.objectStoreNames.contains(stores.metadata)) db.createObjectStore(stores.metadata, { keyPath: "key" });
      if (!db.objectStoreNames.contains(stores.state)) db.createObjectStore(stores.state, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB unavailable"));
  });
}

export function validateDevotionalSnapshot(snapshot) {
  if (!snapshot || snapshot.schemaVersion !== 1 || typeof snapshot.releaseId !== "string" || !snapshot.releaseId
    || !Number.isInteger(snapshot.releaseNumber) || snapshot.releaseNumber < 1 || !Array.isArray(snapshot.categories)
    || snapshot.categories.length !== 11 || !Array.isArray(snapshot.entries)) throw new Error("The devotional snapshot is invalid");
  const categories = new Set(snapshot.categories.map((category) => category?.categoryId));
  if (categories.size !== 11 || [...categories].some((id) => typeof id !== "string")) throw new Error("The devotional categories are invalid");
  const ids = new Set();
  let previousOrder = null;
  for (const entry of snapshot.entries) {
    if (!entry || typeof entry.contentId !== "string" || ids.has(entry.contentId) || !categories.has(entry.categoryId)
      || typeof entry.headingEn !== "string" || typeof entry.headingKn !== "string" || typeof entry.textArabic !== "string"
      || !Number.isInteger(entry.displayOrder) || entry.displayOrder < 1) throw new Error("The devotional entries are invalid");
    if (entry.moulidBlocks !== undefined && (!['adkar', 'moulid', 'qasida-baith', 'aurad', 'rathib-mala'].includes(entry.categoryId) || !validateMoulidBlocks(entry.moulidBlocks).valid)) throw new Error("The structured devotional entry is invalid");
    for (const [plainField, richField] of [["textArabic", "richTextArabic"], ["textEnglish", "richTextEnglish"], ["textKannada", "richTextKannada"]]) {
      if (entry[plainField] !== undefined && typeof entry[plainField] !== "string") throw new Error("The rich devotional entry is invalid");
      if (entry[richField] === undefined) continue;
      if (!validateRichTextDocument(entry[richField]).valid || richTextDocumentToPlainText(entry[richField]) !== (entry[plainField] || "")) throw new Error("The rich devotional entry is invalid");
    }
    if (previousOrder && (previousOrder.categoryId === entry.categoryId && previousOrder.order > entry.displayOrder)) throw new Error("The devotional ordering is invalid");
    ids.add(entry.contentId);
    previousOrder = { categoryId: entry.categoryId, order: entry.displayOrder };
  }
  if (snapshot.entries.length !== snapshot.contentCount || typeof snapshot.contentDigest !== "string") throw new Error("The devotional release metadata is invalid");
  if (snapshot.topics !== undefined && (!Array.isArray(snapshot.topics) || snapshot.topics.some((topic) => !topic || typeof topic.topicId !== "string" || !categories.has(topic.categoryId) || typeof topic.labelEn !== "string" || typeof topic.labelKn !== "string" || !Number.isInteger(topic.displayOrder) || topic.displayOrder < 1))) throw new Error("The devotional topics are invalid");
  return snapshot;
}

export function normalizeLegacyDevotionalSnapshot(snapshot) {
  if (!snapshot) return snapshot;
  const entries = snapshot.entries.map((entry) => ({ ...entry, categoryId: canonicalDevotionalCategoryId(entry.categoryId) }));
  const topics = snapshot.topics?.map((topic) => ({
    ...topic,
    categoryId: canonicalDevotionalCategoryId(topic.categoryId),
    ...(topic.topicId === "quranic" && topic.categoryId === "dua" ? { labelKn: "ಕುರ್‌ಆನಿನ ದುಆಗಳು" } : {}),
  }));
  const categoryCounts = Object.fromEntries(DEVOTIONAL_CATEGORIES.map((category) => [category.id, entries.filter((entry) => entry.categoryId === category.id).length]));
  return {
    ...snapshot,
    categories: DEVOTIONAL_CATEGORIES.map((category) => ({ categoryId: category.id, labelEn: category.labelEn, labelKn: category.labelKn, displayOrder: category.order, active: true })),
    entries,
    ...(topics === undefined ? {} : { topics }),
    categoryCounts,
  };
}

export async function readLocalDevotionalSnapshot() {
  const db = await openDatabase();
  const metadata = await requestValue(db.transaction(stores.metadata, "readonly").objectStore(stores.metadata).get("activeGeneration"));
  if (!metadata?.releaseId) return null;
  return requestValue(db.transaction(stores.generations, "readonly").objectStore(stores.generations).get(metadata.releaseId));
}

export async function readLocalDevotionalState() {
  const db = await openDatabase();
  return requestValue(db.transaction(stores.state, "readonly").objectStore(stores.state).get("reader"));
}

export async function writeLocalDevotionalState(state) {
  const db = await openDatabase();
  const transaction = db.transaction(stores.state, "readwrite");
  transaction.objectStore(stores.state).put({ key: "reader", ...state });
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Reader preference save failed"));
  });
}

export function toggleSavedDevotionalId(savedIds, contentId) {
  const current = Array.isArray(savedIds) ? savedIds.filter((id) => typeof id === "string" && id) : [];
  if (typeof contentId !== "string" || !contentId) return current;
  return current.includes(contentId) ? current.filter((id) => id !== contentId) : [...current, contentId];
}

export async function activateLocalDevotionalSnapshot(snapshot, syncedAt = new Date().toISOString()) {
  validateDevotionalSnapshot(snapshot);
  const db = await openDatabase();
  const transaction = db.transaction([stores.generations, stores.metadata], "readwrite");
  transaction.objectStore(stores.generations).put({ ...snapshot, syncedAt });
  transaction.objectStore(stores.metadata).put({ key: "activeGeneration", releaseId: snapshot.releaseId, releaseNumber: snapshot.releaseNumber, contentDigest: snapshot.contentDigest, syncedAt });
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve({ ...snapshot, syncedAt });
    transaction.onerror = () => reject(transaction.error || new Error("Devotional snapshot activation failed"));
  });
}

export function hasDevotionalIndexedDb() {
  return typeof window !== "undefined" && "indexedDB" in window;
}
