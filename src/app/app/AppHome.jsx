"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import BookmarkButton from "./features/account/BookmarkButton";
import QnaShareButton from "@/components/QnaShareButton";
import EditorialEngagement from "./features/engagement/EditorialEngagement";
import { useAppLanguage } from "./AppLanguageContext";

const EXPLORE_TOPICS = [
  { en: "Namaz", kn: "ನಮಾಝ್" },
  { en: "Wudu", kn: "ವುಝೂ" },
  { en: "Zakat", kn: "ಝಕಾತ್" },
  { en: "Dua", kn: "ದುಆ" },
  { en: "Fasting", kn: "ಉಪವಾಸ" },
  { en: "Hajj and Umrah", kn: "ಹಜ್ ಮತ್ತು ಉಮ್ರಾ" },
  { en: "Qiyamah", kn: "ಕಿಯಾಮತ್" },
  { en: "Festivals", kn: "ಹಬ್ಬಗಳು" },
  { en: "Marriage", kn: "ವಿವಾಹ" },
  { en: "Birth", kn: "ಜನನ" },
  { en: "Inheritance", kn: "ವಾರಸುದಾರಿಕೆ" },
  { en: "Transactions", kn: "ವ್ಯವಹಾರಗಳು" },
  { en: "Death", kn: "ಮರಣ" },
  { en: "Vows", kn: "ಹರಕೆಗಳು" },
  { en: "Dress and Adornment", kn: "ಉಡುಗೆ ಮತ್ತು ಅಲಂಕಾರ" },
  { en: "Children", kn: "ಮಕ್ಕಳು" },
  { en: "Thwalakh", kn: "ತ್ವಲಾಖ್" },
  { en: "Mayyith", kn: "ಮಯ್ಯಿತ್" },
  { en: "Bathing and Menstruation", kn: "ಸ್ನಾನ & ಹೈಳ್" },
];

