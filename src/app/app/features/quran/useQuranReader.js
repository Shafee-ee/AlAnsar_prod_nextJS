"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { normalizeQuranSearch, readLocalQuran, readQuranState, validateQuranDataset, writeLocalQuran, writeQuranState } from "../../../../lib/quranLocalStore";

function entryId(surah, ayah) { return `quran:${String(surah).padStart(3, "0")}:${String(ayah).padStart(3, "0")}`; }

export function useQuranReader() {
  const [dataset, setDataset] = useState(null);
  const [state, setState] = useState({ entryId: null, fontSize: 26, background: "white", textColor: "ink" });
  const [status, setStatus] = useState({ loading: true, error: null, local: false });

  const load = useCallback(async () => {
    try {
      const local = await readLocalQuran().catch(() => null);
      const saved = await readQuranState().catch(() => null);
      if (local) { validateQuranDataset(local); setDataset(local); setStatus({ loading: false, error: null, local: true }); }
      if (saved) setState((current) => ({ ...current, ...saved }));
      if (!local || navigator.onLine) {
        const response = await fetch("/quran/quran.json", { cache: "no-store" });
        if (!response.ok) throw new Error("The local Quran package is unavailable");
        const fresh = validateQuranDataset(await response.json());
        await writeLocalQuran(fresh).catch(() => {});
        setDataset(fresh); setStatus({ loading: false, error: null, local: true });
      }
      setStatus((current) => ({ ...current, loading: false }));
    } catch (error) {
      setStatus((current) => ({ ...current, loading: false, error: error.message || "The Quran package is unavailable" }));
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  const entries = useMemo(() => (dataset?.surahs || []).flatMap((surah) => surah.ayahs.map((ayah) => ({
    ...ayah, surah: surah.number, surahNameAr: surah.nameAr, surahNameEn: surah.nameEn, surahNameTransliterated: surah.nameTransliterated,
    contentId: entryId(surah.number, ayah.number), headingEn: `${surah.nameEn} ${ayah.number}`, headingKn: `${surah.nameTransliterated} ${ayah.number}`,
    textArabic: ayah.text, sourceReference: `${surah.nameEn} ${surah.number}:${ayah.number}`,
  }))), [dataset]);
  const updateState = useCallback(async (changes) => { const next = { ...state, ...changes }; setState(next); await writeQuranState(next).catch(() => {}); }, [state]);
  return { dataset, entries, state, status, updateState, reload: load, entryId };
}

export function searchQuran(dataset, query) {
  const normalized = normalizeQuranSearch(query);
  if (!normalized) return [];
  return (dataset?.surahs || []).flatMap((surah) => surah.ayahs.map((ayah) => ({ surah: surah.number, ayah: ayah.number, nameEn: surah.nameEn, nameKn: surah.nameTransliterated, text: ayah.text, contentId: entryId(surah.number, ayah.number), searchText: normalizeQuranSearch(ayah.text) }))).filter((item) => item.searchText.includes(normalized) || normalizeQuranSearch(item.nameEn).includes(normalized) || String(item.surah) === normalized);
}
