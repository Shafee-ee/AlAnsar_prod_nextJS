export const QURAN_LOCAL_DB = "alansar-quran-reader";
const VERSION = 1;

function openDatabase() {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.reject(new Error("IndexedDB is unavailable"));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(QURAN_LOCAL_DB, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("snapshots")) db.createObjectStore("snapshots", { keyPath: "key" });
      if (!db.objectStoreNames.contains("state")) db.createObjectStore("state", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Quran local storage unavailable"));
  });
}

function requestValue(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error || new Error("Quran local storage request failed"));
  });
}

export function validateQuranDataset(dataset) {
  if (!dataset || dataset.schemaVersion !== 1 || dataset.source?.name !== "Tanzil Quran Text (Uthmani, Version 1.1)"
    || dataset.source?.license !== "Creative Commons Attribution 3.0" || dataset.source?.textLineCount !== 6236
    || !Array.isArray(dataset.surahs) || dataset.surahs.length !== 114 || !Array.isArray(dataset.juz) || dataset.juz.length !== 30) {
    throw new Error("The Quran dataset is incomplete or has unexpected provenance");
  }
  const ayahs = dataset.surahs.flatMap((surah) => surah.ayahs || []);
  if (ayahs.length !== 6236 || ayahs.some((ayah, index) => !ayah || ayah.globalIndex !== index + 1 || typeof ayah.text !== "string" || !ayah.text)) throw new Error("The Quran Ayah sequence is invalid");
  if (dataset.juz.some((juz, index) => juz.number !== index + 1 || !Number.isInteger(juz.surah) || !Number.isInteger(juz.ayah))) throw new Error("The Quran Juz boundaries are invalid");
  return dataset;
}

export async function readLocalQuran() {
  const db = await openDatabase();
  return requestValue(db.transaction("snapshots", "readonly").objectStore("snapshots").get("current"));
}

export async function writeLocalQuran(dataset) {
  validateQuranDataset(dataset);
  const db = await openDatabase();
  const transaction = db.transaction(["snapshots", "state"], "readwrite");
  transaction.objectStore("snapshots").put({ key: "current", ...dataset });
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(dataset);
    transaction.onerror = () => reject(transaction.error || new Error("Quran snapshot activation failed"));
  });
}

export async function readQuranState() {
  const db = await openDatabase();
  return requestValue(db.transaction("state", "readonly").objectStore("state").get("reader"));
}

export async function writeQuranState(state) {
  const db = await openDatabase();
  const transaction = db.transaction("state", "readwrite");
  transaction.objectStore("state").put({ key: "reader", ...state });
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Quran reading state save failed"));
  });
}

export function normalizeQuranSearch(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g, "").replace(/[ـ\u0640]/g, "").replace(/\s+/g, " ").trim().toLocaleLowerCase();
}
