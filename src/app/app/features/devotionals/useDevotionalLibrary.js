"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { activateLocalDevotionalSnapshot, hasDevotionalIndexedDb, normalizeLegacyDevotionalSnapshot, readLocalDevotionalSnapshot, readLocalDevotionalState, validateDevotionalSnapshot, writeLocalDevotionalState } from "../../../../lib/devotionalLocalStore";

const DEFAULT_READER_STATE = { entryId: null, fontSize: 26, background: "white", textColor: "ink", savedDevotionalIds: [], selectedCategoryId: null, selectedTopicId: "all", savedOnly: false, categorySearch: "", search: "", searchOpen: false, libraryScrollY: 0 };

export function useDevotionalLibrary() {
  const [snapshot, setSnapshot] = useState(null);
  const snapshotRef = useRef(null);
  const [state, setState] = useState(DEFAULT_READER_STATE);
  const stateRef = useRef(DEFAULT_READER_STATE);
  const [status, setStatus] = useState({ loading: true, syncing: false, offline: false, error: null, syncedAt: null });

  const loadLocal = useCallback(async () => {
    if (!hasDevotionalIndexedDb()) return;
    const [localSnapshot, localState] = await Promise.all([readLocalDevotionalSnapshot(), readLocalDevotionalState()]);
    if (localSnapshot) { const compatibleSnapshot = normalizeLegacyDevotionalSnapshot(localSnapshot); validateDevotionalSnapshot(compatibleSnapshot); snapshotRef.current = compatibleSnapshot; setSnapshot(compatibleSnapshot); setStatus((current) => ({ ...current, loading: false, syncedAt: compatibleSnapshot.syncedAt || null })); }
    if (localState) {
      const next = { ...DEFAULT_READER_STATE, ...localState, savedDevotionalIds: Array.isArray(localState.savedDevotionalIds) ? localState.savedDevotionalIds : [] };
      stateRef.current = next;
      setState(next);
    }
  }, []);

  const synchronize = useCallback(async () => {
    if (!navigator.onLine) { setStatus((current) => ({ ...current, loading: false, offline: true })); return; }
    setStatus((current) => ({ ...current, syncing: true, error: null, offline: false }));
    try {
      const manifestResponse = await fetch("/api/devotionals/manifest", { cache: "no-store" });
      if (manifestResponse.status === 404) { setStatus((current) => ({ ...current, loading: false, syncing: false, error: null })); return; }
      if (!manifestResponse.ok) throw new Error("The devotional update is unavailable");
      const manifest = await manifestResponse.json();
      if (!manifest.activeRelease) { setStatus((current) => ({ ...current, loading: false, syncing: false })); return; }
      const currentSnapshot = snapshotRef.current;
      if (currentSnapshot?.releaseId === manifest.release.releaseId && currentSnapshot.contentDigest === manifest.release.contentDigest) { setStatus((current) => ({ ...current, loading: false, syncing: false, syncedAt: currentSnapshot.syncedAt || current.syncedAt })); return; }
      const response = await fetch(`/api/devotionals/snapshot?releaseId=${encodeURIComponent(manifest.release.releaseId)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("The devotional update could not be downloaded");
      const next = validateDevotionalSnapshot(await response.json());
      if (next.releaseId !== manifest.release.releaseId || next.contentDigest !== manifest.release.contentDigest) throw new Error("The devotional update failed validation");
      const activated = await activateLocalDevotionalSnapshot(next);
      snapshotRef.current = activated;
      setSnapshot(activated);
      setStatus((current) => ({ ...current, loading: false, syncing: false, syncedAt: activated.syncedAt, error: null }));
    } catch (error) {
      setStatus((current) => ({ ...current, loading: false, syncing: false, error: error.message || "Synchronization failed" }));
      await loadLocal().catch(() => {});
    }
  }, [loadLocal]);

  useEffect(() => {
    let active = true;
    void loadLocal().catch((error) => { if (active) setStatus((current) => ({ ...current, loading: false, error: error.message })); }).finally(() => { if (active) void synchronize(); });
    const onOnline = () => void synchronize();
    window.addEventListener("online", onOnline);
    return () => { active = false; window.removeEventListener("online", onOnline); };
  }, [loadLocal, synchronize]);

  const updateState = useCallback(async (changes) => {
    const next = { ...stateRef.current, ...changes };
    stateRef.current = next;
    setState(next);
    await writeLocalDevotionalState(next).catch(() => {});
  }, []);
  const categories = useMemo(() => snapshot?.categories || [], [snapshot]);
  const entries = useMemo(() => snapshot?.entries || [], [snapshot]);
  const topics = useMemo(() => snapshot?.topics || [...new Map(entries.filter((entry) => entry.topicId).map((entry) => [entry.topicId, { topicId: entry.topicId, categoryId: entry.categoryId, labelEn: entry.topicLabelEn || entry.topicId, labelKn: entry.topicLabelKn || entry.topicLabelEn || entry.topicId, displayOrder: entry.displayOrder, active: true }])).values()], [entries, snapshot]);
  const counts = useMemo(() => Object.fromEntries(categories.map((category) => [category.categoryId, entries.filter((entry) => entry.categoryId === category.categoryId).length])), [categories, entries]);
  return { snapshot, categories, entries, topics, counts, state, updateState, status, synchronize };
}
