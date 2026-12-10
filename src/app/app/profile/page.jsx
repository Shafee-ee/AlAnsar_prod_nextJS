import { redirect } from "next/navigation";
import MobileProfileScreen from "../features/account/MobileProfileScreen";
import { mobileAccountPaths } from "../features/auth/mobileAuthNavigation";

export default async function Page({ searchParams }) {
  const { section, lang } = await searchParams;
  if (section === "submitted" || section === "saved") {
    redirect(mobileAccountPaths[section] + (lang === "en" || lang === "kn" ? `?lang=${lang}` : ""));
  }
  return <MobileProfileScreen />;
}
