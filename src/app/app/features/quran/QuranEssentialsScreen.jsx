"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileScreenHeader, MobileSegmentedControl } from "../../components/MobilePrimitives";
import { useQuranReader } from "./useQuranReader";
import { saveRecentSurah } from "../../../../lib/quranRecent.js";
import { QURAN_ESSENTIAL_AYAH_ANCHORS, QURAN_ESSENTIAL_SURAH_NUMBERS } from "../../../../lib/quranEssentials.js";

const ESSENTIAL_SURAHS = QURAN_ESSENTIAL_SURAH_NUMBERS;
const KANNADA_NAMES = { 36: "ಯಾಸೀನ್", 32: "ಅಸ್ಸಜ್ದಾ", 55: "ಅರ್ ರಹ್ಮಾನ್", 44: "ಅದ್ದುಖಾನ್", 48: "ಅಲ್ ಫತ್", 59: "ಅಲ್ ಹಶ್ರ್", 56: "ಅಲ್ ವಾಕಿಅ", 67: "ಅಲ್ ಮುಲ್ಕ್", 18: "ಅಲ್ ಕಹ್ಫ್", 73: "ಅಲ್ ಮುಝ್ಝಮ್ಮಿಲ್", 62: "ಅಲ್ ಜುಮುಅಹ್", 63: "ಅಲ್ ಮುನಾಫಿಕೂನ್" };
const AYAH_LABELS = {
  "law-anzalna": ["If We Had Sent Down", "ನಾವು ಇಳಿಸಿದ್ದರೆ", "لَوْ أَنزَلْنَا"],
  "qul-allahumma": ["Say: O Allah", "ಹೇಳಿರಿ: ಓ ಅಲ್ಲಾಹ್", "قُلِ ٱللَّهُمَّ"],
  "shahida-allah": ["Allah Bears Witness", "ಅಲ್ಲಾಹ್ ಸಾಕ್ಷಿ ವಹಿಸುತ್ತಾನೆ", "شَهِدَ ٱللَّهُ"],
  "ayat-al-kursi": ["Ayat al-Kursi", "ಆಯತುಲ್ ಕುರ್ಸಿ", "آيَةُ ٱلْكُرْسِيِّ"],
  "amanar-rasul": ["The Messenger Has Believed", "ರಸೂಲರು ವಿಶ್ವಾಸವಿಟ್ಟರು", "آمَنَ ٱلرَّسُولُ"],
  "laqad-jaakum": ["There Has Come to You", "ನಿಮ್ಮ ಬಳಿಗೆ ಬಂದಿದ್ದಾರೆ", "لَقَدْ جَاءَكُمْ"],
};

export default function QuranEssentialsScreen() {
  const { language } = useAppLanguage();
  const router = useRouter();
  const kn = language === "kn";
  const { dataset, surahMetadata, status } = useQuranReader();
  const [tab, setTab] = useState("surahs");
  const rows = useMemo(() => ESSENTIAL_SURAHS.map((number) => surahMetadata[number - 1]).filter(Boolean), [surahMetadata]);
  const open = (surah, ayah = 1) => {
    saveRecentSurah(surah);
    router.push(`/app/quran?surah=${surah}&ayah=${ayah}`);
  };
  const tabs = [{ value: "surahs", label: kn ? "ಸೂರಾಗಳು" : "Surahs" }, { value: "ayahs", label: kn ? "ಆಯತ್‌ಗಳು" : "Ayahs" }];

  return <main className="min-h-[calc(100dvh-70px)] bg-[var(--mobile-page)] pb-[calc(1rem+var(--mobile-safe-bottom))] text-[var(--mobile-text)]">
    <MobileScreenHeader title={kn ? "ಕುರ್‌ಆನ್ ಅಗತ್ಯ ಪಠಣಗಳು" : "Quran Essentials"} leading={<Link href="/app/library" aria-label={kn ? "ಗ್ರಂಥಾಲಯಕ್ಕೆ ಹಿಂತಿರುಗಿ" : "Back to library"} className="grid size-11 place-items-center rounded-lg text-[var(--mobile-on-header)]"><ArrowLeft size={19} /></Link>} />
    <section className="mx-3 mt-4 sm:mx-4" aria-label={kn ? "ಕುರ್‌ಆನ್ ಅಗತ್ಯ ಪಠಣಗಳು" : "Quran Essentials"}>
      <MobileSegmentedControl items={tabs} value={tab} onChange={setTab} label={kn ? "ಕುರ್‌ಆನ್ ಅಗತ್ಯ ವಿಭಾಗ" : "Quran Essentials sections"} />
      {status.loading && !dataset ? <p role="status" className="py-8 text-center text-sm text-[var(--mobile-text-secondary)]">{kn ? "ಕುರ್‌ಆನ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ…" : "Loading Quran…"}</p> : !dataset ? <p role="alert" className="py-8 text-center text-sm text-[var(--mobile-error)]">{status.error}</p> : tab === "surahs" ? <ol className="mt-3 overflow-hidden rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)]">{rows.map((metadata) => <li key={metadata.number} className="border-b border-[var(--mobile-divider)] last:border-0"><button type="button" onClick={() => open(metadata.number)} className="flex min-h-[58px] w-full items-center gap-3 px-3 text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--mobile-focus)]"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--mobile-selected)] text-xs font-semibold text-[var(--mobile-quran-accent)]">{metadata.number}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{kn ? KANNADA_NAMES[metadata.number] : metadata.canonicalName}</span><span dir="rtl" lang="ar" className="quran-arabic block text-right text-base leading-6 text-[var(--mobile-text-secondary)]">{metadata.arabicName}</span></span><span className="shrink-0 text-xs text-[var(--mobile-text-muted)]">{kn ? `${metadata.ayahCount} ಆಯತ್` : `${metadata.ayahCount} Ayahs`}</span><ChevronRight size={17} className="shrink-0 text-[var(--mobile-text-muted)]" /></button></li>)}</ol> : <ol className="mt-3 overflow-hidden rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)]">{QURAN_ESSENTIAL_AYAH_ANCHORS.map((item) => { const [headingEn, headingKn, arabic] = AYAH_LABELS[item.key]; const { surah, ayah } = item; const metadata = surahMetadata[surah - 1]; return <li key={item.key} className="border-b border-[var(--mobile-divider)] last:border-0"><button type="button" onClick={() => open(surah, ayah)} className="flex min-h-[62px] w-full items-center gap-3 px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--mobile-focus)]"><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{kn ? headingKn : headingEn}</span><span dir="rtl" lang="ar" className="quran-arabic block text-right text-lg leading-7">{arabic}</span></span><span className="shrink-0 text-right text-xs leading-5 text-[var(--mobile-text-muted)]"><span className="block">{kn ? KANNADA_NAMES[surah] : metadata?.canonicalName}</span><span>{surah}:{ayah}</span></span><ChevronRight size={17} className="shrink-0 text-[var(--mobile-text-muted)]" /></button></li>; })}</ol>}
      </section>
  </main>;
}
