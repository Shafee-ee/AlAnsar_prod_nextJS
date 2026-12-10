import { useState, useEffect, useRef } from "react";
import {
  getCountries,
  getCountryCallingCode,
  isValidPhoneNumber,
} from "libphonenumber-js";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/components/AuthProvider";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { clientUuid } from "@/lib/clientUuid";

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
  const qnaInputRef = useRef(null);
  const submissionRequestRef = useRef(null);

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
    onClose?.();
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
    },
  }[lang];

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

  const submitQuestion = async (isAnonymousChoice) => {
    try {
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
          requestId: submissionRequestRef.current,
          isAnonymous: isAnonymousChoice,
          email: email.trim(),
          deliveryPreference: email.trim() ? "email" : "none",
          countryCode: countryCallingCode,
          phone: phone.trim(),
          name: isAnonymousChoice ? null : name.trim(),
        }),
      };
      const endpoint = "/api/qna/user-submission";
      const res = await (user
        ? authenticatedFetch(endpoint, options, user)
        : fetch(endpoint, options));

      const data = await res.json();

      if (!res.ok) {
        setSubmitError(formCopy.submissionError);
        setLoading(false);
        return;
      }
      setMode("success");
      submissionRequestRef.current = null;
      setQuestion("");
      setEmail("");
      setPhone("");
      setName("");
      setIsAnonymous(false);
    } catch (err) {
      console.error(err);
      setSubmitError(formCopy.submissionError);
    } finally {
      setLoading(false);
    }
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
      <div className="w-full max-w-2xl rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#DCE4ED] sm:p-6">
        {mode === "collapsed" && (
          <div className="space-y-5 text-center">
            <p className="text-lg font-medium text-[#142C54]">
              {formCopy.prompt}
            </p>

            <button
              type="button"
              onClick={() => setMode("input")}
              className="min-h-11 rounded-xl bg-[#0C5598] px-5 py-3 font-semibold text-white transition hover:bg-[#104B84]"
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
              if (isFormValid && !loading) void submitQuestion(isAnonymous);
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="qna-question"
                className="block text-sm font-semibold text-[#142C54]"
              >
                {formCopy.question}
              </label>
              <textarea
                id="qna-question"
                placeholder={formCopy.question}
                enterKeyHint="next"
                maxLength={5000}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                className="min-h-32 w-full resize-y rounded-xl border border-[#B9C7D6] bg-white p-4 text-base leading-6 text-[#142C54] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#0C5598]"
                rows={4}
              />
            </div>

            <label className="flex min-h-11 items-center gap-2 text-sm text-[#42566E]">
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
                  className="block text-sm font-semibold text-[#142C54]"
                >
                  {formCopy.name}
                </label>
                <input
                  id="qna-name"
                  type="text"
                  placeholder={formCopy.name}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`min-h-11 w-full rounded-xl border border-[#B9C7D6] p-3 text-base text-[#142C54] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#0C5598] ${isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""}`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="qna-email"
                  className="block text-sm font-semibold text-[#142C54]"
                >
                  {formCopy.email}
                </label>
                <input
                  id="qna-email"
                  type="email"
                  placeholder={formCopy.email}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`min-h-11 w-full rounded-xl border border-[#B9C7D6] p-3 text-base text-[#142C54] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#0C5598] ${isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""}`}
                />
              </div>
              {email.trim() && (
                <p className="text-xs text-[#42566E]">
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
                  className={`w-[105px] min-w-0 max-w-[105px] shrink-0 rounded-xl border border-[#B9C7D6] bg-white px-3 py-3 text-sm text-[#142C54] focus:outline-none focus:ring-2 focus:ring-[#0C5598] ${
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
                  className={`min-h-11 min-w-0 flex-1 rounded-xl border border-[#B9C7D6] p-3 text-base text-[#142C54] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#0C5598] ${
                    isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""
                  }`}
                />
              </div>
              {!user && !email.trim() && phone.trim() && (
                <p className="text-xs text-amber-700">{formCopy.guestEmail}</p>
              )}
            </div>
            {!hasContact && (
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
            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={reset}
                className="min-h-11 rounded-xl border border-[#B9C7D6] px-4 py-2 font-semibold text-[#0C5598] transition hover:bg-[#EEF5FC]"
              >
                {formCopy.cancel}
              </button>

              <button
                type="submit"
                disabled={loading || !isFormValid}
                className="min-h-11 rounded-xl bg-[#0C5598] px-4 py-2 font-semibold text-white hover:bg-[#104B84] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? formCopy.submitting : formCopy.submit}
              </button>
            </div>
          </form>
        )}

        {mode === "success" && (
          <div className="text-center space-y-6">
            <div className="space-y-4">
              <h3 className="text-xl font-semibold text-gray-900">
                {SuccessMessage[lang].title}
              </h3>

              <p className="text-sm text-gray-600">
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
