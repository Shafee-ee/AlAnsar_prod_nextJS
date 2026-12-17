"use client";

import Link from "next/link";
import { ArrowLeft, ChevronRight, Search } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useAppLanguage } from "../../../AppLanguageContext";
import { DEVOTIONAL_CATEGORIES } from "../../../../../lib/devotionalCategories";
import { useDevotionalLibrary } from "../../../features/devotionals/useDevotionalLibrary";
import { devotionalCopy } from "../../../features/devotionals/devotionalCopy";
import LibraryIcon, { libraryIconById } from "../../../features/devotionals/LibraryIcons";

export default function DevotionalCategoryPage() {
  const { language } = useAppLanguage();
  const t = devotionalCopy[language];
  const { categoryId } = useParams();
  const category = DEVOTIONAL_CATEGORIES.find((item) => item.id === categoryId);
  const { entries, status } = useDevotionalLibrary();
  const [search, setSearch] = useState("");
  const iconFile = category ? libraryIconById[category.id] : null;
  const visible = useMemo(() => entries.filter((entry) => entry.categoryId === categoryId && (!search.trim() || `${entry.headingEn} ${entry.headingKn} ${entry.textArabic}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))), [categoryId, entries, search]);
  if (!category || !iconFile) return <main className="al-library-shell min-h-screen px-4 pt-[env(safe-area-inset-top)]" data-theme="system"><Link href="/app/library" className="inline-flex items-center gap-2 py-5 text-sm font-semibold"><ArrowLeft size={17} />{t.back}</Link><p className="border-t border-[var(--library-rule)] py-6 text-sm library-muted">{t.empty}</p></main>;
  return <main className="al-library-shell min-h-screen pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]" data-theme="system"><header className="flex items-center gap-3 border-b border-[var(--library-rule)] px-4 pb-4 pt-3"><Link href="/app/library" aria-label={t.back} className="grid size-10 place-items-center rounded-full border border-[var(--library-rule)]"><ArrowLeft size={18} /></Link><span className="grid size-10 place-items-center text-[var(--library-primary)]"><LibraryIcon file={iconFile} label={language === "kn" ? category.labelKn : category.labelEn} /></span><div className="min-w-0 flex-1"><h1 className="font-serif text-2xl font-semibold">{language === "kn" ? category.labelKn : category.labelEn}</h1></div></header><section className="px-4 pt-5"><label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-3"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><p className="mt-4 text-xs library-muted">{visible.length} {language === "kn" ? "ಬರಹಗಳು" : visible.length === 1 ? "published entry" : "published entries"}</p></section>{status.loading && !entries.length ? <p role="status" className="px-4 py-8 text-sm library-muted">{t.loading}</p> : visible.length ? <ul className="mt-3 divide-y border-y border-[var(--library-rule)]">{visible.map((entry) => <li key={entry.contentId}><Link href={`/app/library/${encodeURIComponent(entry.contentId)}`} className="flex items-center gap-3 px-4 py-4"><span className="min-w-0 flex-1"><span className="block font-serif text-lg font-semibold">{language === "kn" ? entry.headingKn : entry.headingEn}</span><span dir="rtl" lang="ar" className="mt-1 block truncate text-right font-serif text-lg text-[var(--library-accent)]">{entry.textArabic}</span></span><ChevronRight size={17} className="shrink-0 text-[var(--library-accent)]" /></Link></li>)}</ul> : <div className="mx-4 mt-5 rounded-2xl bg-[var(--library-surface)] px-5 py-8 text-center"><span className="mx-auto grid size-14 place-items-center text-[var(--library-primary)]"><LibraryIcon file={iconFile} label={language === "kn" ? category.labelKn : category.labelEn} /></span><p className="mt-3 font-serif text-lg font-semibold">{language === "kn" ? "ಇನ್ನೂ ಪ್ರಕಟಿತ ಬರಹಗಳಿಲ್ಲ" : "No published entries yet"}</p><p className="mt-1 text-sm library-muted">{language === "kn" ? "ಈ ವಿಭಾಗದಲ್ಲಿ ಹೊಸ ಬರಹಗಳು ಪ್ರಕಟವಾದಾಗ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ." : "Published entries in this category will appear here."}</p></div>}</main>;
}
