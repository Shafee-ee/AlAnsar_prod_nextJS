"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { useAppLanguage } from "../../AppLanguageContext";
import { usePersonalContent } from "../account/usePersonalContent";
import { hasVerifiedMobileProfile } from "../auth/MobileAuthUI";
import { mobileAccountPaths } from "../auth/mobileAuthNavigation";
import { mobileNotificationCopy } from "./mobileNotificationCopy";
import { useInboxRefresh } from "./useInboxRefresh";

function InboxLink({ user, t }) {
  const pathname = usePathname();
  const { data, refresh } = usePersonalContent(user, "/api/notifications?count=true");
  useInboxRefresh(refresh);
  const count = data?.unreadCount || 0;

  return <Link href={mobileAccountPaths.notifications} aria-current={pathname === mobileAccountPaths.notifications ? "page" : undefined}
    aria-label={count ? `${t.heading}, ${t.unreadCount(count)}` : t.heading}
    className="absolute left-3 top-3 z-10 grid size-11 place-items-center rounded-full border border-white/50 bg-[#0A477F]/70 text-white hover:bg-[#0A477F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
    <Bell size={20} aria-hidden="true" />
    {count > 0 && <span aria-hidden="true"
      className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[#E8C77D] px-1 text-[10px] font-bold text-[#093563]">
      {count > 99 ? "99+" : count}
    </span>}
  </Link>;
}

export default function MobileNotificationBell() {
  const session = useAuth();
  const { language } = useAppLanguage();
  if (!hasVerifiedMobileProfile(session)) return null;
  return <InboxLink key={`${session.user.uid}:${session.role}`} user={session.user} t={mobileNotificationCopy[language]} />;
}
