"use client";

import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { EmailAuthProvider, GoogleAuthProvider, createUserWithEmailAndPassword, linkWithCredential, onIdTokenChanged, sendEmailVerification, signInWithCredential, signInWithEmailAndPassword, signInWithPopup, signOut } from "firebase/auth";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { Capacitor } from "@capacitor/core";
import { auth } from "@/lib/firebaseClient";
import { authenticatedFetch, SESSION_CHECK_EVENT, SESSION_ERROR_CODES } from "@/lib/authenticatedFetch";
import { isAdminRole } from "@/lib/roles";
import { clearNativePushTray, detachNativePush } from "@/app/app/features/notifications/nativePushClient";

const AuthContext = createContext();
const REVALIDATE_INTERVAL = 60_000;

async function persistFreshToken(result) {
  if (result?.user) await result.user.getIdToken(true);
  return result;
}

async function loadProfile(user, signal, forceRefresh = false) {
  const token = await user.getIdToken(forceRefresh);
  const response = await fetch("/api/auth/profile", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error || "Unable to load account");
    error.terminal = response.status === 401 || response.status === 403;
    if (error.terminal) {
      error.code = response.status === 403 ? "account-inactive"
        : data?.code === "account-unavailable" ? "account-disabled" : "session-ended";
    }
    throw error;
  }
  if (data?.profile?.uid !== user.uid) throw new Error("Unable to verify account");
  return data.profile;
}

