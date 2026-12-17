"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../../components/AuthProvider";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { accountSecurityCopy } from "@/lib/accountSecurityCopy";
import { isAdminRole, ROLE } from "@/lib/roles";
import { EmailAuthDivider, GoogleAuthButton } from "@/components/GoogleAuthControls";

const loginCopy = {
    en: { title: "Sign in", email: "Email", password: "Password", submit: "Sign in", busy: "Signing in…", google: "Continue with Google", failed: "Unable to sign in. Try again.", invalid: "Email or password is incorrect.", network: "Check your internet connection and try again.", canceled: "Google Sign-In was cancelled." },
    kn: { title: "ಸೈನ್ ಇನ್", email: "ಇಮೇಲ್", password: "ಪಾಸ್‌ವರ್ಡ್", submit: "ಸೈನ್ ಇನ್ ಮಾಡಿ", busy: "ಸೈನ್ ಇನ್ ಆಗುತ್ತಿದೆ…", google: "Google ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ", failed: "ಸೈನ್ ಇನ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", invalid: "ಇಮೇಲ್ ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್ ತಪ್ಪಾಗಿದೆ.", network: "ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", canceled: "Google ಸೈನ್ ಇನ್ ರದ್ದುಪಡಿಸಲಾಗಿದೆ." },
};

function safeReturnTo(value) {
    return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !/[\\\s\u0000-\u001f\u007f]/.test(value)
        ? value : "";
}

export default function LoginPage() {
    const router = useRouter();
    const { lang } = useLanguage();
    const t = loginCopy[lang] || loginCopy.en;
    const { login, googleSignIn, authError, role, user } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [signedInUid, setSignedInUid] = useState(null);
    const [returnTo, setReturnTo] = useState("");

    useEffect(() => {
        setReturnTo(safeReturnTo(new URLSearchParams(window.location.search).get("returnTo")));
    }, []);

    useEffect(() => {
        if (signedInUid && user?.uid === signedInUid && role) {
            router.replace(returnTo || (isAdminRole(role) ? "/admin" : role === ROLE.USTAAD ? "/ustaad" : "/dashboard"));
        }
    }, [returnTo, signedInUid, user, role, router]);

    const handleLogin = async (e) => {
        e.preventDefault();
        setError("");
        setSignedInUid(null);
        setLoading(true);

        try {
            const { user: signedInUser } = await login(email, password);
            setSignedInUid(signedInUser.uid);
        } catch (err) {
            setError(["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found"].includes(err?.code) ? t.invalid : err?.code === "auth/network-request-failed" ? t.network : t.failed);
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleLogin = async () => {
        setError("");
        setLoading(true);
        try {
            const { user: signedInUser } = await googleSignIn();
            setSignedInUid(signedInUser.uid);
        } catch (err) {
            if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'SIGN_IN_CANCELED'].includes(err?.code)) setError(err?.code === "auth/network-request-failed" ? t.network : t.failed);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4">
            <div className="max-w-md w-full bg-white p-6 rounded-lg shadow-md">

                <h1 className="text-2xl font-bold text-center mb-6">{t.title}</h1>

                {(error || authError) && (
                    <p className="text-red-600 text-sm mb-4 text-center">{error || authError}</p>
                )}

                <GoogleAuthButton label={t.google} disabled={loading} onClick={handleGoogleLogin} />
                <EmailAuthDivider label={lang === "kn" ? "ಇಮೇಲ್ ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ" : "or continue with email"} />
                <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium">{t.email}</label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full mt-1 p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium">{t.password}</label>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full mt-1 p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>

                    <input
                        type="submit"
                        disabled={loading}
                        value={loading ? t.busy : t.submit}
                        className="w-full bg-blue-600 text-white rounded-md border border-blue-700 px-4 py-3 text-base font-semibold disabled:opacity-60 cursor-pointer"
                    />

                </form>
                <Link href={`/forgot-password?lang=${lang}&returnTo=${encodeURIComponent(returnTo)}`} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-blue-700 underline">
                    {accountSecurityCopy[lang].forgot}
                </Link>

            </div>
        </div>
    );
}
