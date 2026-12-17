import { AppLanguageProvider } from "./AppLanguageContext";
import AppLanguageContent from "./AppLanguageContent";

export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function AppInterfaceLayout({ children }) {
  return <AppLanguageProvider><AppLanguageContent>{children}</AppLanguageContent></AppLanguageProvider>;
}
