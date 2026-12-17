"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { useLanguage } from "@/context/LanguageContext";
import { isValidEmail, normalizeEmail, validPassword } from "@/lib/registrationFields";
import { EmailAuthDivider, GoogleAuthButton } from "@/components/GoogleAuthControls";

const copy = {
  en: {
    eyebrow: "Al Ansar Weekly", title: "Create your account", intro: "Use your email and password. We’ll send a verification email afterward.",
    email: "Email address", password: "Password", show: "Show", hide: "Hide", google: "Continue with Google", emailContinue: "or continue with email", create: "Create account", creating: "Creating account…",
    hint: "At least 8 characters, including a letter and a number.", optional: "Email verification is optional for ordinary access and can be completed later.",
    signIn: "Already registered? Sign in", invalidEmail: "Enter a valid email address.", invalidPassword: "Password must be at least 8 characters and include a letter and a number.", mismatch: "The passwords do not match.", verificationFailed: "Your account was created, but we could not send the verification email. Open Account & security to try again.",
    exists: "An account with this email already exists. Sign in instead.", failed: "Unable to create your account. Try again.", network: "Check your internet connection and try again.",
  },
  kn: {
    eyebrow: "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆ", title: "ಖಾತೆ ತೆರೆಯಿರಿ", intro: "ನಿಮ್ಮ ಇಮೇಲ್ ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ಬಳಸಿ. ನಂತರ ಪರಿಶೀಲನಾ ಇಮೇಲ್ ಕಳುಹಿಸಲಾಗುತ್ತದೆ.",
    email: "ಇಮೇಲ್ ವಿಳಾಸ", password: "ಪಾಸ್‌ವರ್ಡ್", show: "ತೋರಿಸಿ", hide: "ಮರೆಮಾಡಿ", google: "Google ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ", emailContinue: "ಅಥವಾ ಇಮೇಲ್ ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ", create: "ಖಾತೆ ತೆರೆಯಿರಿ", creating: "ಖಾತೆ ತೆರೆಯಲಾಗುತ್ತಿದೆ…",
    hint: "ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳು, ಒಂದು ಅಕ್ಷರ ಮತ್ತು ಒಂದು ಅಂಕಿ ಇರಲಿ.", optional: "ಸಾಮಾನ್ಯ ಬಳಕೆಗೆ ಇಮೇಲ್ ಪರಿಶೀಲನೆ ಕಡ್ಡಾಯವಲ್ಲ; ನಂತರ ಪೂರ್ಣಗೊಳಿಸಬಹುದು.",
    signIn: "ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ? ಸೈನ್ ಇನ್ ಮಾಡಿ", invalidEmail: "ಸರಿಯಾದ ಇಮೇಲ್ ವಿಳಾಸ ನಮೂದಿಸಿ.", invalidPassword: "ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳು, ಒಂದು ಅಕ್ಷರ ಮತ್ತು ಒಂದು ಅಂಕಿ ಇರುವ ಪಾಸ್‌ವರ್ಡ್ ಬಳಸಿ.", mismatch: "ಪಾಸ್‌ವರ್ಡ್‌ಗಳು ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ.", verificationFailed: "ನಿಮ್ಮ ಖಾತೆ ತೆರೆಯಲಾಗಿದೆ, ಆದರೆ ಪರಿಶೀಲನಾ ಇಮೇಲ್ ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲು ಖಾತೆ ಮತ್ತು ಭದ್ರತೆ ತೆರೆಯಿರಿ.",
    exists: "ಈ ಇಮೇಲ್‌ಗೆ ಈಗಾಗಲೇ ಖಾತೆ ಇದೆ. ಸೈನ್ ಇನ್ ಮಾಡಿ.", failed: "ಖಾತೆ ತೆರೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", network: "ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
  },
};

function safeReturnTo(value) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !/[\\\s\u0000-\u001f\u007f]/.test(value)
    ? value : "/";
}

const errorKey = { "auth/email-already-in-use": "exists", "auth/invalid-email": "invalidEmail", "auth/weak-password": "invalidPassword", "auth/network-request-failed": "network" };

export default function SignupPage() {
  const router = useRouter();
  const { register, googleSignIn, verificationNotice } = useAuth();
  const { lang } = useLanguage();
  const t = copy[lang] || copy.en;
  const [destination, setDestination] = useState("/");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setDestination(safeReturnTo(new URLSearchParams(window.location.search).get("returnTo")));
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError("");
    const address = normalizeEmail(email);
    if (!isValidEmail(address)) return setError("invalidEmail");
    if (!validPassword(password)) return setError("invalidPassword");
    setBusy(true);
    try {
      await register(address, password);
      router.replace(destination);
    } catch (failure) {
      setError(errorKey[failure?.code] || "failed");
    } finally {
      setBusy(false);
    }
  }

  async function continueWithGoogle() {
    setError("");
    setBusy(true);
    try {
      await googleSignIn();
      router.replace(destination);
    } catch (failure) {
      if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'SIGN_IN_CANCELED'].includes(failure?.code)) setError(failure?.code === "auth/network-request-failed" ? "network" : "failed");
    } finally {
      setBusy(false);
    }
  }

  return <main className="min-h-[70vh] bg-gray-50 px-4 py-12">
    <section className="mx-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-sm sm:p-8">
      <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">{t.eyebrow}</p>
      <h1 className="mt-2 text-2xl font-bold text-gray-900">{t.title}</h1>
      <p className="mt-2 text-sm leading-6 text-gray-600">{t.intro}</p>
      <GoogleAuthButton label={t.google} disabled={busy} onClick={continueWithGoogle} />
      <EmailAuthDivider label={t.emailContinue} />
      <form className="mt-6 space-y-5" onSubmit={submit}>
        <label className="block text-sm font-medium text-gray-800">{t.email}
          <input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-3 text-gray-900" />
        </label>
        <label className="block text-sm font-medium text-gray-800">{t.password}
          <div className="mt-1 flex">
            <input type={visible ? "text" : "password"} autoComplete="new-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} className="min-w-0 flex-1 rounded-l-lg border border-gray-300 px-3 py-3 text-gray-900" />
            <button type="button" onClick={() => setVisible((value) => !value)} className="rounded-r-lg border border-l-0 border-gray-300 px-3 text-sm text-gray-700">{visible ? t.hide : t.show}</button>
          </div>
          <span className="mt-1 block text-xs text-gray-500">{t.hint}</span>
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{t[error] || t.failed}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white disabled:opacity-60">{busy ? t.creating : t.create}</button>
      </form>
      <p className="mt-4 text-xs text-gray-500">{t.optional}</p>
      {verificationNotice?.sent === false && <p role="status" className="mt-3 text-sm text-amber-800">{t.verificationFailed}</p>}
      <Link href={`/login?returnTo=${encodeURIComponent(destination)}`} className="mt-5 block text-center font-semibold text-blue-700 hover:underline">{t.signIn}</Link>
    </section>
  </main>;
}