const copy = {
  en: {
    tagline: "Knowledge for everyday life",
    language: "Language",
    english: "English",
    kannada: "ಕನ್ನಡ",
    greeting: "Assalamu alaikum",
    heading: "Knowledge to guide your day.",
    intro:
      "Explore trusted answers and thoughtful reading from Al Ansar Weekly.",
    searchLabel: "Questions & Answers",
    searchHeading: "What would you like to know?",
    placeholder: "Search questions and answers",
    searchAria: "Search questions and answers",
    submit: "Search",
    explore: "Explore topics",
    exploreHint: "Choose a topic to find related answers.",
    back: "Back to results",
    question: "Question",
    strong: "Strong match",
    close: "Very close",
    related: "Related answer",
    unavailable: "The answer is not available for this result.",
    loading: "Searching the Q&A archive…",
    error: "Search is unavailable right now.",
    retryHint: "Please check your connection and try again.",
    retry: "Try again",
    none: "No matching answers",
    noMatch: "We couldn’t find an answer for",
    noMatchTail: "Try different words or ask a more specific question.",
    bestMatch: "Best matching answer",
    readFullAnswer: "Read full answer",
    otherMatches: "Other relevant questions",
    possible: "Possible answers",
    topicMatches: (topic) => `Questions about ${topic}`,
    noTopicResults: (topic) => `No questions found for ${topic} yet.`,
    loadingAnswer: "Loading Q&A…",
    answerError: "Could not load this Q&A.",
    relatedQuestions: "Related questions",
    relatedLoading: "Loading related questions…",
    answer: "Answer",
    library: "Your library",
    quick: "Quick access",
    quickLinks: [
      "Explore Topics",
      "Articles",
      "Islamic Calendar",
      "Ask a Question",
    ],
    quickDetails: [
      "Browse the knowledge library",
      "Read the latest reflections",
      "Dates and observances",
      "Send a question to our team",
    ],
    askQuestion: "Submit your question",
    didntFind: "Didn't find the answer you were looking for?",
    submitToScholars: "Submit your question to our scholars.",
    askQuestionPrompt: "Didn't find your answer? Submit a question",
    nav: ["Home", "Explore", "Saved", "Profile"],
    navAria: "Main navigation",
    answerAria: "Answer",
  },
  kn: {
    tagline: "ದೈನಂದಿನ ಜೀವನಕ್ಕೆ ಜ್ಞಾನ",
    language: "ಭಾಷೆ",
    english: "English",
    kannada: "ಕನ್ನಡ",
    greeting: "ಅಸ್ಸಲಾಮು ಅಲೈಕುಂ",
    heading: "ನಿಮ್ಮ ದಿನಕ್ಕೆ ಮಾರ್ಗದರ್ಶಕ ಜ್ಞಾನ.",
    intro:
      "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆಯ ವಿಶ್ವಾಸಾರ್ಹ ಉತ್ತರಗಳು ಮತ್ತು ಚಿಂತನಪೂರ್ಣ ಲೇಖನಗಳನ್ನು ಅನ್ವೇಷಿಸಿ.",
    searchLabel: "ಪ್ರಶ್ನೆಗಳು ಮತ್ತು ಉತ್ತರಗಳು",
    searchHeading: "ನೀವು ಏನು ತಿಳಿಯಲು ಬಯಸುತ್ತೀರಿ?",
    placeholder: "ಪ್ರಶ್ನೆಗಳು ಮತ್ತು ಉತ್ತರಗಳನ್ನು ಹುಡುಕಿ",
    searchAria: "ಪ್ರಶ್ನೆಗಳು ಮತ್ತು ಉತ್ತರಗಳನ್ನು ಹುಡುಕಿ",
    submit: "ಹುಡುಕಿ",
    explore: "ವಿಷಯಗಳನ್ನು ಅನ್ವೇಷಿಸಿ",
    exploreHint: "ಸಂಬಂಧಿತ ಉತ್ತರಗಳನ್ನು ಹುಡುಕಲು ವಿಷಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
    back: "ಫಲಿತಾಂಶಗಳಿಗೆ ಹಿಂತಿರುಗಿ",
    question: "ಪ್ರಶ್ನೆ",
    strong: "ಬಲವಾದ ಹೊಂದಾಣಿಕೆ",
    close: "ತುಂಬಾ ಹತ್ತಿರ",
    related: "ಸಂಬಂಧಿತ ಉತ್ತರ",
    unavailable: "ಈ ಫಲಿತಾಂಶಕ್ಕೆ ಉತ್ತರ ಲಭ್ಯವಿಲ್ಲ.",
    loading: "ಪ್ರಶ್ನೋತ್ತರ ಸಂಗ್ರಹದಲ್ಲಿ ಹುಡುಕಲಾಗುತ್ತಿದೆ…",
    error: "ಈಗ ಹುಡುಕಾಟ ಲಭ್ಯವಿಲ್ಲ.",
    retryHint: "ನಿಮ್ಮ ಸಂಪರ್ಕವನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
    none: "ಹೊಂದಾಣಿಕೆಯ ಉತ್ತರಗಳು ಕಂಡುಬಂದಿಲ್ಲ",
    noMatch: "ಇದಕ್ಕೆ ಉತ್ತರ ಕಂಡುಬಂದಿಲ್ಲ:",
    noMatchTail: "ಬೇರೆ ಪದಗಳನ್ನು ಬಳಸಿ ಅಥವಾ ಹೆಚ್ಚು ನಿರ್ದಿಷ್ಟವಾಗಿ ಕೇಳಿ.",
    bestMatch: "ಅತ್ಯುತ್ತಮ ಹೊಂದಾಣಿಕೆಯ ಉತ್ತರ",
    readFullAnswer: "ಪೂರ್ಣ ಉತ್ತರ ಓದಿ",
    otherMatches: "ಇತರ ಸಂಬಂಧಿತ ಪ್ರಶ್ನೆಗಳು",
    possible: "ಸಂಭಾವ್ಯ ಉತ್ತರಗಳು",
    topicMatches: (topic) => `${topic} ಕುರಿತ ಪ್ರಶ್ನೆಗಳು`,
    noTopicResults: (topic) =>
      `${topic} ವಿಷಯಕ್ಕೆ ಸಂಬಂಧಿಸಿದ ಪ್ರಶ್ನೆಗಳು ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ.`,
    loadingAnswer: "ಪ್ರಶ್ನೋತ್ತರವನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
    answerError: "ಈ ಪ್ರಶ್ನೋತ್ತರವನ್ನು ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    relatedQuestions: "ಸಂಬಂಧಿತ ಪ್ರಶ್ನೆಗಳು",
    relatedLoading: "ಸಂಬಂಧಿತ ಪ್ರಶ್ನೆಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
    answer: "ಉತ್ತರ",
    library: "ನಿಮ್ಮ ಗ್ರಂಥಾಲಯ",
    quick: "ತ್ವರಿತ ಪ್ರವೇಶ",
    quickLinks: [
      "ವಿಷಯಗಳನ್ನು ಅನ್ವೇಷಿಸಿ",
      "ಲೇಖನಗಳು",
      "ಇಸ್ಲಾಮಿಕ್ ಕ್ಯಾಲೆಂಡರ್",
      "ಪ್ರಶ್ನೆ ಕೇಳಿ",
    ],
    quickDetails: [
      "ಜ್ಞಾನ ಭಂಡಾರವನ್ನು ವೀಕ್ಷಿಸಿ",
      "ಇತ್ತೀಚಿನ ಚಿಂತನಗಳನ್ನು ಓದಿ",
      "ದಿನಾಂಕಗಳು ಮತ್ತು ಆಚರಣೆಗಳು",
      "ನಮ್ಮ ತಂಡಕ್ಕೆ ಪ್ರಶ್ನೆ ಕಳುಹಿಸಿ",
    ],
    askQuestion: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸಿ",
    didntFind: "ನೀವು ಹುಡುಕುತ್ತಿದ್ದ ಉತ್ತರ ಸಿಗಲಿಲ್ಲವೇ?",
    submitToScholars: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ನಮ್ಮ ವಿದ್ವಾಂಸರಿಗೆ ಸಲ್ಲಿಸಿ.",
    askQuestionPrompt: "ನಿಮ್ಮ ಉತ್ತರ ಸಿಗಲಿಲ್ಲವೇ? ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸಿ",
    nav: ["ಮುಖಪುಟ", "ಅನ್ವೇಷಿಸಿ", "ಉಳಿಸಿದವು", "ಪ್ರೊಫೈಲ್"],
    navAria: "ಮುಖ್ಯ ನ್ಯಾವಿಗೇಶನ್",
    answerAria: "ಉತ್ತರ",
  },
};

