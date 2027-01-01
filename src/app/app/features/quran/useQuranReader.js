"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildQuranSurahMetadata } from "../../../../lib/quranSurahMetadata.js";
import { quranAyahContentId, searchQuran } from "../../../../lib/quranSearch.js";
import { DEFAULT_QURAN_FONT_SIZE } from "../../../../lib/quranPagination.js";
import { readLocalQuran, readQuranState, validateQuranDataset, writeLocalQuran, writeQuranState } from "../../../../lib/quranLocalStore";

const entryId = quranAyahContentId;

export function useQuranReader() {
  const [dataset, setDataset] = useState(null);
  const [state, setState] = useState({ entryId: null, fontSize: DEFAULT_QURAN_FONT_SIZE, background: "white", textColor: "ink" });
  const stateRef = useRef(state);
  const persistenceRef = useRef(Promise.resolve());
  const [status, setStatus] = useState({ loading: true, error: null, local: false });

  const load = useCallback(async () => {
    try {
      const local = await readLocalQuran().catch(() => null);
      const saved = await readQuranState().catch(() => null);
      if (local) { validateQuranDataset(local); setDataset(local); setStatus({ loading: false, error: null, local: true }); }
      if (saved) {
        const restored = { ...stateRef.current, ...saved };
        stateRef.current = restored;
        setState(restored);
      }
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
  const surahMetadata = useMemo(() => buildQuranSurahMetadata(dataset?.surahs || []), [dataset]);
  const entries = useMemo(() => (dataset?.surahs || []).flatMap((surah) => {
    const metadata = surahMetadata[surah.number - 1];
    return surah.ayahs.map((ayah) => ({
      ...ayah, surah: surah.number, surahNameAr: metadata.arabicName, surahNameEn: metadata.canonicalName,
      surahNameTransliterated: metadata.canonicalName, surahMeaning: metadata.translatedMeaning,
      contentId: entryId(surah.number, ayah.number), headingEn: `${metadata.canonicalName} ${ayah.number}`, headingKn: `${metadata.canonicalName} ${ayah.number}`,
      textArabic: ayah.text, sourceReference: `${metadata.canonicalName} ${surah.number}:${ayah.number}`,
    }));
  }), [dataset, surahMetadata]);
  const updateState = useCallback((changes) => {
    const next = { ...stateRef.current, ...changes };
    stateRef.current = next;
    setState(next);
    persistenceRef.current = persistenceRef.current.then(() => writeQuranState(next)).catch(() => {});
    return persistenceRef.current;
  }, []);
  return { dataset, entries, surahMetadata, state, status, updateState, reload: load, entryId };
}

export { searchQuran };
