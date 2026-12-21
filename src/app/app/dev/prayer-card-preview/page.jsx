import { redirect } from "next/navigation";
import PrayerCardPreviewPanel from "./PrayerCardPreviewPanel.jsx";

export const dynamic = "force-dynamic";

export default function PrayerCardPreviewPage() {
  if (process.env.NODE_ENV === "production") redirect("/app");
  return <PrayerCardPreviewPanel />;
}
