"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import AskQuestionBox from "@/components/AskQuestionBox";
import { useAppLanguage } from "../../AppLanguageContext";

const copy = {
  en: {
    back: "Back to Q&A",
    title: "Ask a question",
    intro: "Couldn’t find the answer you need? Send your question to our team.",
  },
  kn: {
    back: "ಪ್ರಶ್ನೋತ್ತರಕ್ಕೆ ಹಿಂತಿರುಗಿ",
    title: "ಪ್ರಶ್ನೆ ಕೇಳಿ",
    intro:
      "ನಿಮಗೆ ಬೇಕಾದ ಉತ್ತರ ಸಿಗಲಿಲ್ಲವೇ? ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ನಮ್ಮ ತಂಡಕ್ಕೆ ಕಳುಹಿಸಿ.",
  },
};

export default function QnaSubmitScreen() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { language } = useAppLanguage();
  const t = copy[language];
  const initialQuestion = searchParams.get("question") || "";

  return (
    <main className="min-h-[calc(100dvh-68px)] w-full min-w-0 px-4 pb-8 pt-5 text-[var(--mobile-text)] sm:px-6">
      <Link
        href={`/app/qna${initialQuestion ? `?query=${encodeURIComponent(initialQuestion)}` : ""}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--mobile-interactive)] px-3 text-sm font-semibold text-[var(--mobile-on-brand)] underline underline-offset-4 decoration-current active:bg-[var(--mobile-interactive-hover)]"
      >
        <ArrowLeft size={17} aria-hidden="true" />
        {t.back}
      </Link>
      <section className="mt-3 rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-5 shadow-sm sm:p-6">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--mobile-text)]">
          {t.title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--mobile-text-muted)]">{t.intro}</p>
      </section>
      <div className="-mx-4 mt-1 sm:mx-0">
        <AskQuestionBox
          key={initialQuestion}
          initialQuestion={initialQuestion}
          language={language}
          forceOpen
          onClose={() => router.back()}
        />
      </div>
    </main>
  );
}
