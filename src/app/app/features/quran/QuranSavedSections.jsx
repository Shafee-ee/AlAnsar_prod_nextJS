"use client";

import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAudioPlayer } from "../audio/AudioPlayerContext";
import { MobileSurface } from "../../components/MobilePrimitives";
import BookmarkButton from "../account/BookmarkButton";
import MobileAccountGate from "../account/MobileAccountGate";
import PersonalPages from "../account/PersonalPages";
import { MobileAuthCard, useMobileAuthCopy } from "../auth/MobileAuthUI";
import { mobileLibraryCopy } from "../account/mobileLibraryCopy";
import SurahListRow from "./SurahListRow";

export default function QuranSavedSections({ surahMetadata }) {
  const { language } = useAppLanguage();
  const router = useRouter();
  const kn = language === "kn";
  const player = useAudioPlayer();
  const t = mobileLibraryCopy[language];
  const { saved } = useMobileAuthCopy();
  return <MobileAccountGate title={saved} destination="/app/quran?section=saved">{({ user }) => <MobileAuthCard title={saved}>
    <PersonalPages key={user.uid} user={user} endpoint={`/api/bookmarks?type=quran&lang=${language}`} t={t}>{({ items }, refresh) => {
      const surahs = items.filter((item) => item.contentKind === "surah");
      const ayahs = items.filter((item) => item.contentKind === "ayah");
      return <div className="space-y-5">
        <section aria-labelledby="quran-saved-surahs-heading">
          <h3 id="quran-saved-surahs-heading" className="mb-2 text-sm font-semibold text-[var(--mobile-quran-accent)]">{kn ? "ಉಳಿಸಿದ ಸೂರಾಗಳು" : "Saved Surahs"}</h3>
          {surahs.length ? <ol className="overflow-hidden rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)]">
            {surahs.map((item) => {
              const metadata = surahMetadata[item.surahNumber - 1];
              const active = player.track?.kind === "recitation" && player.track.surahNumber === item.surahNumber;
              const playback = { loading: active && ["loading", "buffering"].includes(player.status), playing: active && player.status === "playing", failed: active && player.status === "error" };
              return <SurahListRow key={item.id} metadata={metadata} language={language} onOpen={() => router.push(item.href)} onPlay={() => void player.playRecitation(item.surahNumber, { metadata, expand: true })} playback={playback} detail={playback.loading || playback.playing || playback.failed} footer={<BookmarkButton type="quran" id={item.id} onRemove={refresh} mobileAppearance />} />;
            })}
          </ol> : <p className="rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-3 text-sm leading-5 text-[var(--mobile-text-secondary)]">{kn ? "ನೀವು ಇನ್ನೂ ಯಾವುದೇ ಸಂಪೂರ್ಣ ಸೂರಾವನ್ನು ಉಳಿಸಿಲ್ಲ." : "You haven’t saved any complete Surahs yet."}</p>}
        </section>
        <section aria-labelledby="quran-saved-ayahs-heading">
          <h3 id="quran-saved-ayahs-heading" className="mb-2 text-sm font-semibold text-[var(--mobile-quran-accent)]">{kn ? "ಬುಕ್‌ಮಾರ್ಕ್ ಮಾಡಿದ ಆಯತ್‌ಗಳು" : "Bookmarked Ayahs"}</h3>
          {ayahs.length ? <ul className="space-y-2">{ayahs.map((item) => <li key={item.id}><MobileSurface className="p-3">
            <Link href={item.href} prefetch={false} className="flex min-h-11 items-center gap-2 font-semibold text-[var(--mobile-text)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]"><BookOpen size={17} className="shrink-0 text-[var(--mobile-quran-accent)]" /><span className="min-w-0 flex-1">{item.title}</span><ArrowRight size={16} className="shrink-0 text-[var(--mobile-quran-accent)]" /></Link>
            <BookmarkButton type="quran" id={item.id} onRemove={refresh} mobileAppearance />
          </MobileSurface></li>)}</ul> : <p className="rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-3 text-sm leading-5 text-[var(--mobile-text-secondary)]">{kn ? "ನೀವು ಇನ್ನೂ ಯಾವುದೇ ಆಯತ್‌ಗಳನ್ನು ಬುಕ್‌ಮಾರ್ಕ್ ಮಾಡಿಲ್ಲ." : "You haven’t bookmarked any ayahs yet."}</p>}
        </section>
      </div>;
    }}</PersonalPages>
  </MobileAuthCard>}</MobileAccountGate>;
}
