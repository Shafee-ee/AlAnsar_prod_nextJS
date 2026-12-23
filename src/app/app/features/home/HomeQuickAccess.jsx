"use client";

import Link from "next/link";
import { CalendarDays, CircleDot, Compass, Landmark, MapPinned, Newspaper } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileSectionHeading } from "../../components/MobilePrimitives";
import { homeCopy } from "./homeCopy";

const shortcuts = [
  { key: "namaz", href: "/app/namaz", icon: Landmark },
  { key: "tasbih", href: "/app/tasbih", icon: CircleDot },
  { key: "qibla", href: "/app/qibla", icon: Compass },
  { key: "mosques", href: "/app/mosques", icon: MapPinned },
  { key: "hijri", href: "/app/calendar", icon: CalendarDays },
  { key: "digipaper", href: "/app/digipaper", icon: Newspaper },
];

export default function HomeQuickAccess() {
  const { language } = useAppLanguage();
  const t = homeCopy[language];
  return <section aria-labelledby="home-quick-access-heading">
    <MobileSectionHeading id="home-quick-access-heading" className="mb-1.5">{t.quickAccess}</MobileSectionHeading>
    <nav aria-label={t.quickAccess} className="grid grid-cols-3 gap-1.5 sm:grid-cols-6 sm:gap-2">
      {shortcuts.map(({ key, href, icon: Icon }) => <Link key={key} href={href} className="flex min-h-[62px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-0.5 py-2 text-center text-[11px] font-semibold leading-4 text-[var(--mobile-brand)] shadow-[var(--mobile-shadow-card)] transition-colors hover:bg-[var(--mobile-surface-secondary)] active:bg-[var(--mobile-selected)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)] sm:px-1.5 sm:text-[12px]">
        <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
        <span className="w-full truncate">{t[key]}</span>
      </Link>)}
    </nav>
  </section>;
}