function AnswerSource({ result, language }) {
  const imamName = result?.imamName || result?.imam_name;
  const sourceTitle = result?.sourceTitle || result?.source_title;
  const samputa = result?.samputa === "" ? null : (result?.samputa ?? null);
  const sanchike = result?.sanchike === "" ? null : (result?.sanchike ?? null);
  const hasAttribution = Boolean(
    imamName || sourceTitle || Number(samputa) > 0 || Number(sanchike) > 0,
  );

  return (
    <div className="mt-5 border-l-4 border-green-300 pl-4 text-sm leading-relaxed text-[#475569]">
      <p className="mb-2 font-semibold text-[#142C54]">
        {language === "en" ? "Answer source" : "ಉತ್ತರದ ಮೂಲ"}
      </p>
      {hasAttribution ? (
        <>
          {imamName && (
            <p>
              {language === "en" ? "Answered by: " : "ಉತ್ತರಿಸಿದವರು: "}
              <strong>{imamName}</strong>
            </p>
          )}
          {sourceTitle && (
            <p>
              {language === "en" ? "Source: " : "ಮೂಲ: "}
              <strong>{sourceTitle}</strong>
            </p>
          )}
          {(samputa !== null || sanchike !== null) && (
            <p>
              {samputa !== null && (
                <span>
                  {language === "en" ? "Samputa " : "ಸಂಪುಟ "}
                  {samputa}
                </span>
              )}
              {samputa !== null && sanchike !== null && " · "}
              {sanchike !== null && (
                <span>
                  {language === "en" ? "Sanchike " : "ಸಂಚಿಕೆ "}
                  {sanchike}
                </span>
              )}
            </p>
          )}
        </>
      ) : language === "en" ? (
        <p>Published from the official Al Ansar Weekly Q&A archive.</p>
      ) : (
        <p>
          ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆಯ ಅಧಿಕೃತ ಪ್ರಶ್ನೋತ್ತರ ಆರ್ಕೈವ್‌ನಿಂದ ಪ್ರಕಟಿಸಲಾಗಿದೆ.
        </p>
      )}
    </div>
  );
}

