"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/components/AuthProvider";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { clientUuid } from "@/lib/clientUuid";
import { mobileAuthHref } from "@/app/app/features/auth/mobileAuthNavigation.js";
import { qnaSubmissionMatches } from "@/lib/qnaSubmissionSearch";

const copy = {
  en: {
    title: "How can we help you?",
    description: "Ask us a question about Islam. We'll also check whether our scholars have answered it before.",
    question: "Your question",
    placeholder: "Type your question…",
    continue: "Continue",
    supporting: "Your question will be checked against our published answers.",
    searching: "Checking published answers…",
    retry: "Retry search",
    searchFailed: "We couldn’t check the published answers. Please try again.",
    previous: "Previously asked questions.",
    noMatches: "We couldn’t find a similar published answer. You can send your question to our scholars.",
    still: "Still haven't found your answer?",
    send: "Send your question to our scholars.",
    anonymous: "Submit anonymously",
    submit: "Submit my question",
    submitting: "Submitting…",
    back: "Edit my question",
    readAnswer: "Read published answer",
    answerUnavailable: "Open the published answer",
    submittingError: "We couldn’t submit your question. Please try again.",
    signIn: "Sign in to continue",
    authLoading: "Checking your sign-in…",
    successTitle: "Your question has been submitted",
    successBody: "Our scholars will review your question. You can track its progress from your account.",
    track: "Track my question",
    length: "Enter a question between 10 and 5,000 characters.",
  },
  kn: {
    title: "ನಾವು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?",
    description: "ಇಸ್ಲಾಂ ಕುರಿತು ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಕೇಳಿ. ನಮ್ಮ ವಿದ್ವಾಂಸರು ಇದಕ್ಕೆ ಈಗಾಗಲೇ ಉತ್ತರಿಸಿದ್ದಾರೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸುತ್ತೇವೆ.",
    question: "ನಿಮ್ಮ ಪ್ರಶ್ನೆ",
    placeholder: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಬರೆಯಿರಿ…",
    continue: "ಮುಂದುವರಿಸಿ",
    supporting: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ನಮ್ಮ ಪ್ರಕಟಿತ ಉತ್ತರಗಳೊಂದಿಗೆ ಪರಿಶೀಲಿಸಲಾಗುತ್ತದೆ.",
    searching: "ಪ್ರಕಟಿತ ಉತ್ತರಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…",
    retry: "ಮತ್ತೆ ಹುಡುಕಿ",
    searchFailed: "ಪ್ರಕಟಿತ ಉತ್ತರಗಳನ್ನು ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    previous: "ಈ ಹಿಂದೆ ಕೇಳಲಾದ ಪ್ರಶ್ನೆಗಳು.",
    noMatches: "ಇದಕ್ಕೆ ಹೋಲುವ ಪ್ರಕಟಿತ ಉತ್ತರ ಕಂಡುಬಂದಿಲ್ಲ. ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ವಿದ್ವಾಂಸರಿಗೆ ಕಳುಹಿಸಬಹುದು.",
    still: "ಇನ್ನೂ ನಿಮ್ಮ ಉತ್ತರ ಸಿಗಲಿಲ್ಲವೇ?",
    send: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ನಮ್ಮ ವಿದ್ವಾಂಸರಿಗೆ ಕಳುಹಿಸಿ.",
    anonymous: "ಅನಾಮಧೇಯವಾಗಿ ಸಲ್ಲಿಸಿ",
    submit: "ನನ್ನ ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸಿ",
    submitting: "ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ…",
    back: "ನನ್ನ ಪ್ರಶ್ನೆಯನ್ನು ತಿದ್ದಿ",
    readAnswer: "ಪ್ರಕಟಿತ ಉತ್ತರ ಓದಿ",
    answerUnavailable: "ಪ್ರಕಟಿತ ಉತ್ತರ ತೆರೆಯಿರಿ",
    submittingError: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    signIn: "ಮುಂದುವರಿಸಲು ಸೈನ್ ಇನ್ ಮಾಡಿ",
    authLoading: "ನಿಮ್ಮ ಸೈನ್-ಇನ್ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…",
    successTitle: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸಲಾಗಿದೆ",
    successBody: "ನಮ್ಮ ವಿದ್ವಾಂಸರು ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ. ನಿಮ್ಮ ಖಾತೆಯಿಂದ ಅದರ ಸ್ಥಿತಿಯನ್ನು ನೋಡಬಹುದು.",
    track: "ನನ್ನ ಪ್ರಶ್ನೆಯನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ",
    length: "10 ರಿಂದ 5,000 ಅಕ್ಷರಗಳ ನಡುವಿನ ಪ್ರಶ್ನೆಯನ್ನು ನಮೂದಿಸಿ.",
  },
};

