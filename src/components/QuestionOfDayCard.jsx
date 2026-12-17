"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export default function QuestionOfDayCard() {
  const { lang } = useLanguage();
  const [question, setQuestion] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/question-of-day?lang=${lang}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error("Question of the Day unavailable")),
      )
      .then((data) => {
        if (!controller.signal.aborted) setQuestion(data.question || null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setQuestion(null);
      });
    return () => controller.abort();
  }, [lang]);

  return (
    <section className="mx-auto mt-6 w-full max-w-6xl px-6">
      <Link
        href={
          question?.id
            ? `/qna/${encodeURIComponent(question.id)}?lang=${lang}`
            : "/qna"
        }
        className="flex min-h-[82px] items-center gap-3 rounded-2xl border border-[#D8E3EF] bg-white p-4 shadow-sm transition hover:shadow-md"
      >
        <Star
          size={22}
          className="shrink-0 text-[#15558C]"
          aria-hidden="true"
        />
        <span className="min-w-0">
          <span className="block text-sm font-bold text-[#104B84]">
            {lang === "kn" ? "ದಿನದ ಪ್ರಶ್ನೆ" : "Question of the Day"}
          </span>
          <span className="mt-1 block text-sm font-semibold leading-5 text-[#142C54]">
            {question?.question ||
              (lang === "kn"
                ? "ಇಂದಿನ ಪ್ರಶ್ನೆ ಲೋಡ್ ಆಗುತ್ತಿದೆ…"
                : "Loading today’s question…")}
          </span>
        </span>
      </Link>
    </section>
  );
}
