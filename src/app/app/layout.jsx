import { AppLanguageProvider } from "./AppLanguageContext";
import { AppHeader } from "./AppShell";
import { AppLocationProvider } from "./features/location/LocationContext";

export default function AppInterfaceLayout({ children }) {
  return (
    <AppLanguageProvider>
      <AppLocationProvider>
        <div className="app-container min-h-screen bg-[#0B477F]">
          <AppHeader />
          {children}
        </div>
      </AppLocationProvider>
    </AppLanguageProvider>
  );
}
