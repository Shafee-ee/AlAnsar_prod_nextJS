"use client";

import { useAppLanguage } from "../AppLanguageContext";
import HijriDatesCard from "../features/HijriDatesCard";

export default function CalendarFeaturePage() {
  const { language } = useAppLanguage();
  return <main className="px-4 pb-10 pt-2"><HijriDatesCard language={language} /></main>;
}
