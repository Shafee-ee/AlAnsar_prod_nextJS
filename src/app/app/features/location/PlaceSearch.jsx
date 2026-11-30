"use client";

import { useEffect, useState } from "react";
import { placeLabel, searchPlaces } from "@/lib/placeSearch";

const messages = {
  en: { label: "Search for a city or place", loading: "Searching…", empty: "No matching places.", error: "Location search is temporarily unavailable." },
  kn: { label: "ನಗರ ಅಥವಾ ಸ್ಥಳ ಹುಡುಕಿ", loading: "ಹುಡುಕಲಾಗುತ್ತಿದೆ…", empty: "ಹೊಂದುವ ಸ್ಥಳಗಳು ಸಿಗಲಿಲ್ಲ.", error: "ಸ್ಥಳ ಹುಡುಕಾಟ ತಾತ್ಕಾಲಿಕವಾಗಿ ಲಭ್ಯವಿಲ್ಲ." },
};

export default function PlaceSearch({ onSelect, language = "en", disabled = false }) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState({ query: "", results: [] });
  const t = messages[language];
  const name = query.trim();

  useEffect(() => {
    if (name.length < 2) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const results = await searchPlaces(name, controller.signal);
        if (!controller.signal.aborted) setState({ query: name, results });
      } catch {
        if (!controller.signal.aborted) setState({ query: name, results: [], failed: true });
      }
    }, 300);
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [name]);

  const pending = name.length >= 2 && state.query !== name;
  const results = !pending && name.length >= 2 ? state.results : [];

  return (
    <div>
      <label className="block text-sm font-medium">
        {t.label}
        <input type="search" maxLength={100} value={query} disabled={disabled}
          onChange={(event) => setQuery(event.target.value)}
          className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2" />
      </label>
      {name.length >= 2 && (
        <p role="status" className="mt-1 text-sm text-gray-600">
          {pending ? t.loading : state.failed ? t.error : results.length ? null : t.empty}
        </p>
      )}
      {results.length > 0 && (
        <ul className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-gray-200">
          {results.map((place) => (
            <li key={place.id}>
              <button type="button" disabled={disabled} className="block w-full px-3 py-2 text-left text-sm hover:bg-blue-50"
                onClick={() => { setQuery(""); onSelect(place); }}>
                {placeLabel(place)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
