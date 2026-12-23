import { MAX_PACE_INTERVAL_MS, MIN_PACE_INTERVAL_MS } from "./tasbihPace.js";

export const TASBIH_STORAGE_KEY = "alansar-app-tasbih-v1";
export const TASBIH_TARGET_PRESETS = Object.freeze([33, 34, 99, 100, 1000]);

const DEFAULT_COUNTER_ID = "default-tasbih";
const DEFAULT_COUNTER_NAME = "Tasbih";

export function createDefaultTasbihState() {
  return {
    version: 1,
    activeCounterId: DEFAULT_COUNTER_ID,
    counters: [{ id: DEFAULT_COUNTER_ID, name: DEFAULT_COUNTER_NAME, count: 0, target: 33, undoCount: null, paceMs: null }],
    settings: { haptics: true, sound: false },
  };
}

function normalizeCounter(value, index) {
  if (!value || typeof value !== "object") return null;
  const id = typeof value.id === "string" && value.id.trim() ? value.id.trim() : `counter-${index + 1}`;
  const name = typeof value.name === "string" && value.name.trim() ? value.name.trim().slice(0, 48) : `Tasbih ${index + 1}`;
  const count = Number.isSafeInteger(value.count) && value.count >= 0 ? value.count : 0;
  const target = value.target === null || value.target === undefined
    ? null
    : Number.isSafeInteger(value.target) && value.target > 0 ? value.target : 33;
  const undoCount = Number.isSafeInteger(value.undoCount) && value.undoCount >= 0 ? value.undoCount : null;
  const paceMs = Number.isSafeInteger(value.paceMs) && value.paceMs >= MIN_PACE_INTERVAL_MS && value.paceMs <= MAX_PACE_INTERVAL_MS ? value.paceMs : null;
  return { id, name, count, target, undoCount, paceMs };
}

export function normalizeTasbihState(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.counters)) return createDefaultTasbihState();
  const counters = value.counters.map(normalizeCounter).filter(Boolean);
  if (counters.length === 0) return createDefaultTasbihState();
  const activeCounterId = counters.some((counter) => counter.id === value.activeCounterId)
    ? value.activeCounterId
    : counters[0].id;
  return {
    version: 1,
    activeCounterId,
    counters,
    settings: {
      haptics: typeof value.settings?.haptics === "boolean" ? value.settings.haptics : true,
      sound: typeof value.settings?.sound === "boolean" ? value.settings.sound : false,
    },
  };
}

export function readTasbihState(storage) {
  try {
    storage ||= globalThis.localStorage;
    const value = storage?.getItem(TASBIH_STORAGE_KEY);
    return value ? normalizeTasbihState(JSON.parse(value)) : createDefaultTasbihState();
  } catch {
    return createDefaultTasbihState();
  }
}

export function writeTasbihState(state, storage) {
  try {
    storage ||= globalThis.localStorage;
    storage?.setItem(TASBIH_STORAGE_KEY, JSON.stringify(normalizeTasbihState(state)));
    return true;
  } catch {
    return false;
  }
}

export function getActiveCounter(state) {
  return state.counters.find((counter) => counter.id === state.activeCounterId) || state.counters[0];
}

export function incrementTasbih(state) {
  const active = getActiveCounter(state);
  return {
    ...state,
    counters: state.counters.map((counter) => counter.id === active.id
      ? { ...counter, count: counter.count + 1, undoCount: counter.count }
      : counter),
  };
}

export function undoTasbih(state) {
  const active = getActiveCounter(state);
  if (active.undoCount === null) return state;
  return {
    ...state,
    counters: state.counters.map((counter) => counter.id === active.id
      ? { ...counter, count: counter.undoCount, undoCount: null }
      : counter),
  };
}

export function setTasbihTarget(state, target) {
  if (target !== null && (!Number.isSafeInteger(target) || target <= 0)) return state;
  const active = getActiveCounter(state);
  return {
    ...state,
    counters: state.counters.map((counter) => counter.id === active.id ? { ...counter, target } : counter),
  };
}

export function setTasbihPace(state, paceMs) {
  if (paceMs !== null && (!Number.isSafeInteger(paceMs) || paceMs < MIN_PACE_INTERVAL_MS || paceMs > MAX_PACE_INTERVAL_MS)) return state;
  const active = getActiveCounter(state);
  return {
    ...state,
    counters: state.counters.map((counter) => counter.id === active.id ? { ...counter, paceMs } : counter),
  };
}

export function setActiveTasbih(state, id) {
  return state.counters.some((counter) => counter.id === id) ? { ...state, activeCounterId: id } : state;
}

export function createTasbih(state, name, id) {
  const cleanName = typeof name === "string" ? name.trim().slice(0, 48) : "";
  if (!cleanName || !id || state.counters.some((counter) => counter.id === id)) return state;
  const counter = { id, name: cleanName, count: 0, target: 33, undoCount: null, paceMs: null };
  return { ...state, activeCounterId: id, counters: [...state.counters, counter] };
}

export function renameTasbih(state, id, name) {
  const cleanName = typeof name === "string" ? name.trim().slice(0, 48) : "";
  if (!cleanName || !state.counters.some((counter) => counter.id === id)) return state;
  return { ...state, counters: state.counters.map((counter) => counter.id === id ? { ...counter, name: cleanName } : counter) };
}

export function resetTasbih(state, id = state.activeCounterId) {
  return { ...state, counters: state.counters.map((counter) => counter.id === id ? { ...counter, count: 0, undoCount: null } : counter) };
}

export function deleteTasbih(state, id) {
  if (state.counters.length <= 1 || !state.counters.some((counter) => counter.id === id)) return state;
  const counters = state.counters.filter((counter) => counter.id !== id);
  return {
    ...state,
    counters,
    activeCounterId: state.activeCounterId === id ? counters[0].id : state.activeCounterId,
  };
}

export function updateTasbihSetting(state, key, value) {
  if (!(key in state.settings) || typeof value !== "boolean") return state;
  return { ...state, settings: { ...state.settings, [key]: value } };
}