export default function AppHome() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const linkedAnswer = searchParams.get("answer");
  const linkedQuery = searchParams.get("query") || "";
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("idle");
  const [results, setResults] = useState([]);
  const [bestResult, setBestResult] = useState(null);
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [selectedResult, setSelectedResult] = useState(null);
  const [openingResult, setOpeningResult] = useState(null);
  const [discoveryType, setDiscoveryType] = useState("search");
  const [activeTopic, setActiveTopic] = useState(null);
  const [answerStatus, setAnswerStatus] = useState("idle");
  const { language } = useAppLanguage();
  const previousLanguage = useRef(language);
  const discoveryRequest = useRef(0);
  const answerRequest = useRef(0);
  const answerCache = useRef(new Map());
  const returnScroll = useRef(0);
  const initialSearch = useRef("");
  const t = copy[language];

  useEffect(() => {
    if (
      linkedQuery &&
      !linkedAnswer &&
      linkedQuery !== submittedQuery &&
      status === "idle" &&
      initialSearch.current !== linkedQuery
    ) {
      initialSearch.current = linkedQuery;
      setQuery(linkedQuery);
      void submitSearch(undefined, linkedQuery);
    }
    // The query in the URL is the durable handoff from the compact homepage search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedQuery, linkedAnswer]);

  useEffect(() => {
    if (previousLanguage.current === language) return;
    previousLanguage.current = language;
    if (selectedResult || openingResult) {
      openResult(selectedResult || openingResult, true, Boolean(linkedAnswer));
    } else if (
      status !== "idle" &&
      (status === "done" || status === "loading")
    ) {
      if (discoveryType === "topic" && activeTopic)
        submitExploreTopic(activeTopic, true);
      else if (submittedQuery) submitSearch(undefined, submittedQuery, true);
    }
    // A language change should reload only the active view/results, never every answer in a list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  useEffect(() => {
    if (linkedAnswer) void openResult({ id: linkedAnswer }, true, true);
    // The language effect already reloads the open answer when needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedAnswer]);

  function closeAnswer() {
    answerRequest.current += 1;
    setSelectedResult(null);
    setOpeningResult(null);
    setAnswerStatus("idle");
    const destination = submittedQuery
      ? `/app/qna?query=${encodeURIComponent(submittedQuery)}`
      : "/app/qna";
    if (linkedAnswer) router.replace(destination, { scroll: false });
    window.setTimeout(
      () => window.scrollTo({ top: returnScroll.current, behavior: "instant" }),
      0,
    );
  }

  async function submitSearch(event, queryOverride = query, force = false) {
    event?.preventDefault();
    const searchQuery = queryOverride.trim();
    if (!searchQuery || (status === "loading" && !force)) return;

    const requestId = ++discoveryRequest.current;

    setQuery(searchQuery);
    setDiscoveryType("search");
    setActiveTopic(null);
    setStatus("loading");
    setResults([]);
    setBestResult(null);
    setSelectedResult(null);
    setAnswerStatus("idle");
    setSubmittedQuery(searchQuery);

    try {
      const response = await fetch("/api/qa-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: searchQuery,
          lang: language,
          selectedId: null,
        }),
      });
      const data = await response.json();
      if (!response.ok || data.success === false)
        throw new Error(data.error || "Search could not be completed.");
      if (requestId !== discoveryRequest.current) return;

      if (data.noMatch) {
        setBestResult(null);
        setResults([]);
      } else if (data.mode === "suggestions") {
        const suggestions = (data.suggestions || [])
          .slice(0, 10)
          .map((item) => ({ ...item, id: item.id, question: item.question }));
        setBestResult(suggestions[0] || null);
        setResults(suggestions.slice(1));
      } else if (data.mode === "explore")
        setResults(
          (data.results || [])
            .slice(0, 10)
            .map(({ id, question }) => ({ id, question })),
        );
      else if (data.bestMatch) {
        setBestResult(data.bestMatch);
        setResults([]);
      } else {
        setBestResult(null);
        setResults([]);
      }
      setStatus("done");
    } catch {
      if (requestId === discoveryRequest.current) setStatus("error");
    }
  }

  async function submitExploreTopic(topic, force = false) {
    if (status === "loading" && !force) return;
    const requestId = ++discoveryRequest.current;

    setDiscoveryType("topic");
    setActiveTopic(topic);
    setStatus("loading");
    setResults([]);
    setBestResult(null);
    setSelectedResult(null);
    setAnswerStatus("idle");
    setSubmittedQuery(topic[language]);

    try {
      const response = await fetch("/api/explore-topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topic.en, lang: language }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.reason || "Topic lookup could not be completed.");
      }
      if (requestId !== discoveryRequest.current) return;

      setResults(
        (data.results || [])
          .slice(0, 10)
          .map(({ id, question }) => ({ id, question })),
      );
      setStatus("done");
    } catch {
      if (requestId === discoveryRequest.current) setStatus("error");
    }
  }

  async function openResult(result, force = false, direct = false) {
    if (!result?.id) return;
    returnScroll.current = window.scrollY;
    const requestId = ++answerRequest.current;
    const cacheKey = `${result.id}:${language}`;
    const cached = !force && answerCache.current.get(cacheKey);
    setOpeningResult(result);
    setSelectedResult(null);
    setAnswerStatus("loading");
    if (cached) {
      setSelectedResult(cached);
      setOpeningResult(null);
      setAnswerStatus("idle");
      return;
    }

    try {
      const response = await fetch("/api/qna/by-id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: result.id, lang: language, mobile: true }),
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error("Answer is unavailable.");
      if (requestId !== answerRequest.current) return;

      const answerResult = {
        id: result.id,
        question: data.question,
        answer: data.answer,
        language: data.language,
        ...data.source,
        sourcePending: !direct && !data.source,
      };
      setSelectedResult(answerResult);
      setOpeningResult(null);
      setAnswerStatus("idle");

      if (direct) return;

      const secondaryData = Promise.all([
        data.source ||
          fetchSourceDetails(answerResult).catch((error) => {
            console.error("Could not load Q&A source details:", error);
            return null;
          }),
        fetch(
          `/api/qna/${encodeURIComponent(result.id)}/related?lang=${language}`,
        )
          .then(async (relatedResponse) => {
            if (!relatedResponse.ok) return [];
            const relatedData = await relatedResponse.json();
            return (relatedData.results || relatedData.related || [])
              .slice(0, 10)
              .map((item) => ({
                id: item.id,
                question:
                  language === "kn"
                    ? item.question_kn || item.question_en
                    : item.question_en || item.question_kn,
              }))
              .filter((item) => item.id && item.question);
          })
          .catch(() => []),
      ]);

      secondaryData
        .then(([sourceDetails, relatedQuestions]) => {
          if (requestId !== answerRequest.current) return;

          const completeResult = {
            ...answerResult,
            ...(sourceDetails || {}),
            sourcePending: false,
            relatedQuestions,
          };
          answerCache.current.set(cacheKey, completeResult);
          setSelectedResult((current) =>
            current?.id === result.id ? completeResult : current,
          );
        })
        .catch((error) => {
          if (requestId !== answerRequest.current) return;
          console.error("Could not load Q&A secondary details:", error);
          const answerWithFallback = {
            ...answerResult,
            sourcePending: false,
            relatedQuestions: [],
          };
          answerCache.current.set(cacheKey, answerWithFallback);
          setSelectedResult((current) =>
            current?.id === result.id ? answerWithFallback : current,
          );
        });
    } catch {
      if (requestId === answerRequest.current) setAnswerStatus("error");
    }
  }

  function retryRequest() {
    if (discoveryType === "topic" && activeTopic) {
      submitExploreTopic(activeTopic);
    } else {
      submitSearch(undefined, submittedQuery);
    }
  }

  function openAnswer(result) {
    if (!result?.id) return;
    const params = new URLSearchParams();
    if (submittedQuery) params.set("query", submittedQuery);
    params.set("answer", result.id);
    router.push(`/app/qna?${params}`, { scroll: false });
    void openResult(result);
  }

  function hasSourceDetails(result) {
    return Boolean(
      result?.imamName ||
      result?.imam_name ||
      result?.sourceTitle ||
      result?.source_title ||
      Number(result?.samputa) > 0 ||
      Number(result?.sanchike) > 0,
    );
  }

  async function fetchSourceDetails(result) {
    let questionEnglish = result.question;

    if (language === "kn") {
      const englishResponse = await fetch("/api/qna/by-id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: result.id, lang: "en" }),
      });
      const englishData = await englishResponse.json();
      if (englishResponse.ok && englishData.success && englishData.question) {
        questionEnglish = englishData.question;
      }
    }

    const response = await fetch("/api/qa-search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: questionEnglish,
        lang: "en",
        selectedId: null,
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.success) return null;

    const sourceResult = (data.suggestions || []).find(
      (item) => item.id === result.id,
    );
    if (!sourceResult) return null;

    return {
      imamName: sourceResult.imamName || sourceResult.imam_name || "",
      sourceTitle: sourceResult.sourceTitle || sourceResult.source_title || "",
      samputa:
        sourceResult.samputa === "" ? null : (sourceResult.samputa ?? null),
      sanchike:
        sourceResult.sanchike === "" ? null : (sourceResult.sanchike ?? null),
    };
  }

  const hasSearch = status !== "idle";
  const imamName = selectedResult?.imamName || selectedResult?.imam_name;
  const sourceTitle =
    selectedResult?.sourceTitle || selectedResult?.source_title;
  const samputa =
    selectedResult?.samputa === "" ? null : (selectedResult?.samputa ?? null);
  const sanchike =
    selectedResult?.sanchike === "" ? null : (selectedResult?.sanchike ?? null);
  const hasSourceAttribution = hasSourceDetails(selectedResult);

  return (
    <main className="min-h-[calc(100dvh-68px)] w-full min-w-0 bg-[#F8FAFC] px-5 pb-10 pt-5 text-[#334155] sm:px-7">
      {selectedResult ? (
        <section className="pt-8" aria-label={t.answerAria}>
          <button
            type="button"
            onClick={closeAnswer}
            className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-[#142C54]"
          >
            <ChevronLeft size={18} aria-hidden="true" /> {t.back}
          </button>
          <article className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-[#E8EDF5]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              {t.question}
            </p>
            <h1
              lang={selectedResult.language}
              className="mt-2 break-words text-xl font-semibold leading-7 text-[#142C54]"
            >
              {selectedResult.question}
            </h1>
            <div className="my-5 h-px bg-[#E8EDF5]" />
            {answerStatus === "loading" ? (
              <p className="text-sm text-[#64748B]" role="status">
                {t.loadingAnswer}
              </p>
            ) : answerStatus === "error" ? (
              <div role="alert" className="text-sm text-[#64748B]">
                <p>{t.answerError}</p>
                <button
                  type="button"
                  onClick={() =>
                    openResult(selectedResult, true, Boolean(linkedAnswer))
                  }
                  className="mt-2 font-semibold text-[#142C54] underline underline-offset-4"
                >
                  {t.retry}
                </button>
              </div>
            ) : (
              <p
                lang={selectedResult.language}
                className="whitespace-pre-line break-words text-[15px] leading-7 text-[#334155]"
              >
                {selectedResult.answer || t.unavailable}
              </p>
            )}
            {!selectedResult.sourcePending && (
              <div className="mt-6 border-l-4 border-green-300 pl-4 text-sm leading-relaxed text-gray-600">
                <p className="mb-2 font-semibold text-gray-800">
                  <span className="text-green-600">
                    {language === "en" ? "Answer Source" : "ಉತ್ತರದ ಮೂಲ"}
                  </span>
                </p>
                {hasSourceAttribution ? (
                  <>
                    {imamName && (
                      <p>
                        {language === "en" ? "Answered by: " : "ಉತ್ತರಿಸಿದವರು: "}
                        <strong>{imamName}</strong>
                      </p>
                    )}
                    {sourceTitle && (
                      <p>
                        {language === "en" ? "Source: " : "ಮೂಲ: "}
                        <strong>{sourceTitle}</strong>
                      </p>
                    )}
                    {(samputa !== null || sanchike !== null) && (
                      <p>
                        {samputa !== null && (
                          <span>
                            {language === "en" ? "Samputa " : "ಸಂಪುಟ "}
                            {samputa}
                          </span>
                        )}
                        {samputa !== null && sanchike !== null && " · "}
                        {sanchike !== null && (
                          <span>
                            {language === "en" ? "Sanchike " : "ಸಂಚಿಕೆ "}
                            {sanchike}
                          </span>
                        )}
                      </p>
                    )}
                  </>
                ) : language === "en" ? (
                  <>
                    <p>
                      The answers published on this platform are sourced from
                      the official archives of Al Ansar Weekly, an Islamic
                      weekly in continuous publication since 1991.
                    </p>
                    <p>
                      These responses were originally issued in print under the
                      editorial supervision of Tajul Fuqah Bekal Ibrahim
                      Musliyar and S.P. Hamza Saqafi, and are now being
                      presented in digital format to ensure wider accessibility
                      while preserving their scholarly authenticity.
                    </p>
                    <p>
                      Some English answers are translated from Keli Nodi section
                      of Alansar Weekly.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      ಈ ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿ ಪ್ರಕಟವಾಗುವ ಉತ್ತರಗಳು Al Ansar Weekly
                      ಪತ್ರಿಕೆಯ ಅಧಿಕೃತ ಆರ್ಕೈವ್‌ಗಳಿಂದ ಸಂಗ್ರಹಿಸಲ್ಪಟ್ಟಿವೆ.
                    </p>
                    <p>
                      ಮೂಲತಃ ಮುದ್ರಿತ ಆವೃತ್ತಿಯಲ್ಲಿ Tajul Fuqah Bekal Ibrahim
                      Musliyar ಹಾಗೂ S.P. Hamza Saqafi ಅವರ ಸಂಪಾದಕೀಯ
                      ಮೇಲ್ವಿಚಾರಣೆಯಡಿ ಪ್ರಕಟಗೊಂಡವು.
                    </p>
                  </>
                )}
              </div>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#E8EDF5] pt-4">
              <BookmarkButton
                type="qna"
                id={selectedResult.id}
                returnTo={`/app/qna?query=${encodeURIComponent(submittedQuery)}&answer=${encodeURIComponent(selectedResult.id)}`}
              />
              <QnaShareButton id={selectedResult.id} lang={language} />
            </div>
            <EditorialEngagement type="qna" id={selectedResult.id} />
          </article>
          {selectedResult.relatedQuestions?.length > 0 && (
            <section className="mt-6" aria-label={t.relatedQuestions}>
              <h2 className="mb-3 text-sm font-semibold text-[#142C54]">
                {t.relatedQuestions}
              </h2>
              <div className="space-y-2">
                {selectedResult.relatedQuestions.map((related, index) => (
                  <button
                    key={related.id || `${related.question}-${index}`}
                    type="button"
                    onClick={() => openAnswer(related)}
                    className="flex w-full items-start gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-[#E8EDF5] transition active:bg-[#E8EDF5]"
                  >
                    <span className="min-w-0 flex-1 text-sm font-semibold leading-5 text-[#142C54]">
                      {related.question}
                    </span>
                    <ChevronRight
                      size={18}
                      className="mt-0.5 shrink-0 text-[#94A3B8]"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </section>
          )}
          <section
            className="mt-6 rounded-2xl border border-[#DCE4ED] bg-[#EEF5FC] p-4 text-center"
            aria-label={t.askQuestionPrompt}
          >
            <p className="text-sm font-semibold text-[#142C54]">
              {t.didntFind}
            </p>
            <p className="mt-1 text-sm text-[#42566E]">{t.submitToScholars}</p>
            <Link
              href={`/app/qna/submit?question=${encodeURIComponent(submittedQuery || selectedResult.question || "")}`}
              className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#142C54] px-4 py-2 text-sm font-semibold text-white active:bg-[#203D6A]"
            >
              {t.askQuestion}
            </Link>
          </section>
        </section>
      ) : openingResult ? (
        <section className="pt-8" aria-label={t.answerAria}>
          <button
            type="button"
            onClick={closeAnswer}
            className="mb-6 inline-flex items-center gap-1 text-sm font-medium text-[#142C54]"
          >
            <ChevronLeft size={18} aria-hidden="true" /> {t.back}
          </button>
          <div
            className="rounded-2xl bg-white p-5 ring-1 ring-[#E8EDF5]"
            aria-live="polite"
          >
            {answerStatus === "loading" ? (
              <div
                className="flex items-center gap-2 text-sm text-[#64748B]"
                role="status"
              >
                <LoaderCircle
                  size={18}
                  className="animate-spin text-[#142C54]"
                />
                {t.loadingAnswer}
              </div>
            ) : (
              <div role="alert" className="text-sm text-[#64748B]">
                <p>{t.answerError}</p>
                <button
                  type="button"
                  onClick={() =>
                    openResult(openingResult, true, Boolean(linkedAnswer))
                  }
                  className="mt-2 font-semibold text-[#142C54] underline underline-offset-4"
                >
                  {t.retry}
                </button>
              </div>
            )}
          </div>
        </section>
      ) : (
        <>
          {!hasSearch && (
            <>
              <section className="pt-10">
                <p className="text-sm font-medium text-[#64748B]">
                  {t.greeting}
                </p>
                <h1 className="mt-2 max-w-sm text-[32px] font-semibold leading-tight tracking-[-0.03em] text-[#142C54]">
                  {t.heading}
                </h1>
                <p className="mt-3 max-w-sm text-sm leading-6 text-[#64748B]">
                  {t.intro}
                </p>
              </section>
              <section className="mt-7" aria-label={t.explore}>
                <div className="mb-3">
                  <h2 className="text-sm font-semibold text-[#142C54]">
                    {t.explore}
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">{t.exploreHint}</p>
                </div>
                <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-2">
                  {EXPLORE_TOPICS.map((topic) => {
                    const label = topic[language];
                    return (
                      <button
                        key={topic.en}
                        type="button"
                        disabled={status === "loading"}
                        onClick={() => submitExploreTopic(topic)}
                        className="shrink-0 snap-start rounded-full border border-[#DCE4F0] bg-white px-4 py-2 text-sm font-medium text-[#142C54] transition active:bg-[#E8EDF5] disabled:opacity-50"
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}
          <section
            aria-label={t.searchAria}
            className={hasSearch ? "mt-2" : "mt-8"}
          >
            <form
              onSubmit={submitSearch}
              className="rounded-2xl bg-[#142C54] p-5 text-white shadow-sm"
            >
              <p className="text-sm font-medium text-white/80">
                {t.searchLabel}
              </p>
              <h2 className="mt-1 text-xl font-semibold">{t.searchHeading}</h2>
              <div className="mt-5 flex min-h-12 items-center gap-2 rounded-xl bg-white px-3">
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t.placeholder}
                  aria-label={t.searchAria}
                  className="min-w-0 flex-1 bg-transparent py-3 text-sm text-[#334155] outline-none placeholder:text-[#64748B]"
                />
                <button
                  type="submit"
                  disabled={!query.trim() || status === "loading"}
                  aria-label={t.submit}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D6A84F] text-[#142C54] disabled:opacity-50"
                >
                  {status === "loading" ? (
                    <LoaderCircle size={18} className="animate-spin" />
                  ) : (
                    <Search size={18} />
                  )}
                </button>
              </div>
            </form>

            {hasSearch && (
              <div className="mt-4" aria-live="polite">
                {status === "loading" && (
                  <div className="flex items-center justify-center gap-2 rounded-2xl bg-white py-8 text-sm text-[#64748B] ring-1 ring-[#E8EDF5]">
                    <LoaderCircle
                      size={18}
                      className="animate-spin text-[#142C54]"
                    />{" "}
                    {t.loading}
                  </div>
                )}
                {status === "error" && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-white p-5 text-sm text-[#334155] ring-1 ring-[#E8EDF5]"
                  >
                    <p className="font-semibold text-[#142C54]">{t.error}</p>
                    <p className="mt-1 text-[#64748B]">{t.retryHint}</p>
                    <button
                      type="button"
                      onClick={retryRequest}
                      className="mt-3 font-semibold text-[#142C54] underline underline-offset-4"
                    >
                      {t.retry}
                    </button>
                  </div>
                )}
                {status === "done" &&
                  results.length === 0 &&
                  discoveryType === "topic" && (
                    <div className="rounded-2xl bg-white p-5 ring-1 ring-[#E8EDF5]">
                      <p className="text-sm text-[#334155]">
                        {t.noTopicResults(
                          activeTopic?.[language] || submittedQuery,
                        )}
                      </p>
                    </div>
                  )}
                {status === "done" &&
                  !bestResult &&
                  results.length === 0 &&
                  discoveryType === "search" && (
                    <>
                      <div className="rounded-2xl bg-white p-5 ring-1 ring-[#E8EDF5]">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                          {t.none}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[#334155]">
                          {t.noMatch} “{submittedQuery}”. {t.noMatchTail}
                        </p>
                      </div>
                      <Link
                        href={`/app/qna/submit?question=${encodeURIComponent(submittedQuery)}`}
                        className="mt-3 flex min-h-12 items-center justify-center rounded-xl bg-[#142C54] px-4 py-3 text-sm font-semibold text-white transition active:bg-[#203D6A]"
                      >
                        {t.askQuestion}
                      </Link>
                    </>
                  )}
                {status === "done" && bestResult && (
                  <article className="rounded-2xl bg-white p-5 ring-1 ring-[#E8EDF5]">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      {t.bestMatch}
                    </p>
                    <h2 className="mt-2 text-base font-semibold leading-6 text-[#142C54]">
                      {bestResult.question}
                    </h2>
                    <p
                      lang={bestResult.language || language}
                      className="mt-4 whitespace-pre-line break-words text-[15px] leading-7 text-[#334155]"
                    >
                      {bestResult.answer || t.unavailable}
                    </p>
                    <AnswerSource result={bestResult} language={language} />
                    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#E8EDF5] pt-4">
                      <BookmarkButton
                        type="qna"
                        id={bestResult.id}
                        returnTo={`/app/qna?query=${encodeURIComponent(submittedQuery)}`}
                      />
                      <QnaShareButton id={bestResult.id} lang={language} />
                    </div>
                    <EditorialEngagement type="qna" id={bestResult.id} />
                  </article>
                )}
                {status === "done" && results.length > 0 && (
                  <>
                    <div className="mt-6 space-y-4">
                      <p className="px-1 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                        {discoveryType === "topic"
                          ? t.topicMatches(activeTopic?.[language] || "")
                          : t.otherMatches}
                      </p>
                      {results.map((result, index) => (
                        <button
                          key={result.id || `${result.question}-${index}`}
                          type="button"
                          onClick={() => openAnswer(result)}
                          className="flex w-full items-start gap-3 rounded-2xl bg-white p-4 text-left ring-1 ring-[#E8EDF5] transition active:bg-[#E8EDF5]"
                        >
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E8EDF5] text-[#142C54]">
                            <BookOpen size={16} aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold leading-5 text-[#142C54]">
                              {result.question || t.answer}
                            </span>
                          </span>
                          <ChevronRight
                            size={18}
                            className="mt-1 shrink-0 text-[#94A3B8]"
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {status === "done" &&
                  discoveryType === "search" &&
                  (bestResult || results.length > 0) && (
                    <section className="mt-3 rounded-2xl border border-[#DCE4ED] bg-[#EEF5FC] p-4 text-center">
                      <p className="text-sm font-semibold text-[#142C54]">
                        {t.didntFind}
                      </p>
                      <p className="mt-1 text-sm text-[#42566E]">
                        {t.submitToScholars}
                      </p>
                      <Link
                        href={`/app/qna/submit?question=${encodeURIComponent(submittedQuery)}`}
                        className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#142C54] px-4 py-2 text-sm font-semibold text-white active:bg-[#203D6A]"
                      >
                        {t.askQuestion}
                      </Link>
                    </section>
                  )}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
