"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AskQuestionBox from "@/components/AskQuestionBox";
import { useLanguage } from "@/context/LanguageContext";

function QuestionSubmissionPage() {
  const searchParams = useSearchParams();
  const initialQuestion = searchParams.get("question") || "";
  const { lang } = useLanguage();
  const kn = lang === "kn";

  return <main className="mx-auto min-h-[70vh] w-full max-w-5xl px-4 py-8 sm:px-6">
    <Link href="/" className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-[#104B84] underline">{kn ? "ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ" : "Back to home"}</Link>
    <AskQuestionBox key={initialQuestion} initialQuestion={initialQuestion} language={lang} />
  </main>;
}

export default function QuestionSubmissionRoute() {
  return <Suspense fallback={<main className="min-h-[70vh] px-4 py-8" aria-busy="true" />}><QuestionSubmissionPage /></Suspense>;
}
