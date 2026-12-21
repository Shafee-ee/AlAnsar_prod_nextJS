import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  getCountries,
  getCountryCallingCode,
  isValidPhoneNumber,
} from "libphonenumber-js";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/components/AuthProvider";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { clientUuid } from "@/lib/clientUuid";
import { mobileAuthHref } from "@/app/app/features/auth/mobileAuthNavigation.js";

export default function AskQuestionBox({
  initialQuestion = "",
  forceOpen = false,
  language,
  onClose,
}) {
  const [mode, setMode] = useState("collapsed");
  const [question, setQuestion] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [country, setCountry] = useState("IN");
  const [phone, setPhone] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [similarQuestions, setSimilarQuestions] = useState([]);
  const [archiveSearchCompleted, setArchiveSearchCompleted] = useState(false);
  const [checkingSimilar, setCheckingSimilar] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const qnaInputRef = useRef(null);
  const submissionRequestRef = useRef(null);
  const searchReceiptRef = useRef(null);
  const draftKey = "alansar:qna-submission-draft:v1";
  const pathname = usePathname();
  const mobile = pathname?.startsWith("/app");
  const formTextClass = mobile ? "text-[var(--mobile-text)]" : "text-[#142C54]";
  const formMutedClass = mobile ? "text-[var(--mobile-text-muted)]" : "text-[#42566E]";
  const formBrandClass = mobile ? "text-[var(--mobile-brand)]" : "text-[#104B84]";
  const formOnBrandClass = mobile ? "text-[var(--mobile-on-brand)]" : "text-white";
  const formPrimaryClass = mobile ? "bg-[var(--mobile-interactive)] hover:bg-[var(--mobile-interactive-hover)]" : "bg-[#0C5598] hover:bg-[#104B84]";
  const formFocusClass = mobile ? "focus:ring-[var(--mobile-focus)]" : "focus:ring-[#0C5598]";
  const formFieldClass = mobile
    ? "border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] text-[var(--mobile-text)] placeholder:text-[var(--mobile-text-muted)]"
    : "border-[#B9C7D6] bg-white text-[#142C54] placeholder:text-[#64748B]";

  const emailIsValid =
    email.trim() === "" || /^\S+@\S+\.\S+$/.test(email.trim());

  const phoneIsValid =
    phone.trim() === "" || isValidPhoneNumber(phone.trim(), country);

  const hasContact = email.trim() !== "" || phone.trim() !== "";
  const { lang: contextLang } = useLanguage();
  const lang = language === "en" || language === "kn" ? language : contextLang;
  const { user, profile } = useAuth();
  const isFormValid =
    question.trim().length >= 10 &&
    question.trim().length <= 5000 &&
    (user ? hasContact : email.trim() !== "") &&
    emailIsValid &&
    phoneIsValid &&
    (isAnonymous || name.trim().length >= 2);

  const reset = () => {
    setMode("collapsed");
    setQuestion("");
    setEmail("");
    setPhone("");
    setName("");
    setIsAnonymous(false);
    setSubmitError("");
    setArchiveSearchCompleted(false);
    searchReceiptRef.current = null;
    onClose?.();
  };

  const persistDraft = () => {
    try {
      window.sessionStorage.setItem(draftKey, JSON.stringify({ question, email, name, phone, country, isAnonymous }));
    } catch { /* Session storage is optional. */ }
  };

  const AnonMessage = {
    kn: {
      title: "ದಯವಿಟ್ಟು ಗಮನಿಸಿ:",
      text: "ಇದು ನಿಮ್ಮ ಹೆಸರನ್ನು ಮಾತ್ರ ಮರೆಮಾಡುತ್ತದೆ; ನಿಮ್ಮ ಖಾತೆಯೊಂದಿಗೆ ಸಲ್ಲಿಕೆ ಸಂಪರ್ಕಿತವಾಗಿರುತ್ತದೆ. ಉತ್ತರಕ್ಕಾಗಿ ಮಾನ್ಯ ಇಮೇಲ್ ವಿಳಾಸವನ್ನು ಒದಗಿಸಿ.",
    },
    en: {
      title: "Please note:",
      text: "This hides your name only; the submission remains linked to your account. Provide a valid email address if you want the answer emailed.",
    },
  };

  const ValidationMessage = {
    kn: {
      contact: "ದಯವಿಟ್ಟು ಇಮೇಲ್ ವಿಳಾಸ ಅಥವಾ ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ಒದಗಿಸಿ.",
      email: "ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ ಇಮೇಲ್ ವಿಳಾಸವನ್ನು ನಮೂದಿಸಿ.",
      phone: "ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ.",
    },
    en: {
      contact: "Please provide either an email address or phone number.",
      email: "Please enter a valid email address.",
      phone: "Please enter a valid phone number.",
    },
  };

  const SuccessMessage = {
    en: {
      title: "Question submitted",
      text: "Your question has been submitted. Signed-in users can track it in their account. We will email the answer when a valid email address is provided.",
    },
    kn: {
      title: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಸಲ್ಲಿಸಲಾಗಿದೆ",
      text: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸಲಾಗಿದೆ. ಖಾತೆಗೆ ಪ್ರವೇಶಿಸಿರುವವರು ಅದರ ಸ್ಥಿತಿಯನ್ನು ಖಾತೆಯಲ್ಲಿ ನೋಡಬಹುದು. ಮಾನ್ಯ ಇಮೇಲ್ ವಿಳಾಸ ನೀಡಿದರೆ ಉತ್ತರವನ್ನು ಇಮೇಲ್ ಮಾಡಲಾಗುತ್ತದೆ.",
    },
  };

  const formCopy = {
    en: {
      prompt: "Have any questions you would like answered?",
      submit: "Submit your question",
      question: "Type your question…",
      anonymous: "Submit anonymously",
      name: "Your name",
      email: "Your email",
      phone: "Your phone number",
      cancel: "Back to results",
      submitting: "Submitting…",
      another: "Ask another question",
      submissionError: "We could not submit your question. Please try again.",
      guestEmail: "A valid email address is required for guest submissions.",
      answerDelivery: "We will deliver the answer to you by email.",
      country: "Country",
      searchFailed: "We couldn’t complete a verified Q&A archive search. Please retry before submitting.",
      signInToSubmit: "Sign in to submit your question",
      signInRequired: "Sign in before submitting. Your draft will be kept while you sign in.",
      noArchiveMatches: "No relevant published answers were found. Review your question, then submit if you still need help.",
    },
    kn: {
      prompt: "ನಿಮಗೆ ಉತ್ತರ ಬೇಕಾದ ಯಾವುದೇ ಪ್ರಶ್ನೆಗಳಿವೆಯೇ?",
      submit: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸಿ",
      question: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಬರೆಯಿರಿ…",
      anonymous: "ಅನಾಮಧೇಯವಾಗಿ ಸಲ್ಲಿಸಿ",
      name: "ನಿಮ್ಮ ಹೆಸರು",
      email: "ನಿಮ್ಮ ಇಮೇಲ್",
      phone: "ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆ",
      cancel: "ಫಲಿತಾಂಶಗಳಿಗೆ ಹಿಂತಿರುಗಿ",
      submitting: "ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ…",
      another: "ಮತ್ತೊಂದು ಪ್ರಶ್ನೆ ಕೇಳಿ",
      submissionError:
        "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      guestEmail: "ಅತಿಥಿ ಸಲ್ಲಿಕೆಗಳಿಗೆ ಮಾನ್ಯ ಇಮೇಲ್ ವಿಳಾಸ ಅಗತ್ಯವಿದೆ.",
      answerDelivery: "ನಾವು ಉತ್ತರವನ್ನು ಇಮೇಲ್ ಮೂಲಕ ನಿಮಗೆ ಕಳುಹಿಸುತ್ತೇವೆ.",
      country: "ದೇಶ",
      searchFailed: "ಪ್ರಕಟಿತ ಪ್ರಶ್ನೋತ್ತರ ಸಂಗ್ರಹದ ಪರಿಶೀಲನೆಯನ್ನು ಪೂರ್ಣಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಸಲ್ಲಿಸುವ ಮೊದಲು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      signInToSubmit: "ಪ್ರಶ್ನೆ ಸಲ್ಲಿಸಲು ಸೈನ್ ಇನ್ ಮಾಡಿ",
      signInRequired: "ಪ್ರಶ್ನೆ ಸಲ್ಲಿಸುವ ಮೊದಲು ಸೈನ್ ಇನ್ ಮಾಡಿ. ಸೈನ್ ಇನ್ ಮಾಡುವಾಗ ನಿಮ್ಮ ಕರಡು ಉಳಿಸಲಾಗುತ್ತದೆ.",
      noArchiveMatches: "ಸಂಬಂಧಿತ ಪ್ರಕಟಿತ ಉತ್ತರಗಳು ಕಂಡುಬಂದಿಲ್ಲ. ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಪರಿಶೀಲಿಸಿ, ಇನ್ನೂ ಸಹಾಯ ಬೇಕಿದ್ದರೆ ಸಲ್ಲಿಸಿ.",
    },
  }[lang];

  useEffect(() => {
    try {
      const draft = JSON.parse(window.sessionStorage.getItem(draftKey) || "null");
      if (draft && typeof draft === "object") {
        if (typeof draft.question === "string") setQuestion(draft.question);
        if (typeof draft.email === "string") setEmail(draft.email);
        if (typeof draft.name === "string") setName(draft.name);
        if (typeof draft.phone === "string") setPhone(draft.phone);
        if (typeof draft.country === "string") setCountry(draft.country);
        if (typeof draft.isAnonymous === "boolean") setIsAnonymous(draft.isAnonymous);
      }
    } catch { /* Session storage is optional. */ }
    setDraftReady(true);
  }, []);

  useEffect(() => {
    if (!draftReady) return;
    try {
      if (question.trim() || email.trim() || name.trim() || phone.trim()) window.sessionStorage.setItem(draftKey, JSON.stringify({ question, email, name, phone, country, isAnonymous }));
      else window.sessionStorage.removeItem(draftKey);
    } catch { /* Session storage is optional. */ }
  }, [country, draftReady, email, isAnonymous, name, phone, question]);

  useEffect(() => {
    if (forceOpen) {
      setMode("input");
      if (initialQuestion) {
        setQuestion(initialQuestion);
      }
    }
  }, [forceOpen, initialQuestion]);

  useEffect(() => {
    if (!profile) return;
    setName((current) => current || profile.displayName || "");
    setEmail((current) => current || profile.email || "");
  }, [profile]);

  const submitQuestion = async (isAnonymousChoice, suggestedQnaIds = []) => {
    try {
      if (!user || !searchReceiptRef.current) return;
      setSubmitError("");
      setLoading(true);
      if (!submissionRequestRef.current)
        submissionRequestRef.current = clientUuid();

      const options = {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question,
          lang,
          searchReceipt: searchReceiptRef.current,
          requestId: submissionRequestRef.current,
          isAnonymous: isAnonymousChoice,
          email: email.trim(),
          deliveryPreference: email.trim() ? "email" : "none",
          countryCode: countryCallingCode,
          phone: phone.trim(),
          name: isAnonymousChoice ? null : name.trim(),
            suggestedQnaIds,
        }),
      };
      const endpoint = "/api/qna/user-submission";
      const res = await (user
        ? authenticatedFetch(endpoint, options, user)
        : fetch(endpoint, options));

      const data = await res.json();

      if (!res.ok) {
        setSubmitError(data?.error || formCopy.submissionError);
        searchReceiptRef.current = null;
        setArchiveSearchCompleted(false);
        setLoading(false);
        return;
      }
      setMode("success");
      submissionRequestRef.current = null;
      searchReceiptRef.current = null;
      setArchiveSearchCompleted(false);
      setQuestion("");
      setEmail("");
      setPhone("");
      setName("");
      setIsAnonymous(false);
      setSimilarQuestions([]);
      try { window.sessionStorage.removeItem(draftKey); } catch { /* Session storage is optional. */ }
    } catch (err) {
      console.error(err);
      setSubmitError(formCopy.submissionError);
    } finally {
      setLoading(false);
    }
  };

  const prepareSubmission = async (isAnonymousChoice) => {
    if (!user || loading || checkingSimilar) return;
    if (archiveSearchCompleted && searchReceiptRef.current) {
      void submitQuestion(isAnonymousChoice, []);
      return;
    }
    setSubmitError("");
    setArchiveSearchCompleted(false);
    searchReceiptRef.current = null;
    setCheckingSimilar(true);
    try {
      const response = await fetch("/api/qa-search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: question.trim(), lang }) });
      const data = await response.json();
      if (!response.ok || data?.success === false || typeof data?.searchReceipt !== "string") {
        setSubmitError(formCopy.searchFailed);
        return;
      }
      searchReceiptRef.current = data.searchReceipt;
      const suggestions = Array.isArray(data?.suggestions) ? data.suggestions.slice(0, 3) : [];
      if (response.ok && suggestions.length) {
        setSimilarQuestions(suggestions);
        return;
      }
      setArchiveSearchCompleted(true);
    } catch {
      setSubmitError(formCopy.searchFailed);
    }
    finally { setCheckingSimilar(false); }
    if (searchReceiptRef.current) void submitQuestion(isAnonymousChoice, []);
  };

  const submitAnyway = () => {
    const ids = similarQuestions.map((item) => item.id).filter(Boolean);
    setSimilarQuestions([]);
    void submitQuestion(isAnonymous, ids);
  };

  const countryOptions = getCountries()
    .map((code) => ({
      code,
      name: new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code,
      callingCode: `+${getCountryCallingCode(code)}`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const selectedCountry = countryOptions.find((item) => item.code === country);

  const countryCallingCode = selectedCountry?.callingCode || "+91";

  return (
    <div className="w-full flex justify-center px-4 py-5 sm:px-0">
      <div className={`w-full max-w-2xl rounded-2xl p-4 shadow-sm ring-1 sm:p-6 ${mobile ? "bg-[var(--mobile-surface)] ring-[var(--mobile-border)]" : "bg-white ring-[#DCE4ED]"}`}>
        {mode === "collapsed" && (
          <div className="space-y-5 text-center">
            <p className={`text-lg font-medium ${formTextClass}`}>
              {formCopy.prompt}
            </p>

            <button
              type="button"
              onClick={() => setMode("input")}
              className={`min-h-11 rounded-xl px-5 py-3 font-semibold ${formOnBrandClass} transition ${formPrimaryClass}`}
            >
              {formCopy.submit}
            </button>
          </div>
        )}

        {mode === "input" && (
          <form
            ref={qnaInputRef}
            onSubmit={(event) => {
              event.preventDefault();
              if (isFormValid && !loading && !checkingSimilar) void prepareSubmission(isAnonymous);
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="qna-question"
                className={`block text-sm font-semibold ${formTextClass}`}
              >
                {formCopy.question}
              </label>
              <textarea
                id="qna-question"
                placeholder={formCopy.question}
                enterKeyHint="next"
                maxLength={5000}
                value={question}
                onChange={(e) => {
                  setQuestion(e.target.value);
                  setArchiveSearchCompleted(false);
                  setSimilarQuestions([]);
                  searchReceiptRef.current = null;
                }}
                className={`min-h-32 w-full resize-y rounded-xl border p-4 text-base leading-6 focus:outline-none focus:ring-2 ${formFocusClass} ${formFieldClass}`}
                rows={4}
              />
            </div>

            <label className={`flex min-h-11 items-center gap-2 text-sm ${formMutedClass}`}>
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
              />
              {formCopy.anonymous}
            </label>
            {isAnonymous && (
              <div className="py-2 px-4 text-center">
                <p className="font-medium text-gray-700 ">
                  <span className="font-medium text-gray-600">
                    {AnonMessage[lang].title}
                  </span>
                  {AnonMessage[lang].text}
                </p>
              </div>
            )}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="qna-name"
                  className={`block text-sm font-semibold ${formTextClass}`}
                >
                  {formCopy.name}
                </label>
                <input
                  id="qna-name"
                  type="text"
                  placeholder={formCopy.name}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`min-h-11 w-full rounded-xl border p-3 text-base focus:outline-none focus:ring-2 ${formFocusClass} ${formFieldClass} ${isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""}`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="qna-email"
                  className={`block text-sm font-semibold ${formTextClass}`}
                >
                  {formCopy.email}
                </label>
                <input
                  id="qna-email"
                  type="email"
                  placeholder={formCopy.email}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`min-h-11 w-full rounded-xl border p-3 text-base focus:outline-none focus:ring-2 ${formFocusClass} ${formFieldClass} ${isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""}`}
                />
              </div>
              {email.trim() && (
                <p className={`text-xs ${formMutedClass}`}>
                  {formCopy.answerDelivery}
                </p>
              )}

              <div className="flex w-full min-w-0 gap-2">
                <label htmlFor="qna-country" className="sr-only">
                  {formCopy.country}
                </label>
                <select
                  id="qna-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  aria-label={formCopy.country}
                  className={`w-[105px] min-w-0 max-w-[105px] shrink-0 rounded-xl border px-3 py-3 text-sm focus:outline-none focus:ring-2 ${formFocusClass} ${formFieldClass} ${
                    isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""
                  }`}
                >
                  {countryOptions.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name} {item.callingCode}
                    </option>
                  ))}
                </select>

                <label htmlFor="qna-phone" className="sr-only">
                  {formCopy.phone}
                </label>
                <input
                  id="qna-phone"
                  type="tel"
                  inputMode="numeric"
                  placeholder={formCopy.phone}
                  value={phone}
                  onChange={(e) => {
                    const value = e.target.value
                      .replace(/\D/g, "")
                      .slice(0, 15);
                    setPhone(value);
                  }}
                  className={`min-h-11 min-w-0 flex-1 rounded-xl border p-3 text-base focus:outline-none focus:ring-2 ${formFocusClass} ${formFieldClass} ${
                    isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""
                  }`}
                />
              </div>
              {!user && !email.trim() && phone.trim() && (
                <p className="text-xs text-amber-700">{formCopy.guestEmail}</p>
              )}
            </div>
            {!hasContact && user && (
              <p className="text-sm text-[#9B5A00]" role="alert">
                {ValidationMessage[lang].contact}
              </p>
            )}

            {email.trim() !== "" && !emailIsValid && (
              <p className="text-sm text-[#9B2525]" role="alert">
                {ValidationMessage[lang].email}
              </p>
            )}

            {phone.trim() !== "" && !phoneIsValid && (
              <p className="text-sm text-[#9B2525]" role="alert">
                {ValidationMessage[lang].phone}
              </p>
            )}

            {submitError && (
              <p
                role="alert"
                className="rounded-xl bg-[#FFF1F1] px-3 py-2 text-sm text-[#9B2525]"
              >
                {submitError}
              </p>
            )}
            {similarQuestions.length > 0 && (
              <section aria-labelledby="similar-questions-heading" className={`rounded-xl border p-4 ${mobile ? "border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)]" : "border-[#B9CADD] bg-[#F5F9FD]"}`}>
                <h3 id="similar-questions-heading" className={`font-semibold ${formTextClass}`}>{lang === "kn" ? "ಇದೇ ರೀತಿಯ ಪ್ರಕಟಿತ ಉತ್ತರಗಳು" : "Similar published answers"}</h3>
                <p className={`mt-1 text-sm ${formMutedClass}`}>{lang === "kn" ? "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸುವ ಮೊದಲು ಇವುಗಳನ್ನು ಪರಿಶೀಲಿಸಿ." : "Review these before submitting your question."}</p>
                <div className="mt-3 space-y-2">{similarQuestions.map((item) => <a key={item.id} href={mobile ? `/app/qna?answer=${encodeURIComponent(item.id)}` : `/qna/${encodeURIComponent(item.id)}?lang=${lang}`} target="_blank" rel="noreferrer" className={`block rounded-lg p-3 text-sm font-semibold underline ${mobile ? "bg-[var(--mobile-surface)] text-[var(--mobile-interactive)]" : "bg-white text-[#104B84]"}`}>{item.question}</a>)}</div>
                <div className="mt-3 flex flex-wrap items-center gap-3"><button type="button" onClick={submitAnyway} className={`inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold underline underline-offset-2 ${formBrandClass}`}>{lang === "kn" ? "ಉತ್ತರ ಸಿಗಲಿಲ್ಲವೇ? ಆದರೂ ಸಲ್ಲಿಸಿ" : "Didn’t find your answer? Submit anyway"}</button><a href={mobile ? "/app/submitted" : "/dashboard"} className={`text-sm font-semibold underline ${formBrandClass}`}>{lang === "kn" ? "ನಿಮ್ಮ ಪ್ರಶ್ನೆಗಳನ್ನು ವೀಕ್ಷಿಸಿ" : "Track your questions"}</a></div>
              </section>
            )}
            {archiveSearchCompleted && similarQuestions.length === 0 && <p role="status" className={`rounded-xl border px-3 py-2.5 text-sm leading-5 ${mobile ? "border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] text-[var(--mobile-text-muted)]" : "border-[#C8D9E8] bg-[#F5F9FD] text-[#42566E]"}`}>{formCopy.noArchiveMatches}</p>}
            <p className={`text-right text-xs ${formMutedClass}`}>{user ? <a href={mobile ? "/app/submitted" : "/dashboard"} className={`font-semibold underline ${formBrandClass}`}>{lang === "kn" ? "ನಿಮ್ಮ ಸಲ್ಲಿಸಿದ ಪ್ರಶ್ನೆಗಳನ್ನು ವೀಕ್ಷಿಸಿ" : "Track submitted questions"}</a> : <a onClick={persistDraft} href={mobile ? mobileAuthHref("login", "/app/qna/submit") : `/login?returnTo=${encodeURIComponent("/qna/submit")}`} className={`font-semibold underline ${formBrandClass}`}>{lang === "kn" ? "ಸೈನ್ ಇನ್ ಮಾಡಿ ಮತ್ತು ಪ್ರಶ್ನೆಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ" : "Sign in to track your questions"}</a>}</p>
            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={reset}
                className={`min-h-11 rounded-xl border border-[#B9C7D6] px-4 py-2 font-semibold transition ${mobile ? "text-[var(--mobile-interactive)] hover:bg-[var(--mobile-brand-tint)]" : "text-[#0C5598] hover:bg-[#EEF5FC]"}`}
              >
                {formCopy.cancel}
              </button>

              {user ? <button
                type="submit"
                disabled={loading || checkingSimilar || !isFormValid}
                className={`min-h-11 rounded-xl px-4 py-2 font-semibold ${formOnBrandClass} disabled:cursor-not-allowed disabled:opacity-50 ${formPrimaryClass}`}
              >
                {checkingSimilar ? (lang === "kn" ? "ಹೋಲಿಕೆಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…" : "Checking similar answers…") : loading ? formCopy.submitting : formCopy.submit}
              </button> : <a
                href={mobile
                  ? mobileAuthHref("login", "/app/qna/submit")
                  : `/login?returnTo=${encodeURIComponent("/qna/submit")}`}
                onClick={persistDraft}
                className={`inline-flex min-h-11 items-center rounded-xl px-4 py-2 font-semibold ${formOnBrandClass} ${formPrimaryClass}`}
              >{formCopy.signInToSubmit}</a>}
            </div>
            {!user && <p className={`text-sm ${formMutedClass}`} role="status">{formCopy.signInRequired}</p>}
          </form>
        )}

        {mode === "success" && (
          <div className="text-center space-y-6">
            <div className="space-y-4">
              <h3 className={`text-xl font-semibold ${formTextClass}`}>
                {SuccessMessage[lang].title}
              </h3>

              <p className={`text-sm ${formMutedClass}`}>
                {SuccessMessage[lang].text}
              </p>

              <button
                onClick={() => {
                  setQuestion("");
                  setEmail("");
                  setPhone("");
                  setName("");
                  setIsAnonymous(false);
                  onClose?.();
                }}
                className="mt-4 px-5 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                {formCopy.another}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
