import { useState, useEffect, useRef } from "react";
import {
  getCountries,
  getCountryCallingCode,
  isValidPhoneNumber,
} from "libphonenumber-js";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/components/AuthProvider";

export default function AskQuestionBox({
  initialQuestion = "",
  forceOpen = false,
  onClose,
}) {
  const [mode, setMode] = useState("collapsed");
  const [question, setQuestion] = useState("");
  const [email, setEmail] = useState("");
  const [deliveryPreference, setDeliveryPreference] = useState("email");
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [country, setCountry] = useState("IN");
  const [phone, setPhone] = useState("");
  const qnaInputRef = useRef(null);
  const submissionRequestRef = useRef(null);

  const emailIsValid =
    email.trim() === "" || /^\S+@\S+\.\S+$/.test(email.trim());

  const phoneIsValid =
    phone.trim() === "" || isValidPhoneNumber(phone.trim(), country);

  const hasContact = email.trim() !== "" || phone.trim() !== "";
  const { lang } = useLanguage();
  const { user, profile } = useAuth();
  const isFormValid =
    question.trim().length >= 10 &&
    hasContact &&
    emailIsValid &&
    phoneIsValid &&
    (isAnonymous || name.trim().length >= 2);

  const reset = () => {
    setMode("collapsed");
    setQuestion("");
    setEmail("");
    setDeliveryPreference("email");
    setPhone("");
    setName("");
    setIsAnonymous(false);
  };

  const AnonMessage = {
    kn: {
      title: "ದಯವಿಟ್ಟು ಗಮನಿಸಿ:",
      text: "ನೀವು ಅನಾಮಧೇಯವಾಗಿ ಸಲ್ಲಿಸಿದರೆ, ಉತ್ತರವನ್ನು ಇಮೇಲ್ ಮೂಲಕ ಪಡೆಯಲು ಇಮೇಲ್ ವಿತರಣೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
    },
    en: {
      title: "Please note:",
      text: "If you submit anonymously, choose email delivery if you want the answer sent to your email address.",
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
      text: "Your question has been submitted. Signed-in users can track it in their account. We will email the answer only if email delivery was selected.",
    },
    kn: {
      title: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಸಲ್ಲಿಸಲಾಗಿದೆ",
      text: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಸಲ್ಲಿಸಲಾಗಿದೆ. ಖಾತೆಗೆ ಪ್ರವೇಶಿಸಿರುವವರು ಅದರ ಸ್ಥಿತಿಯನ್ನು ಖಾತೆಯಲ್ಲಿ ನೋಡಬಹುದು. ಇಮೇಲ್ ವಿತರಣೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿದ್ದರೆ ಮಾತ್ರ ಉತ್ತರವನ್ನು ಇಮೇಲ್ ಮಾಡಲಾಗುತ್ತದೆ.",
    },
  };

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
      setLoading(true);
      if (!submissionRequestRef.current) submissionRequestRef.current = crypto.randomUUID();

      const res = await fetch("/api/qna/user-submission", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(user
            ? { Authorization: `Bearer ${await user.getIdToken()}` }
            : {}),
        },
        body: JSON.stringify({
          question,
          requestId: submissionRequestRef.current,
          isAnonymous: isAnonymousChoice,
          email: email.trim(),
          deliveryPreference,
          countryCode: countryCallingCode,
          phone: phone.trim(),
          name: isAnonymousChoice ? null : name.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.error || "Submission failed");
        setLoading(false);
        return;
      }
      setMode("success");
      submissionRequestRef.current = null;
      setQuestion("");
      setEmail("");
      setDeliveryPreference("email");
      setPhone("");
      setName("");
      setIsAnonymous(false);
    } catch (err) {
      console.error(err);
      alert("Something went wrong");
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
    <div className="w-full flex justify-center my-12">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-md p-8">
        {mode === "collapsed" && (
          <div className="text-center space-y-6">
            <p className="text-lg font-medium text-gray-700">
              Have any questions you would like answered?
            </p>

            <button
              onClick={() => setMode("input")}
              className="px-6 py-3 rounded-full bg-blue-600 text-white font-medium hover:bg-blue-700 transition"
            >
              Submit your question
            </button>
          </div>
        )}

        {mode === "input" && (
          <div ref={qnaInputRef} className="space-y-4">
            <textarea
              placeholder="Type your question... to submit"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full border border-gray-300 rounded-xl p-4 text-gray-900 placeholder-gray-400 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={4}
            />

            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
              />
              Submit anonymously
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
              <input
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={`w-full border border-gray-300 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""
                }`}
              />

              <input
                type="email"
                placeholder="Your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`w-full border border-gray-300 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""
                }`}
              />
              {email.trim() && (
                <label className="block text-sm text-gray-700">
                  Answer delivery
                  <select
                    value={deliveryPreference}
                    onChange={(event) => setDeliveryPreference(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-gray-300 bg-white p-3"
                  >
                    <option value="email">Email me the answer</option>
                    <option value="none">Do not email the answer</option>
                  </select>
                </label>
              )}

              <div className="flex gap-2 w-full min-w-0">
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className={`w-[105px] min-w-0 max-w-[105px] shrink-0 border border-gray-300 rounded-lg px-3 py-3 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""
                  }`}
                >
                  {countryOptions.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name} {item.callingCode}
                    </option>
                  ))}
                </select>

                <input
                  type="tel"
                  inputMode="numeric"
                  placeholder="Your phone number"
                  value={phone}
                  onChange={(e) => {
                    const value = e.target.value
                      .replace(/\D/g, "")
                      .slice(0, 15);
                    setPhone(value);
                  }}
                  className={`flex-1 min-w-0 border border-gray-300 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    isAnonymous ? "bg-gray-100 cursor-not-allowed" : ""
                  }`}
                />
              </div>
              {!email.trim() && phone.trim() && (
                <p className="text-xs text-amber-700">
                  Online answer delivery currently supports email only. Add an email address to receive the answer electronically.
                </p>
              )}
            </div>
            {!hasContact && (
              <p className="text-sm text-blue-600">
                {ValidationMessage[lang].contact}
              </p>
            )}

            {email.trim() !== "" && !emailIsValid && (
              <p className="text-sm text-blue-600">
                {ValidationMessage[lang].email}
              </p>
            )}

            {phone.trim() !== "" && !phoneIsValid && (
              <p className="text-sm text-blue-600">
                {ValidationMessage[lang].phone}
              </p>
            )}

            <div className="flex gap-3 justify-end">
              <button
                onClick={reset}
                className="px-4 py-2 rounded-lg bg-red-400 text-white hover:bg-red-700 transition"
              >
                Cancel
              </button>

              <button
                disabled={loading || !isFormValid}
                onClick={() => submitQuestion(isAnonymous)}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Submit your question
              </button>
            </div>
          </div>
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
                {lang === "kn"
                  ? "ಮತ್ತೊಂದು ಪ್ರಶ್ನೆ ಕೇಳಿ"
                  : "Ask another question"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
