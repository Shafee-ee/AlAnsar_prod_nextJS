"use client";

import { ChevronRight, LoaderCircle, Pause, Play } from "lucide-react";
import SurahArtwork from "./SurahArtwork";

export default function SurahListRow({ metadata, language, onOpen, onPlay, playback, detail, footer }) {
  const kn = language === "kn";
  const playLabel = playback.loading
    ? (kn ? `${metadata.canonicalName} ಪಠಣ ಲೋಡ್ ಆಗುತ್ತಿದೆ` : `Loading ${metadata.canonicalName} recitation`)
    : playback.playing
      ? (kn ? `${metadata.canonicalName} ಪಠಣ ವಿರಾಮಗೊಳಿಸಿ` : `Pause ${metadata.canonicalName} recitation`)
      : playback.failed
        ? (kn ? `${metadata.canonicalName} ಪಠಣ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ` : `Retry ${metadata.canonicalName} recitation`)
        : (kn ? `${metadata.canonicalName} ಪಠಣ ಪ್ಲೇ ಮಾಡಿ` : `Play ${metadata.canonicalName} recitation`);
  return <li className="border-b border-[var(--mobile-divider)] last:border-b-0">
    <div className="flex min-w-0 items-center gap-2 px-3 py-2.5 sm:px-4">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
        <SurahArtwork metadata={metadata} />
        <span className="min-w-0 flex-1">
          <span className="block whitespace-normal break-words text-[15px] font-semibold leading-5 text-[var(--mobile-text)]">{metadata.canonicalName}</span>
          <span className="mt-1 block whitespace-normal text-[11px] leading-4 text-[var(--mobile-text-muted)]">
            {kn ? `ಸೂರಾ ${metadata.number} · ${metadata.ayahCount} ಆಯತ್ · ${metadata.revelationClassification === "Meccan" ? "ಮಕ್ಕಿ" : "ಮದನಿ"}` : `Surah ${metadata.number} · ${metadata.ayahCount} Ayahs · ${metadata.revelationClassification}`}
          </span>
        </span>
        <ChevronRight size={18} className="mr-1 shrink-0 text-[var(--mobile-text-muted)]" aria-hidden="true" />
      </button>
      <button type="button" onClick={onPlay} disabled={playback.loading} aria-busy={playback.loading} aria-label={playLabel} title={playLabel} className={`grid size-11 shrink-0 place-items-center rounded-full border border-[var(--mobile-border)] bg-[var(--mobile-surface)] text-[var(--mobile-quran-accent)] transition-colors hover:bg-[var(--mobile-selected)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)] disabled:cursor-wait disabled:opacity-65 ${playback.playing ? "bg-[var(--mobile-selected)]" : ""}`}>
        {playback.loading ? <LoaderCircle size={17} className="animate-spin" /> : playback.playing ? <Pause size={17} /> : <Play size={17} className="translate-x-px" />}
      </button>
    </div>
    {detail && <div className="pb-2 pl-[72px] pr-3 text-xs leading-5">
      {detail}
      {playback.loading && <p role="status" className="text-[var(--mobile-text-secondary)]">{kn ? "ಪಠಣ ಲೋಡ್ ಆಗುತ್ತಿದೆ…" : "Loading recitation…"}</p>}
      {playback.playing && <p role="status" className="text-[var(--mobile-quran-accent)]">{kn ? "ಪಠಣ ನಡೆಯುತ್ತಿದೆ." : "Recitation is playing."}</p>}
      {playback.failed && <p role="alert" className="text-[var(--mobile-error)]">{kn ? "ಪಠಣವನ್ನು ಪ್ಲೇ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ." : "Could not play the recitation. Tap to retry."}</p>}
    </div>}
    {footer && <div className="border-t border-[var(--mobile-divider)] px-3 py-2">{footer}</div>}
  </li>;
}
