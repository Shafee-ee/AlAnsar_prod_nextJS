"use client";

import { createContext, useContext, useState, useEffect } from "react";

// Firebase client SDK imports
import {
    getAuth,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "firebase/auth";
import { isAdminRole } from "@/lib/roles";

// Firebase app (client)
import { app } from "@/lib/firebaseClient";

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

const auth = getAuth(app);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [role, setRole] = useState(null);
    const isAdmin = isAdminRole(role);
    const [loading, setLoading] = useState(true);

    const loadRole = async (currentUser) => {
        try {
            const idToken = await currentUser.getIdToken();
            const response = await fetch("/api/auth/profile", {
                method: "POST",
                headers: { Authorization: `Bearer ${idToken}` },
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Unable to load profile");
            return data.profile?.role || null;
        } catch (err) {
            console.error("Profile load error:", err);
            return null;
        }
    };

    // -----------------------
    //  Login Function
    // -----------------------
    const signIn = async (email, password) => {
        const result = await signInWithEmailAndPassword(auth, email, password);
        return result.user;
    };

    // -----------------------
    //  Logout
    // -----------------------
    const logout = () => {
        return signOut(auth);
    };

    // -----------------------
    //  Auth Listener
    // -----------------------
    useEffect(() => {
        const unsub = onAuthStateChanged(auth, async (currentUser) => {
            if (currentUser) {
                setUser(currentUser);
                setRole(await loadRole(currentUser));
            } else {
                setUser(null);
                setRole(null);
            }
            setLoading(false);
        });

        return () => unsub();
    }, []);

    const value = {
        user,
        role,
        isAdmin,
        loading,
        signIn,
        logout,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}