export default function AuthProviderWrapper({ children }) {
  const [session, setSession] = useState({ user: null, profile: null, loading: true });
  const [failure, setFailure] = useState(null);
  const profileRevision = useRef(0);

  useEffect(() => {
    let currentUser;
    let validation;
    let revalidateAfter = false;
    let revalidateAfterForce = false;

    function revalidate(user, force = false) {
      if (!user || auth.currentUser !== user || currentUser !== user) return;
      if (validation) {
        revalidateAfter ||= force;
        revalidateAfterForce ||= force;
        return;
      }

      const controller = new AbortController();
      validation = controller;
      const revision = profileRevision.current;
      const isCurrent = () => !controller.signal.aborted && auth.currentUser === user
        && currentUser === user && profileRevision.current === revision;

      void loadProfile(user, controller.signal, force).then((profile) => {
        if (!isCurrent()) return;
        setSession({ user, profile, loading: false });
        setFailure(null);
      }).catch(async (error) => {
        if (!isCurrent()) return;
        const terminal = error.terminal || SESSION_ERROR_CODES.has(error.code);
        setSession({ user: terminal ? null : user, profile: null, loading: false });
        const disabled = error.code === "auth/user-disabled";
        const firebaseSessionError = SESSION_ERROR_CODES.has(error.code);
        setFailure({
          message: disabled ? "Account is disabled" : firebaseSessionError ? "Sign in again to continue" : error.message,
          code: disabled ? "account-disabled" : firebaseSessionError ? "session-ended" : error.code ?? "profile-unavailable",
        });
        if (terminal) await signOut(auth).catch(console.error);
      }).finally(() => {
        if (validation !== controller) return;
        validation = null;
        if (revalidateAfter) {
          revalidateAfter = false;
          const refreshToken = revalidateAfterForce;
          revalidateAfterForce = false;
          revalidate(user, refreshToken);
        }
      });
    }

    const unsubscribe = onIdTokenChanged(auth, (user) => {
      let userChanged = false;
      if (currentUser !== user) {
        userChanged = true;
        validation?.abort();
        validation = null;
        revalidateAfter = false;
        revalidateAfterForce = false;
        currentUser = user;
        setSession({ user, profile: null, loading: Boolean(user) });
        if (user) setFailure(null);
      }
      revalidate(user, userChanged);
    });
    const onFocus = () => revalidate(auth.currentUser);
    const onVisibility = () => {
      if (document.visibilityState === "visible") onFocus();
    };
    const onDenied = (event) => revalidate(event.detail, true);
    const interval = window.setInterval(onVisibility, REVALIDATE_INTERVAL);
    window.addEventListener("focus", onFocus);
    window.addEventListener(SESSION_CHECK_EVENT, onDenied);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      unsubscribe();
      validation?.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(SESSION_CHECK_EVENT, onDenied);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const login = useCallback(async (email, password) => {
    setFailure(null);
    return persistFreshToken(await signInWithEmailAndPassword(auth, email, password));
  }, []);

  const register = useCallback(async (email, password) => {
    setFailure(null);
    const result = await createUserWithEmailAndPassword(auth, email, password);
    // Verification is deliberately non-blocking. The account is authenticated
    // immediately; privileged APIs continue to enforce their own requirements.
    await sendEmailVerification(result.user).catch(() => {});
    return persistFreshToken(result);
  }, []);

  const googleSignIn = useCallback(async () => {
    setFailure(null);
    const provider = new GoogleAuthProvider();
    if (!Capacitor.isNativePlatform()) return signInWithPopup(auth, provider);
    const result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
    const idToken = result?.credential?.idToken;
    if (!idToken) {
      const error = new Error("Google Sign-In did not return an identity token.");
      error.code = "auth/invalid-credential";
      throw error;
    }
    return persistFreshToken(await signInWithCredential(auth, GoogleAuthProvider.credential(idToken)));
  }, []);

  const logout = useCallback(async () => {
    await Promise.allSettled([detachNativePush(), clearNativePushTray()]);
    await signOut(auth);
    setFailure(null);
  }, []);

  const retryProfile = useCallback(() => {
    const user = auth.currentUser;
    if (!user) return;
    setFailure(null);
    setSession((previous) => previous.user === user && !previous.profile
      ? { ...previous, loading: true } : previous);
    window.dispatchEvent(new CustomEvent(SESSION_CHECK_EVENT, { detail: user }));
  }, []);

  const saveDisplayName = useCallback(async (user, displayName) => {
    const response = await authenticatedFetch("/api/auth/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName }),
    }, user);
    const data = await response.json().catch(() => null);
    if (!response.ok || typeof data?.displayName !== "string") {
      const error = new Error(data?.error || "Unable to update profile");
      error.code = data?.code;
      throw error;
    }
    if (auth.currentUser !== user) return;
    // Keep a profile read started before this write from restoring an old name.
    profileRevision.current++;
    setSession((previous) => previous.user === user && previous.profile
      ? { ...previous, profile: { ...previous.profile, displayName: data.displayName } }
      : previous);
    window.dispatchEvent(new CustomEvent(SESSION_CHECK_EVENT, { detail: user }));
  }, []);

  const saveProfileSetup = useCallback(async (user, fields) => {
    const response = await authenticatedFetch("/api/auth/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    }, user);
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(data?.error || "Unable to save profile setup");
      error.code = data?.code;
      throw error;
    }
    if (auth.currentUser === user) {
      profileRevision.current++;
      setSession((previous) => previous.user === user && previous.profile
        ? { ...previous, profile: { ...previous.profile, ...data } }
        : previous);
    }
    return data;
  }, []);

  const setPassword = useCallback(async (user, password) => {
    try {
      await linkWithCredential(user, EmailAuthProvider.credential(user.email, password));
    } catch (error) {
      if (error?.code !== "auth/provider-already-linked") throw error;
    }
  }, []);

  const { user, profile, loading } = session;
  const role = profile?.role ?? null;
  return <AuthContext.Provider value={{
    user, profile, role, loading, authReady: !loading, isAdmin: isAdminRole(role), needsProfileSetup: Boolean(profile?.profileSetupComplete === false && user?.providerData?.some((provider) => provider.providerId === "google.com")), login, register, googleSignIn, logout, retryProfile, saveDisplayName, saveProfileSetup, setPassword,
    authError: failure?.message ?? null, authErrorCode: failure?.code ?? null,
  }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
