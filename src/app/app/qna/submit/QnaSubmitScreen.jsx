"use client";

import { useSearchParams } from "next/navigation";
import AskQuestionBox from "@/components/AskQuestionBox";
import { MobileBackButton } from "../../components/MobilePrimitives";
import { useAppLanguage } from "../../AppLanguageContext";

export default function QnaSubmitScreen() {
  const searchParams = useSearchParams();
  const { language } = useAppLanguage();
  const initialQuestion = searchParams.get("question") || "";
  const back = language === "kn" ? "ಪ್ರಶ್ನೋತ್ತರಕ್ಕೆ ಹಿಂತಿರುಗಿ" : "Back to Q&A";
  return <main className="min-h-[calc(100dvh-68px)] w-full min-w-0 px-4 pb-8 pt-5 text-[var(--mobile-text)] sm:px-6">
    <MobileBackButton href={`/app/qna${initialQuestion ? `?query=${encodeURIComponent(initialQuestion)}` : ""}`} label={back} />
    <div className="-mx-4 mt-1 sm:mx-0"><AskQuestionBox key={initialQuestion} initialQuestion={initialQuestion} language={language} /></div>
  </main>;
}
