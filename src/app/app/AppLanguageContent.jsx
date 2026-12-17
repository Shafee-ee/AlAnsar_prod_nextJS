"use client";

import { useAppLanguage } from "./AppLanguageContext";
import AppNavigation from "./AppNavigation";
import { AppHeader } from "./AppShell";
import { AppLocationProvider } from "./features/location/LocationContext";
import NativePushProvider from "./features/notifications/NativePushProvider";
import ProfileSetupPrompt from "@/components/ProfileSetupPrompt";

export default function AppLanguageContent({ children }) {
  const { language } = useAppLanguage();
  return <AppLocationProvider>
    <NativePushProvider>
      <div className="app-container min-h-screen bg-[#0B477F]">
        <ProfileSetupPrompt language={language} />
        <AppHeader />
        <AppNavigation>{children}</AppNavigation>
      </div>
    </NativePushProvider>
  </AppLocationProvider>;
}
