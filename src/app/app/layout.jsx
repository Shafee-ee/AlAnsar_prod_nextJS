import { AppLanguageProvider } from "./AppLanguageContext";
import AppNavigation from "./AppNavigation";
import { AppHeader } from "./AppShell";
import { AppLocationProvider } from "./features/location/LocationContext";
import NativePushProvider from "./features/notifications/NativePushProvider";

export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function AppInterfaceLayout({ children }) {
  return (
    <AppLanguageProvider>
      <AppLocationProvider>
        <NativePushProvider>
          <div className="app-container min-h-screen bg-[#0B477F]">
            <AppHeader />
            <AppNavigation>{children}</AppNavigation>
          </div>
        </NativePushProvider>
      </AppLocationProvider>
    </AppLanguageProvider>
  );
}
