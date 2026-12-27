"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";
import { AuthError, AuthStatus, MobileAuthCard, secondaryButton, useMobileAuthCopy } from "../auth/MobileAuthUI";
import { mobileAccountPaths } from "../auth/mobileAuthNavigation";
import MobileAccountGate from "./MobileAccountGate";
import { mobileLibraryCopy } from "./mobileLibraryCopy";
import PersonalPages from "./PersonalPages";
import { usePersonalContent } from "./usePersonalContent";
import { MobileBackButton } from "../../components/MobilePrimitives";

const endpoint = "/api/workflow/submitted";
const submittedPath = mobileAccountPaths.submitted;

function SubmissionMeta({ item, language, t }) {
  return <div className="flex flex-wrap items-center gap-2 text-xs text-[#42566E]">
    {item.createdAt && <time dateTime={item.createdAt}>
      {t.date} {new Intl.DateTimeFormat(language === "kn" ? "kn-IN" : "en-IN", { dateStyle: "medium" }).format(new Date(item.createdAt))}
    </time>}
    <span className="rounded-full bg-[var(--mobile-selected)] px-2.5 py-1 font-semibold text-[var(--mobile-brand)]">{t.statuses[item.status]}</span>
  </div>;
}

function SubmissionDetail({ user, id, language, t }) {
  const url = `${endpoint}?${new URLSearchParams({ id, lang: language })}`;
  const { data, error, loading, refresh } = usePersonalContent(user, url);
  if (loading) return <AuthStatus>{t.loading}</AuthStatus>;
  if (error) return <>
    <AuthError>{error === 404 ? t.missing : t.error}</AuthError>
    {error !== 404 && <button type="button" className={secondaryButton + " mt-3"} onClick={refresh}>{t.retry}</button>}
  </>;
  const item = data.submission;
  return <article className="mt-4 space-y-4">
    <SubmissionMeta item={item} language={language} t={t} />
    <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-[15px] leading-6 text-[#142C54]">{item.question || t.defaultQuestion}</p>
    {item.status === "answered" && (
      <section className="border-t border-[#DCE4ED] pt-4">
        <h2 className="font-serif text-xl font-semibold text-[var(--mobile-brand)]">{t.releasedAnswer}</h2>
        <p lang={item.answer?.language} className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-6 text-[#27364A]">
          {item.answer?.text || t.unavailableAnswer}
        </p>
      </section>
    )}
  </article>;
}

export default function MobileSubmittedScreen({ id }) {
  const { language } = useAppLanguage();
  const authCopy = useMobileAuthCopy();
  const t = mobileLibraryCopy[language];
  const title = id ? t.submission : authCopy.submitted;
  const destination = id ? `${submittedPath}/${encodeURIComponent(id)}` : submittedPath;

  return <MobileAccountGate title={title} destination={destination}>{({ user }) => (
    <MobileAuthCard title={title}>
      {id ? <>
        <div className="mt-3"><MobileBackButton href={submittedPath} label={t.back} /></div>
        <SubmissionDetail user={user} id={id} language={language} t={t} />
      </> : <>
        <Link href="/app/qna/submit" className={secondaryButton + " mt-4 w-full"}>{t.ask}</Link>
        <PersonalPages key={user.uid} user={user} endpoint={endpoint} t={t}>{({ submissions }) => (
          submissions.length ? <ul className="space-y-2">
            {submissions.map((item) => (
              <li key={item.id}>
                <Link href={`${submittedPath}/${encodeURIComponent(item.id)}`} prefetch={false}
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-[#DCE4ED] bg-white p-3 text-[#142C54] hover:bg-[#F3F7FB]">
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="line-clamp-3 [overflow-wrap:anywhere] text-sm font-semibold leading-5">{item.question || t.defaultQuestion}</p>
                    <SubmissionMeta item={item} language={language} t={t} />
                  </div>
                  <ChevronRight className="shrink-0 text-[var(--mobile-brand)]" size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul> : <p className="text-sm text-[#42566E]">{t.emptyQuestions}</p>
        )}</PersonalPages>
      </>}
    </MobileAuthCard>
  )}</MobileAccountGate>;
}
