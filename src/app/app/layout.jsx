import { AppLanguageProvider } from "./AppLanguageContext";
import AppLanguageContent from "./AppLanguageContent";
import { AppearanceProvider } from "./AppearanceContext";

export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function AppInterfaceLayout({ children }) {
  return <>
    <script dangerouslySetInnerHTML={{ __html: `(()=>{try{const p=localStorage.getItem("alansar-app-appearance");const v=["light","dark","system"].includes(p)?p:"system";const d=window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.dataset.mobileTheme=v==="system"?(d?"dark":"light"):v}catch{document.documentElement.dataset.mobileTheme="light"}})()` }} />
    <AppLanguageProvider><AppearanceProvider><AppLanguageContent>{children}</AppLanguageContent></AppearanceProvider></AppLanguageProvider>
  </>;
}