function answerText(item) {
  const answer = item?.answer;
  if (typeof answer === "string") return answer.trim();
  if (answer && typeof answer === "object") return String(answer.text || answer.content || answer.answer || "").trim();
  return "";
}

function QuestionCard({ item, lang, mobile, palette, text }) {
  const [answer, setAnswer] = useState(answerText(item));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const answerPath = mobile
    ? `/app/qna?answer=${encodeURIComponent(item.id)}`
    : `/qna/${encodeURIComponent(item.id)}?lang=${lang}`;
  const onToggle = async (event) => {
    if (!event.currentTarget.open || answer || loading || error) return;
    setLoading(true);
    try {
      const response = await fetch("/api/qa-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: item.question, selectedId: item.id, lang }),
      });
      const data = await response.json();
      const found = [data?.bestMatch, ...(Array.isArray(data?.suggestions) ? data.suggestions : [])]
        .find((candidate) => candidate?.id === item.id);
      if (response.ok && found) setAnswer(answerText(found));
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  return <details onToggle={onToggle} className={`group rounded-xl border ${palette.border} ${palette.card}`}>
    <summary className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold ${palette.text} [&::-webkit-details-marker]:hidden`}>
      <span>{item.question}</span><span aria-hidden="true" className={`shrink-0 text-lg ${palette.brand}`}>＋</span>
    </summary>
    <div className={`border-t ${palette.border} px-4 py-3 text-sm leading-6 ${palette.muted}`}>
      {loading ? <p role="status">{lang === "kn" ? "ಉತ್ತರವನ್ನು ತೆರೆಯಲಾಗುತ್ತಿದೆ…" : "Loading answer…"}</p> : answer ? <p className="whitespace-pre-line">{answer}</p> : <p>{error ? (lang === "kn" ? "ಉತ್ತರವನ್ನು ಇಲ್ಲಿ ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ." : "The answer could not be loaded here.") : text.answerUnavailable}</p>}
      <Link href={answerPath} className={`mt-2 inline-flex min-h-10 items-center font-semibold underline underline-offset-2 ${palette.brand}`}>{text.readAnswer}</Link>
    </div>
  </details>;
}

export default function AskQuestionBox({ initialQuestion = "", language }) {
  const pathname = usePathname();
  const mobile = pathname?.startsWith("/app");
  const { lang: contextLang } = useLanguage();
  const lang = language === "en" || language === "kn" ? language : contextLang;
  const t = copy[lang === "kn" ? "kn" : "en"];
  const { user, profile, loading: authLoading } = useAuth();
  const [page, setPage] = useState("question");
  const [question, setQuestion] = useState(initialQuestion);
  const [matches, setMatches] = useState([]);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [draftReady, setDraftReady] = useState(false);
  const searchReceipt = useRef(null);
  const searchSequence = useRef(0);
  const submissionRequest = useRef(null);
  const draftKey = "alansar:qna-submission-draft:v2";
  const returnTo = `/qna/submit${initialQuestion ? `?question=${encodeURIComponent(initialQuestion)}` : ""}`;
  const mobileReturnTo = `/app/qna/submit${initialQuestion ? `?question=${encodeURIComponent(initialQuestion)}` : ""}`;
  const palette = mobile ? {
    surface: "bg-[var(--mobile-surface)]", card: "bg-[var(--mobile-surface-secondary)]",
    border: "border-[var(--mobile-border)]", text: "text-[var(--mobile-text)]",
    muted: "text-[var(--mobile-text-muted)]", brand: "text-[var(--mobile-brand)]",
    primary: "bg-[var(--mobile-interactive)] hover:bg-[var(--mobile-interactive-hover)] text-[var(--mobile-on-brand)]",
    field: "border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] text-[var(--mobile-text)] placeholder:text-[var(--mobile-text-muted)]",
  } : {
    surface: "bg-white", card: "bg-[#F7FAFD]", border: "border-[#DCE4ED]",
    text: "text-[#142C54]", muted: "text-[#42566E]", brand: "text-[#104B84]",
    primary: "bg-[#0C5598] hover:bg-[#104B84] text-white",
    field: "border-[#B9C7D6] bg-white text-[#142C54] placeholder:text-[#64748B]",
  };

  useEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(draftKey) || "null");
      if (saved && typeof saved.question === "string" && (!initialQuestion || saved.sourceQuestion === initialQuestion)) setQuestion(saved.question);
      if (saved && typeof saved.isAnonymous === "boolean") setIsAnonymous(saved.isAnonymous);
    } catch { /* Session storage can be unavailable in a WebView. */ }
    setDraftReady(true);
  }, [initialQuestion]);

  useEffect(() => {
    if (!draftReady) return;
    try {
      if (question.trim() || isAnonymous) window.sessionStorage.setItem(draftKey, JSON.stringify({ question, isAnonymous, sourceQuestion: initialQuestion }));
      else window.sessionStorage.removeItem(draftKey);
    } catch { /* Session storage can be unavailable in a WebView. */ }
  }, [draftReady, initialQuestion, isAnonymous, question]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      try { window.sessionStorage.setItem(draftKey, JSON.stringify({ question, isAnonymous, sourceQuestion: initialQuestion })); } catch { /* optional */ }
      window.location.replace(mobile ? mobileAuthHref("login", mobileReturnTo) : `/login?returnTo=${encodeURIComponent(returnTo)}`);
    }
  }, [authLoading, draftKey, isAnonymous, mobile, mobileReturnTo, question, returnTo, user]);

  const runSearch = async () => {
    if (searching || submitting || question.trim().length < 10 || question.trim().length > 5000) return;
    const sequence = ++searchSequence.current;
    setSearching(true);
    setSearchFailed(false);
    setSubmitError("");
    setPage("results");
    searchReceipt.current = null;
    setMatches([]);
    try {
      const response = await fetch("/api/qa-search", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: question.trim(), lang }),
      });
      const data = await response.json();
      if (!response.ok || data?.success === false || typeof data?.searchReceipt !== "string") throw new Error("search-failed");
      if (sequence !== searchSequence.current) return;
      searchReceipt.current = data.searchReceipt;
      setMatches(qnaSubmissionMatches(data));
    } catch {
      if (sequence === searchSequence.current) setSearchFailed(true);
    } finally {
      if (sequence === searchSequence.current) setSearching(false);
    }
  };

  const editQuestion = () => {
    searchSequence.current++;
    searchReceipt.current = null;
    setMatches([]);
    setSearchFailed(false);
    setSubmitError("");
    setPage("question");
  };

  const submitQuestion = async () => {
    if (submitting || !searchReceipt.current || !user) return;
    setSubmitting(true);
    setSubmitError("");
    submissionRequest.current ||= clientUuid();
    try {
      const response = await authenticatedFetch("/api/qna/user-submission", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question.trim(), lang, searchReceipt: searchReceipt.current,
          answersInsufficient: true, requestId: submissionRequest.current,
          isAnonymous, suggestedQnaIds: matches.map((item) => item.id).filter(Boolean),
        }),
      }, user);
      const data = await response.json();
      if (!response.ok) {
        if (data?.code === "search-required") {
          searchReceipt.current = null;
          setSearchFailed(true);
        }
        setSubmitError(data?.error || t.submittingError);
        return;
      }
      submissionRequest.current = null;
      searchReceipt.current = null;
      try { window.sessionStorage.removeItem(draftKey); } catch { /* optional */ }
      setPage("success");
    } catch {
      setSubmitError(t.submittingError);
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || !user || (profile && profile.uid !== user.uid)) {
    return <div className={`mx-auto mt-5 max-w-2xl rounded-2xl border p-6 text-center text-sm ${palette.surface} ${palette.border} ${palette.muted}`} role="status">{t.authLoading}</div>;
  }

  return <section className={`mx-auto mt-4 w-full max-w-2xl rounded-2xl border p-5 shadow-sm sm:p-7 ${palette.surface} ${palette.border}`} aria-live="polite">
    {page === "question" && <div className="space-y-5">
      <div><h1 className={`text-2xl font-semibold tracking-tight ${palette.text}`}>{t.title}</h1><p className={`mt-2 text-sm leading-6 ${palette.muted}`}>{t.description}</p></div>
      <form onSubmit={(event) => { event.preventDefault(); void runSearch(); }} className="space-y-4">
        <label htmlFor="qna-question" className={`block text-sm font-semibold ${palette.text}`}>{t.question}</label>
        <textarea id="qna-question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={t.placeholder} maxLength={5000} rows={6} className={`min-h-40 w-full resize-y rounded-xl border p-4 text-base leading-6 focus:outline-none focus:ring-2 focus:ring-blue-500 ${palette.field}`} />
        {question.trim().length > 0 && question.trim().length < 10 && <p className="text-sm text-red-700" role="alert">{t.length}</p>}
        <button type="submit" disabled={question.trim().length < 10 || question.trim().length > 5000} className={`min-h-12 w-full rounded-xl px-5 font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 ${palette.primary}`}>{t.continue}</button>
        <p className={`text-center text-xs leading-5 ${palette.muted}`}>{t.supporting}</p>
      </form>
    </div>}

    {page === "results" && <div className="space-y-5">
      <div className={`rounded-xl border px-4 py-3 ${palette.border} ${palette.card}`}><p className={`text-xs font-semibold uppercase tracking-wide ${palette.muted}`}>{t.question}</p><p className={`mt-1 whitespace-pre-line text-sm leading-6 ${palette.text}`}>{question}</p></div>
      {searching ? <div className="space-y-4" aria-busy="true" role="status"><div className="flex items-center gap-3"><span className="size-5 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin motion-reduce:animate-none" aria-hidden="true" /><h2 className={`text-lg font-semibold ${palette.text}`}>{t.searching}</h2></div>{[0, 1, 2].map((item) => <div key={item} className={`space-y-2 rounded-xl border p-4 ${palette.border} ${palette.card}`}><div className="h-4 w-4/5 rounded bg-slate-300/70 motion-safe:animate-pulse motion-reduce:animate-none" /><div className="h-3 w-2/3 rounded bg-slate-300/50 motion-safe:animate-pulse motion-reduce:animate-none" /></div>)}</div> : searchFailed ? <div className="space-y-3"><p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{submitError || t.searchFailed}</p><button type="button" onClick={() => void runSearch()} className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${palette.primary}`}>{t.retry}</button></div> : <>
        <h2 className={`text-xl font-semibold ${palette.text}`}>{t.previous}</h2>
        {matches.length ? <div className="space-y-3">{matches.map((item) => <QuestionCard key={item.id} item={item} lang={lang} mobile={mobile} palette={palette} text={t} />)}</div> : <p className={`rounded-xl border p-4 text-sm leading-6 ${palette.border} ${palette.card} ${palette.muted}`}>{t.noMatches}</p>}
        <div className={`space-y-3 rounded-xl border p-4 sm:p-5 ${palette.border} ${palette.card}`}>
          <div><h3 className={`font-semibold ${palette.text}`}>{t.still}</h3><p className={`mt-1 text-sm ${palette.muted}`}>{t.send}</p></div>
          <label className={`flex min-h-11 items-center gap-2 text-sm ${palette.text}`}><input type="checkbox" checked={isAnonymous} onChange={(event) => setIsAnonymous(event.target.checked)} className="size-4 accent-blue-700" />{t.anonymous}</label>
          {submitError && <p role="alert" className="text-sm text-red-700">{submitError}</p>}
          <button type="button" onClick={() => void submitQuestion()} disabled={submitting || !searchReceipt.current} className={`min-h-12 w-full rounded-xl px-5 font-semibold transition-colors motion-reduce:transition-none disabled:cursor-wait disabled:opacity-60 ${palette.primary}`}>{submitting ? t.submitting : t.submit}</button>
          <button type="button" onClick={editQuestion} disabled={submitting} className={`min-h-10 w-full text-sm font-semibold underline underline-offset-2 ${palette.brand}`}>{t.back}</button>
        </div>
      </>}
    </div>}

    {page === "success" && <div className="space-y-4 py-3 text-center"><div className={`mx-auto grid size-12 place-items-center rounded-full ${palette.card} ${palette.brand}`} aria-hidden="true">✓</div><h1 className={`text-2xl font-semibold ${palette.text}`}>{t.successTitle}</h1><p className={`text-sm leading-6 ${palette.muted}`}>{t.successBody}</p><Link href={mobile ? "/app/submitted" : "/dashboard"} className={`inline-flex min-h-12 w-full items-center justify-center rounded-xl px-5 font-semibold ${palette.primary}`}>{t.track}</Link></div>}
  </section>;
}
