"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";

import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";

import firebaseClientApp from "@/lib/firebaseClient";
import { isAdminRole } from "@/lib/roles";

const AuthContext = createContext();

function AuthProviderWrapper({ children }) {
  const auth = getAuth(firebaseClientApp);

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState(null);

  const isAdmin = isAdminRole(profile?.role);
  const role = profile?.role || null;

  const loadProfile = useCallback(async (currentUser) => {
    const idToken = await currentUser.getIdToken();

    const response = await fetch("/api/auth/profile", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    const responseText = await response.text();
    let data;

    try {
      data = JSON.parse(responseText);
    } catch {
      const contentType = response.headers.get("content-type") || "unknown content type";
      throw new Error(
        `Profile endpoint returned a non-JSON response (HTTP ${response.status}, ${contentType})`,
      );
    }

    if (!response.ok) {
      throw new Error(data.error || "Unable to load user profile");
    }

    if (!data.profile) {
      throw new Error("Profile data missing from server response");
    }

    return data.profile;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setLoading(true);
      setAuthReady(false);
      setAuthError(null);
      setUser(currentUser || null);
      setProfile(null);

      if (!currentUser) {
        setLoading(false);
        setAuthReady(true);
        return;
      }

      try {
        const userProfile = await loadProfile(currentUser);
        setProfile(userProfile);
      } catch (error) {
        console.error("[AuthProvider] Profile loading error:", error);
        setAuthError(error.message);
      } finally {
        setLoading(false);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [auth, loadProfile]);

  const login = useCallback(
    async (email, password) => {
      setLoading(true);

      try {
        const credential = await signInWithEmailAndPassword(
          auth,
          email,
          password,
        );

        return credential;
      } finally {
        setLoading(false);
      }
    },
    [auth],
  );

  const logout = useCallback(async () => {
    setLoading(true);

    try {
      await signOut(auth);
      setUser(null);
      setProfile(null);
      setAuthError(null);
      setAuthReady(true);
    } finally {
      setLoading(false);
    }
  }, [auth]);

  const value = {
    user,
    profile,
    role,
    loading,
    authReady,
    authError,
    isAdmin,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProviderWrapper;

export const useAuth = () => useContext(AuthContext);
