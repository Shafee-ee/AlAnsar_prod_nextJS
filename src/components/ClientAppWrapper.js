// src/components/ClientAppWrapper.js
"use client";

import { usePathname } from "next/navigation";
import React, { Suspense } from "react";
import { LanguageProvider } from "@/context/LanguageContext";
import AuthProviderWrapper from "./AuthProvider";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { Toaster } from "react-hot-toast";

export default function ClientAppWrapper({ children }) {
  const pathname = usePathname();
  const isReaderPage = /^\/digipaper\/[^/]+$/.test(pathname);
  const isDedicatedAppRoute = pathname === "/app" || pathname.startsWith("/app/");

  return (
    <Suspense fallback={null}>
      <LanguageProvider>
        <AuthProviderWrapper>
          <Toaster position="top-right" />

          <div className="flex flex-col min-h-screen">
            {!isReaderPage && !isDedicatedAppRoute && <Navbar />}
            <main className="flex-grow">{children}</main>
            {!isReaderPage && !isDedicatedAppRoute && <Footer />}
          </div>
        </AuthProviderWrapper>
      </LanguageProvider>
    </Suspense>
  );
}
