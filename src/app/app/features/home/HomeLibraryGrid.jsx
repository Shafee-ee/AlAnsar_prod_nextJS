"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Play, Pause } from "lucide-react";
import { DEVOTIONAL_CATEGORIES } from "../../../../lib/devotionalCategories";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAudioPlayer } from "../audio/AudioPlayerContext";
import LibraryIcon, { libraryIconById } from "../devotionals/LibraryIcons";
import { MobileSectionHeading } from "../../components/MobilePrimitives";
import { homeCopy } from "./homeCopy";

export default function HomeLibraryGrid() {
  const { language } = useAppLanguage();
  const t = homeCopy[language];
  const router = useRouter();
  const player = useAudioPlayer();
  const recitation = player.track?.kind === "recitation";

  return <section aria-labelledby="home-library-heading">
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <MobileSectionHeading id="home-library-heading">{t.library}</MobileSectionHeading>
      <Link href="/app/library" className="min-h-9 rounded-lg px-2 py-2 text-xs font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{t.viewAll}</Link>
    </div>
    <div className="grid grid-cols-4 gap-2">
      {DEVOTIONAL_CATEGORIES.map((category) => {
        const label = language === "kn" ? category.labelKn : category.labelEn;
        return <Link key={category.id} href={`/app/library/category/${category.id}`} className="flex min-h-[74px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-1 py-1.5 text-center text-[11px] font-medium leading-[1.25] text-[var(--mobile-text)] transition-colors hover:bg-[var(--mobile-surface-secondary)] active:bg-[var(--mobile-selected)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
          <LibraryIcon file={libraryIconById[category.id]} label={label} className="size-7" />
          <span className="line-clamp-2 w-full">{label}</span>
        </Link>;
      })}
      <div className="col-span-4 flex min-h-12 items-center gap-2 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2.5 py-1.5">
        <Link href="/app/quran" className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg text-left text-[12px] font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
          <LibraryIcon file="quran.svg" label={t.quranReadListen} className="size-7" />
          <span className="min-w-0 flex-1 leading-4">{t.quranReadListen}</span>
        </Link>
        <button type="button" onClick={() => recitation ? void player.toggle() : router.push("/app/quran")} aria-label={recitation && player.status === "playing" ? (language === "kn" ? "ವಿರಾಮ" : "Pause Quran recitation") : (language === "kn" ? "ಕುರ್‌ಆನ್ ಪಠಣ ಪ್ರಾರಂಭಿಸಿ" : "Open Quran recitation") } className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--mobile-quran-accent)] text-[var(--mobile-on-brand)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
          {recitation && player.status === "playing" ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        </button>
      </div>
    </div>
  </section>;
}
