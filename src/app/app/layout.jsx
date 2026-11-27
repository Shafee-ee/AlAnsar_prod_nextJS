import { AppLanguageProvider } from "./AppLanguageContext";
import { AppHeader } from "./AppShell";

export default function AppInterfaceLayout({ children }) {
  return (
    <AppLanguageProvider>
      <div className="min-h-screen bg-slate-50">
        <AppHeader />
        {children}
      </div>
    </AppLanguageProvider>
  );
}
