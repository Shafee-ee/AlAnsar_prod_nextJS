import { getSurahArtworkFamily } from "../../../../lib/quranArtwork.js";

export default function SurahArtwork({ metadata, size = "compact", className = "" }) {
  const family = getSurahArtworkFamily(metadata?.number);
  const dimensions = size === "player"
    ? "aspect-square w-[min(78vw,320px)] rounded-[1.75rem] p-5 sm:p-7"
    : size === "large" ? "aspect-[16/9] w-full rounded-2xl p-5 sm:p-7" : "size-12 rounded-xl p-1.5";
  const arabicSize = size === "player" ? "text-5xl sm:text-6xl" : size === "large" ? "text-4xl sm:text-5xl" : "text-xl";
  const nameSize = size === "player" ? "mt-2 text-xl sm:text-2xl" : size === "large" ? "mt-2 text-base sm:text-lg" : "mt-0.5 text-[8px] leading-3";
  return <div className={`relative isolate flex min-w-0 flex-col items-center justify-center overflow-hidden bg-[#111827] text-center text-white ${dimensions} ${className}`} style={{
    backgroundImage: `radial-gradient(ellipse at 18% 18%, ${family.end}70 0%, transparent 47%), radial-gradient(ellipse at 90% 88%, ${family.start} 0%, transparent 53%), linear-gradient(135deg, ${family.start} 3%, ${family.end} 100%)`,
  }} role="img" aria-label={`${metadata?.canonicalName || "Surah"}, ${metadata?.arabicName || ""}`}>
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/35" />
    <span dir="rtl" lang="ar" className={`quran-arabic relative z-10 max-w-full text-white drop-shadow-[0_1px_3px_rgba(0,0,0,.72)] ${arabicSize}`}>{metadata?.arabicName}</span>
    {(size === "large" || size === "player") && <span className="relative z-10 mt-1 max-w-full truncate text-[10px] uppercase tracking-[.18em] text-white/75">Surah {metadata?.number}</span>}
    <span className={`relative z-10 max-w-full truncate font-semibold leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.8)] ${nameSize}`}>{metadata?.canonicalName}</span>
  </div>;
}
