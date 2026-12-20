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
    <section className="mx-auto mt-3 max-w-2xl rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6">
      <h1 className="text-xl font-semibold tracking-tight text-[#142C54]">{kn ? "ಪ್ರಶ್ನೆ ಕೇಳಿ" : "Submit a question"}</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">{kn ? "ಪ್ರಕಟಿತ ಪ್ರಶ್ನೋತ್ತರಗಳನ್ನು ಪರಿಶೀಲಿಸಿದ ನಂತರವೂ ಉತ್ತರ ಸಿಗದಿದ್ದರೆ, ಸೈನ್ ಇನ್ ಮಾಡಿ ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸಿ." : "If you still need an answer after checking the published Q&A archive, sign in to submit your question."}</p>
    </section>
    <AskQuestionBox key={initialQuestion} initialQuestion={initialQuestion} language={lang} forceOpen />
  </main>;
}

export default function QuestionSubmissionRoute() {
  return <Suspense fallback={<main className="min-h-[70vh] px-4 py-8" aria-busy="true" />}><QuestionSubmissionPage /></Suspense>;
}
