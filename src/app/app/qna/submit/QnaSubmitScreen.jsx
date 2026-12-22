"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useSearchParams } from "next/navigation";
import AskQuestionBox from "@/components/AskQuestionBox";
import { useAppLanguage } from "../../AppLanguageContext";

export default function QnaSubmitScreen() {
  const searchParams = useSearchParams();
  const { language } = useAppLanguage();
  const initialQuestion = searchParams.get("question") || "";
  const back = language === "kn" ? "ಪ್ರಶ್ನೋತ್ತರಕ್ಕೆ ಹಿಂತಿರುಗಿ" : "Back to Q&A";
  return <main className="min-h-[calc(100dvh-68px)] w-full min-w-0 px-4 pb-8 pt-5 text-[var(--mobile-text)] sm:px-6">
    <Link href={`/app/qna${initialQuestion ? `?query=${encodeURIComponent(initialQuestion)}` : ""}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--mobile-interactive)] px-3 text-sm font-semibold text-[var(--mobile-on-brand)] underline underline-offset-4 decoration-current active:bg-[var(--mobile-interactive-hover)]">
      <ArrowLeft size={17} aria-hidden="true" />{back}
    </Link>
    <div className="-mx-4 mt-1 sm:mx-0"><AskQuestionBox key={initialQuestion} initialQuestion={initialQuestion} language={language} /></div>
  </main>;
}
