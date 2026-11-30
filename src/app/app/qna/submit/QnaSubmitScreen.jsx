"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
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
    intro: "ನಿಮಗೆ ಬೇಕಾದ ಉತ್ತರ ಸಿಗಲಿಲ್ಲವೇ? ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ನಮ್ಮ ತಂಡಕ್ಕೆ ಕಳುಹಿಸಿ.",
  },
};

export default function QnaSubmitScreen() {
  const searchParams = useSearchParams();
  const { language } = useAppLanguage();
  const t = copy[language];
  const initialQuestion = searchParams.get("question") || "";

  return (
    <main className="min-h-[calc(100dvh-68px)] w-full min-w-0 px-4 pb-8 pt-5 text-slate-700 sm:px-6">
      <Link href="/app/qna" className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-[#142C54] active:bg-blue-50">
        {t.back}
      </Link>
      <section className="mt-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80 sm:p-6">
        <h1 className="text-xl font-semibold tracking-tight text-[#142C54]">{t.title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{t.intro}</p>
      </section>
      <div className="-mx-4 mt-1 sm:mx-0">
        <AskQuestionBox
          key={initialQuestion}
          initialQuestion={initialQuestion}
          forceOpen
        />
      </div>
    </main>
  );
}
