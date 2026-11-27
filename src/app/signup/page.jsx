"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "@/lib/firebaseClient";

function passwordIsValid(password) {
  return password.length >= 8
    && password.length <= 128
    && /[A-Za-z]/.test(password)
    && /\d/.test(password);
}

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [registrationToken, setRegistrationToken] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (resendCountdown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setResendCountdown((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCountdown]);

  const requestCode = async (event) => {
    event?.preventDefault();
    setError("");
    setSuccess("");
    setBusy(true);

    try {
      const response = await fetch("/api/auth/registration/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();

      if (!response.ok) {
        if (data.retryAfterSeconds) setResendCountdown(data.retryAfterSeconds);
        throw new Error(data.error || "Unable to send the verification code.");
      }

      setChallengeId(data.challengeId);
      setVerificationCode("");
      setRegistrationToken("");
      setResendCountdown(data.resendAfterSeconds || 60);
      setStep("otp");
      setSuccess(`A verification code was sent to ${email.trim()}.`);
    } catch (requestError) {
      setError(requestError.message || "Unable to send the verification code.");
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setBusy(true);

    try {
      const response = await fetch("/api/auth/registration/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, code: verificationCode }),
      });
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 410) setResendCountdown(0);
        throw new Error(data.error || "Unable to verify the code.");
      }

      setRegistrationToken(data.registrationToken);
      setStep("credentials");
      setSuccess("Email verified. Choose your username and password.");
    } catch (verificationError) {
      setError(verificationError.message || "Unable to verify the code.");
    } finally {
      setBusy(false);
    }
  };

  const completeRegistration = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    const normalizedUsername = username.trim();
    if (!/^[A-Za-z0-9_]{3,24}$/.test(normalizedUsername)) {
      setError("Use 3–24 letters, numbers, or underscores for your username.");
      return;
    }
    if (!passwordIsValid(password)) {
      setError("Password must be at least 8 characters and include a letter and a number.");
      return;
    }
    if (password !== passwordConfirmation) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/auth/registration/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationToken,
          username: normalizedUsername,
          password,
          passwordConfirmation,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          setRegistrationToken("");
          setStep("otp");
        }
        throw new Error(data.error || "Unable to create your account.");
      }

      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } catch {
        setStep("complete");
        setError("Your account was created, but automatic sign-in failed. Please sign in with your email and password.");
        return;
      }

      setStep("complete");
      setSuccess("Your account is ready. Taking you to the homepage…");
      router.replace("/");
    } catch (registrationError) {
      setError(registrationError.message || "Unable to create your account.");
    } finally {
      setBusy(false);
    }
  };

  const changeEmail = () => {
    setChallengeId("");
    setVerificationCode("");
    setRegistrationToken("");
    setResendCountdown(0);
    setError("");
    setSuccess("");
    setStep("email");
  };

  return (
    <main className="min-h-[70vh] bg-gray-50 px-4 py-12">
      <section className="mx-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">
          Al Ansar Weekly
        </p>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">Create your account</h1>
        <p className="mt-2 text-sm leading-6 text-gray-600">
          {step === "email" && "Start by verifying your email address."}
          {step === "otp" && "Enter the six-digit code we emailed to you."}
          {step === "credentials" && "Choose a username and password."}
          {step === "complete" && "Your registration is complete."}
        </p>

        {step === "email" && (
          <form className="mt-6 space-y-5" onSubmit={requestCode}>
            <div>
              <label htmlFor="signup-email" className="mb-1 block text-sm font-medium text-gray-800">
                Email address
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-gray-300 px-3 py-3 text-gray-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "Sending code…" : "Send verification code"}
            </button>
          </form>
        )}

        {step === "otp" && (
          <form className="mt-6 space-y-5" onSubmit={verifyCode}>
            <p className="text-sm text-gray-700">
              Code sent to <strong>{email.trim()}</strong>
            </p>
            <div>
              <label htmlFor="signup-code" className="mb-1 block text-sm font-medium text-gray-800">
                Verification code
              </label>
              <input
                id="signup-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={verificationCode}
                onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="w-full rounded-lg border border-gray-300 px-3 py-3 text-center text-xl tracking-[0.4em] text-gray-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            {success && <p role="status" className="text-sm text-green-700">{success}</p>}
            <button
              type="submit"
              disabled={busy || verificationCode.length !== 6}
              className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "Verifying…" : "Verify email"}
            </button>
            <button
              type="button"
              disabled={busy || resendCountdown > 0}
              onClick={requestCode}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {resendCountdown > 0 ? `Resend code in ${resendCountdown}s` : "Resend verification code"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={changeEmail}
              className="w-full text-sm font-medium text-blue-700 hover:underline disabled:opacity-60"
            >
              Change email address
            </button>
          </form>
        )}

        {step === "credentials" && (
          <form className="mt-6 space-y-5" onSubmit={completeRegistration}>
            <p className="text-sm text-green-700" role="status">Email verified: {email.trim()}</p>
            <div>
              <label htmlFor="signup-username" className="mb-1 block text-sm font-medium text-gray-800">
                Username
              </label>
              <input
                id="signup-username"
                type="text"
                autoComplete="username"
                required
                minLength={3}
                maxLength={24}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Choose a username"
                className="w-full rounded-lg border border-gray-300 px-3 py-3 text-gray-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              <p className="mt-1 text-xs text-gray-500">3–24 letters, numbers, or underscores.</p>
            </div>

            <div>
              <label htmlFor="signup-password" className="mb-1 block text-sm font-medium text-gray-800">
                Password
              </label>
              <div className="flex">
                <input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="min-w-0 flex-1 rounded-l-lg border border-gray-300 px-3 py-3 text-gray-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="rounded-r-lg border border-l-0 border-gray-300 px-3 text-sm text-gray-700 hover:bg-gray-50"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-500">At least 8 characters, including a letter and a number.</p>
            </div>

            <div>
              <label htmlFor="signup-password-confirm" className="mb-1 block text-sm font-medium text-gray-800">
                Confirm password
              </label>
              <div className="flex">
                <input
                  id="signup-password-confirm"
                  type={showConfirmation ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  maxLength={128}
                  value={passwordConfirmation}
                  onChange={(event) => setPasswordConfirmation(event.target.value)}
                  className="min-w-0 flex-1 rounded-l-lg border border-gray-300 px-3 py-3 text-gray-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmation((visible) => !visible)}
                  className="rounded-r-lg border border-l-0 border-gray-300 px-3 text-sm text-gray-700 hover:bg-gray-50"
                  aria-label={showConfirmation ? "Hide password confirmation" : "Show password confirmation"}
                >
                  {showConfirmation ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={busy || !registrationToken}
              className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "Creating account…" : "Create account"}
            </button>
          </form>
        )}

        {step === "complete" && (
          <div className="mt-6 space-y-4" role="status">
            {error && <p role="alert" className="text-sm text-amber-800">{error}</p>}
            {success && <p className="text-sm text-green-700">{success}</p>}
            <Link href="/login" className="block text-center font-semibold text-blue-700 hover:underline">
              Go to sign in
            </Link>
          </div>
        )}

        <p className="mt-6 text-center text-sm text-gray-600">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-blue-700 hover:underline">
            Sign in
          </Link>
        </p>
      </section>
    </main>
  );
}
