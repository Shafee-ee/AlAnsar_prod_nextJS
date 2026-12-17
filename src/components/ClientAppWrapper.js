// src/components/ClientAppWrapper.js
"use client";

import { usePathname } from "next/navigation";
import React, { Suspense } from "react";
import { LanguageProvider } from "@/context/LanguageContext";
import { useLanguage } from "@/context/LanguageContext";
import AuthProviderWrapper from "./AuthProvider";
import ProfileSetupPrompt from "./ProfileSetupPrompt";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { Toaster } from "react-hot-toast";

export default function ClientAppWrapper({ children }) {
  return (
    <Suspense fallback={null}>
      <LanguageProvider>
        <ClientAppContent>{children}</ClientAppContent>
      </LanguageProvider>
    </Suspense>
  );
}

function ClientAppContent({ children }) {
  const pathname = usePathname();
  const { lang } = useLanguage();
  const isReaderPage = /^\/digipaper\/[^/]+$/.test(pathname);
  const isDedicatedAppRoute = pathname === "/app" || pathname.startsWith("/app/");
  return <AuthProviderWrapper>
    <Toaster position="top-right" />
    {!isDedicatedAppRoute && <ProfileSetupPrompt language={lang} />}
    <div className="flex flex-col min-h-screen">
      {!isReaderPage && !isDedicatedAppRoute && <Navbar />}
      <main className="flex-grow">{children}</main>
      {!isReaderPage && !isDedicatedAppRoute && <Footer />}
    </div>
  </AuthProviderWrapper>;
}
