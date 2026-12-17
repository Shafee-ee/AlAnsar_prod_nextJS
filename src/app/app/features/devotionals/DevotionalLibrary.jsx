"use client";

import Link from "next/link";
import { ArrowLeft, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAudioPlayer } from "../audio/AudioPlayerContext";
import { DEVOTIONAL_CATEGORIES } from "../../../../lib/devotionalCategories";
import { useDevotionalLibrary } from "./useDevotionalLibrary";
import { devotionalCopy } from "./devotionalCopy";
import LibraryIcon, { libraryIconById } from "./LibraryIcons";

const groups = [
  { key: "daily", ids: ["adkar", "dua", "swalath"] },
  { key: "worship", ids: ["aurad", "prayer", "moulid", "qasida-baith", "rathib-mala", "jalsa"] },
  { key: "occasions", ids: ["hajj-umrah", "ramadan"] },
];

function AudioIsland({ language }) {
  const router = useRouter();
  const player = useAudioPlayer();
  const track = player.track;
  const active = track?.kind === "recitation";
  const percent = player.progress.duration ? Math.min(100, (player.progress.current / player.progress.duration) * 100) : 0;
  return <section onClick={() => router.push("/app/quran")} className="mx-4 mt-4 cursor-pointer rounded-[18px] bg-[var(--library-strong-surface)] px-4 py-3 text-[var(--library-on-strong)]" aria-label={language === "kn" ? "ಕುರ್‌ಆನ್ ಪ್ಲೇಯರ್" : "Quran player"}>
    <div className="flex items-center gap-3"><LibraryIcon file="quran.svg" label={language === "kn" ? "ಕುರ್‌ಆನ್" : "Quran"} /><div className="min-w-0 flex-1"><p className="truncate font-serif text-[17px] font-semibold">{active ? track.title : (language === "kn" ? "ಓದಿ ಮತ್ತು ಆಲಿಸಿ" : "Read & listen")}</p><p className="truncate text-xs opacity-80">{active ? track.artist : (language === "kn" ? "ಮಿಶಾರಿ ಅಲ್ ಅಫಾಸಿ" : "Mishary Rashid Alafasy")}</p><div className="mt-2 h-1 overflow-hidden rounded-full bg-white/25"><div className="h-full bg-[var(--library-accent)]" style={{ width: `${active ? percent : 0}%` }} /></div></div><button type="button" onClick={(event) => { event.stopPropagation(); if (active) void player.toggle(); else router.push("/app/quran"); }} aria-label={active && player.status === "playing" ? (language === "kn" ? "ವಿರಾಮ" : "Pause") : (language === "kn" ? "ಪ್ಲೇ" : "Play")} className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--library-accent)] text-[var(--library-on-primary)]">{active && player.status === "playing" ? "Ⅱ" : "▶"}</button></div>
  </section>;
}

function formatTime(value) { const seconds = Math.max(0, Math.floor(value || 0)); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`; }

function CategoryTile({ category, language }) {
  return <Link href={`/app/library/category/${category.id}`} className="library-category-tile flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-[16px] px-2 py-3 text-center transition active:scale-[.98]"><LibraryIcon file={libraryIconById[category.id]} label={language === "kn" ? category.labelKn : category.labelEn} /><span className="font-sans text-[13px] font-medium leading-4">{language === "kn" ? category.labelKn : category.labelEn}</span></Link>;
}

export default function DevotionalLibrary() {
  const { language } = useAppLanguage();
  const t = devotionalCopy[language];
  const { entries, status } = useDevotionalLibrary();
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const results = useMemo(() => search.trim() ? entries.filter((entry) => `${entry.headingEn} ${entry.headingKn} ${entry.textArabic}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).slice(0, 8) : [], [entries, search]);
  const categoryFor = (id) => DEVOTIONAL_CATEGORIES.find((category) => category.id === id);
  return <main className="al-library-shell min-h-[100dvh] pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]" data-theme="system">
    <header className="flex items-center gap-3 px-4 pb-4 pt-3"><Link href="/app" aria-label={t.back} className="grid size-10 place-items-center rounded-full border border-[var(--library-rule)] text-[var(--library-primary)]"><ArrowLeft size={18} /></Link><div className="min-w-0 flex-1"><h1 className="font-serif text-[27px] font-semibold leading-8">{language === "kn" ? "ಇಸ್ಲಾಮಿಕ್ ಗ್ರಂಥಾಲಯ" : "Islamic Library"}</h1><p className="mt-0.5 text-xs library-muted">{language === "kn" ? "ಓದಲು ಮತ್ತು ಸ್ಮರಿಸಲು" : "For reading and remembrance"}</p></div><button type="button" onClick={() => setSearchOpen((value) => !value)} aria-label={searchOpen ? (language === "kn" ? "ಹುಡುಕಾಟ ಮುಚ್ಚಿ" : "Close search") : (language === "kn" ? "ಹುಡುಕಿ" : "Search")} className="grid size-10 place-items-center rounded-full border border-[var(--library-rule)] text-[var(--library-primary)]">{searchOpen ? <X size={18} /> : <Search size={18} />}</button></header>
    {searchOpen && <section className="relative mx-4 mb-2"><label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-3"><Search size={16} /><input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>{results.length > 0 && <div className="absolute inset-x-0 top-12 z-10 rounded-xl border border-[var(--library-rule)] bg-[var(--library-background)] p-2 shadow-lg">{results.map((entry) => <Link key={entry.contentId} href={`/app/library/${encodeURIComponent(entry.contentId)}`} className="flex gap-2 border-b border-[var(--library-rule)] px-2 py-2 text-sm last:border-0"><span className="min-w-0 flex-1">{language === "kn" ? entry.headingKn : entry.headingEn}</span><span className="text-xs text-[var(--library-accent)]">{categoryFor(entry.categoryId)?.labelEn}</span></Link>)}</div>}</section>}
    <AudioIsland language={language} />
    {groups.map(({ key, ids }) => <section key={key} className="px-4 pt-7"><div className="mb-3 flex items-center gap-3"><h2 className="shrink-0 font-serif text-[21px] font-semibold">{t.groups[key]}</h2><span className="h-px flex-1 bg-[var(--library-accent)]" /></div><div className={`grid gap-3 ${key === "occasions" ? "grid-cols-2" : "grid-cols-3"}`}>{ids.map((id) => <CategoryTile key={id} category={categoryFor(id)} language={language} />)}</div></section>)}
    {status.offline && <p className="px-4 pt-5 text-center text-xs library-muted">{t.offline}</p>}
  </main>;
}
