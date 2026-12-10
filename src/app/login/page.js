"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../../components/AuthProvider";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { accountSecurityCopy } from "@/lib/accountSecurityCopy";
import { isAdminRole, ROLE } from "@/lib/roles";

export default function LoginPage() {
    const router = useRouter();
    const { lang } = useLanguage();
    const { login, authError, role, user } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [signedInUid, setSignedInUid] = useState(null);

    useEffect(() => {
        if (signedInUid && user?.uid === signedInUid && role) {
            router.replace(isAdminRole(role) ? "/admin" : role === ROLE.USTAAD ? "/ustaad" : "/dashboard");
        }
    }, [signedInUid, user, role, router]);

    const handleLogin = async (e) => {
        e.preventDefault();
        setError("");
        setSignedInUid(null);
        setLoading(true);

        try {
            const { user: signedInUser } = await login(email, password);
            setSignedInUid(signedInUser.uid);
        } catch (err) {
            setError(err?.message || "Login failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-100 px-4">
            <div className="max-w-md w-full bg-white p-6 rounded-lg shadow-md">

                <h1 className="text-2xl font-bold text-center mb-6">Admin Login</h1>

                {(error || authError) && (
                    <p className="text-red-600 text-sm mb-4 text-center">{error || authError}</p>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium">Email</label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full mt-1 p-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium">Password</label>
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
                        value={loading ? "Logging in..." : "Login"}
                        className="w-full bg-blue-600 text-white rounded-md border border-blue-700 px-4 py-3 text-base font-semibold disabled:opacity-60 cursor-pointer"
                    />

                </form>
                <Link href={`/forgot-password?lang=${lang}`} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-blue-700 underline">
                    {accountSecurityCopy[lang].forgot}
                </Link>

            </div>
        </div>
    );
}
