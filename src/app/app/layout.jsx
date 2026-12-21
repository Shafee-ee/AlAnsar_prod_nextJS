import { AppLanguageProvider } from "./AppLanguageContext";
import AppLanguageContent from "./AppLanguageContent";
import { AppearanceProvider } from "./AppearanceContext";
import { COLOUR_THEME_CHOICES, DEFAULT_COLOUR_THEME } from "./appearancePalettes";

export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
const colourThemesJson = JSON.stringify(COLOUR_THEME_CHOICES);
const defaultColourThemeJson = JSON.stringify(DEFAULT_COLOUR_THEME);
const startupThemeScript = `(()=>{const r=document.documentElement;try{const p=localStorage.getItem("alansar-app-appearance");const v=["light","dark","system"].includes(p)?p:"system";const d=window.matchMedia("(prefers-color-scheme: dark)").matches;r.dataset.mobileTheme=v==="system"?(d?"dark":"light"):v;const c=localStorage.getItem("alansar-app-colour-theme");r.dataset.mobileColorTheme=${colourThemesJson}.includes(c)?c:${defaultColourThemeJson}}catch{r.dataset.mobileTheme="light";r.dataset.mobileColorTheme=${defaultColourThemeJson}}})()`;

export default function AppInterfaceLayout({ children }) {
  return <>
    <script dangerouslySetInnerHTML={{ __html: startupThemeScript }} />
    <AppLanguageProvider><AppearanceProvider><AppLanguageContent>{children}</AppLanguageContent></AppearanceProvider></AppLanguageProvider>
  </>;
}
