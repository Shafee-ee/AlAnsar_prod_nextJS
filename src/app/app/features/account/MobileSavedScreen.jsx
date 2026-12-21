"use client";

import { useState } from "react";
import Link from "next/link";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileAuthCard, useMobileAuthCopy } from "../auth/MobileAuthUI";
import { mobileAccountPaths } from "../auth/mobileAuthNavigation";
import BookmarkButton from "./BookmarkButton";
import MobileAccountGate from "./MobileAccountGate";
import { mobileLibraryCopy } from "./mobileLibraryCopy";
import PersonalPages from "./PersonalPages";
import SurahArtwork from "../quran/SurahArtwork";

function SavedLibrary({ user, language, t }) {
  const [filter, setFilter] = useState("all");
  const params = new URLSearchParams({ lang: language });
  if (filter !== "all") params.set("type", filter);

  return <>
    <div role="group" aria-label={t.filterLabel} className="mt-4 grid grid-cols-3 gap-1.5">
      {Object.entries(t.filters).map(([type, label]) => (
        <button key={type} type="button" onClick={() => setFilter(type)} aria-pressed={filter === type}
          className={`min-h-11 min-w-0 rounded-lg border px-1 text-xs font-semibold leading-4 [overflow-wrap:anywhere] ${filter === type
            ? "border-[#B9CADD] bg-[var(--mobile-selected)] text-[var(--mobile-interactive)]" : "border-[#DCE4ED] bg-white text-[#42566E]"}`}>
          {label}
        </button>
      ))}
    </div>
    <PersonalPages key={filter} user={user} endpoint={`/api/bookmarks?${params}`} t={t}>{({ items }, refresh) => (
      items.length ? <ul className="space-y-3">
        {items.map((item) => (
          <li key={`${item.type}:${item.id}`} className="rounded-xl border border-[#DCE4ED] bg-white p-3">
            <p className="text-xs font-semibold text-[#42566E]">{item.type === "quran" ? (item.contentKind === "surah" ? t.savedSurah : t.savedAyah) : t.filters[item.type]}</p>
            {item.type === "quran" && item.contentKind === "surah" ? <div className="flex items-center gap-3">
              <SurahArtwork metadata={{ number: item.surahNumber, canonicalName: item.title, arabicName: item.arabicName || "" }} />
              <Link href={item.href} prefetch={false} className="flex min-h-11 min-w-0 flex-1 items-center py-1 text-sm font-semibold leading-5 text-[var(--mobile-brand)] underline-offset-2 [overflow-wrap:anywhere] hover:underline">{item.title}</Link>
            </div> : <Link href={item.href} prefetch={false} lang={item.language}
              className="flex min-h-11 items-center py-1 text-sm font-semibold leading-5 text-[var(--mobile-brand)] underline-offset-2 [overflow-wrap:anywhere] hover:underline">
              {item.title || t.filters[item.type]}
            </Link>}
            <BookmarkButton type={item.type} id={item.id} onRemove={refresh} />
          </li>
        ))}
      </ul> : <p className="text-sm text-[#42566E]">{t.emptySaved}</p>
    )}</PersonalPages>
  </>;
}

export default function MobileSavedScreen() {
  const { language } = useAppLanguage();
  const t = mobileLibraryCopy[language];
  const { saved } = useMobileAuthCopy();
  return <MobileAccountGate title={saved} destination={mobileAccountPaths.saved}>{({ user }) => (
    <MobileAuthCard title={saved}><SavedLibrary key={user.uid} user={user} language={language} t={t} /></MobileAuthCard>
  )}</MobileAccountGate>;
}
