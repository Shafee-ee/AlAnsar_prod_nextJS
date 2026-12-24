"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Bell,
  Bookmark,
  ClipboardList,
  House,
  LayoutDashboard,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePersonalContent } from "./features/account/usePersonalContent";
import { isAdminRole, ROLE } from "@/lib/roles";
import { useAppLanguage } from "./AppLanguageContext";
import {
  assignmentFilters,
  assignmentHref,
  isStaffPath,
  staffPaths,
} from "./features/staff/staffPaths";
import { hasVerifiedMobileProfile } from "./features/auth/MobileAuthUI";
import { mobileAccountPaths } from "./features/auth/mobileAuthNavigation";
import { useInboxRefresh } from "./features/notifications/useInboxRefresh";
import { mobileNotificationCopy } from "./features/notifications/mobileNotificationCopy";
import { useHomeSnapshotStore } from "./features/home/HomeSnapshotProvider";

const home = { href: "/app", icon: House, en: "Home", kn: "ಮುಖಪುಟ" };
const profile = {
  href: mobileAccountPaths.profile,
  icon: UserRound,
  en: "Profile",
  kn: "ಪ್ರೊಫೈಲ್",
};
const alerts = {
  href: mobileAccountPaths.notifications,
  icon: Bell,
  en: "Alerts",
  kn: "ಅಲರ್ಟ್‌ಗಳು",
};
const personal = [
  home,
  {
    href: mobileAccountPaths.submitted,
    icon: ClipboardList,
    en: "Submitted",
    kn: "ಸಲ್ಲಿಸಿದವು",
  },
  {
    href: mobileAccountPaths.saved,
    icon: Bookmark,
    en: "Saved",
    kn: "ಉಳಿಸಿದವು",
  },
  profile,
];
const admin = [
  home,
  {
    href: staffPaths.home,
    icon: LayoutDashboard,
    en: "Dashboard",
    kn: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
  },
  alerts,
  profile,
];
const ustaad = [
  home,
  {
    href: staffPaths.assignments,
    icon: ClipboardList,
    en: "Assignments",
    kn: "ವಹಿಸಿದವು",
  },
  alerts,
  profile,
];
const guest = [home, profile];

export default function AppNavigation({ children }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const { language } = useAppLanguage();
  const snapshots = useHomeSnapshotStore();
  const session = useAuth();
  const staff = isStaffPath(pathname);
  const article =
    pathname === "/app/articles" || pathname.startsWith("/app/articles/");
  const submitted =
    pathname === mobileAccountPaths.submitted ||
    pathname.startsWith(mobileAccountPaths.submitted + "/");
  const saved = pathname === mobileAccountPaths.saved;
  const qna = pathname === "/app/qna" || pathname.startsWith("/app/qna/");
  const devotionalManagement = pathname === mobileAccountPaths.devotionalManagement;
  const account = [
    profile.href,
    mobileAccountPaths.security,
    mobileAccountPaths.deleteAccount,
    mobileAccountPaths.notificationPreferences,
    mobileAccountPaths.devotionalManagement,
  ].includes(pathname);
  const inbox = pathname === mobileAccountPaths.notifications;
  const library = pathname === "/app/library" || pathname.startsWith("/app/library/") || pathname === "/app/quran";
  if (library) return children;
  if (
    !(
      pathname === home.href ||
      article ||
      qna ||
      library ||
      submitted ||
      saved ||
      account ||
      staff ||
      inbox ||
      devotionalManagement
    )
  )
    return children;

  const role = hasVerifiedMobileProfile(session) ? session.role : null;
  const items = isAdminRole(role)
    ? admin
    : role === ROLE.USTAAD
      ? ustaad
      : role === ROLE.USER
        ? personal
        : guest;
  let active = inbox ? mobileAccountPaths.notifications : home.href;
  if (staff && isAdminRole(role)) active = staffPaths.home;
  else if (staff && role === ROLE.USTAAD) active = staffPaths.assignments;
  else if (submitted && role === ROLE.USER)
    active = mobileAccountPaths.submitted;
  else if (saved && role === ROLE.USER) active = mobileAccountPaths.saved;
  else if (pathname === mobileAccountPaths.notificationPreferences) active = profile.href;
  else if (devotionalManagement) active = profile.href;
  else if (account || submitted || saved || qna || staff || library) active = home.href;

  return (
    <div className="app-with-bottom-nav">
      {children}
      {session.authReady && (
        <nav
          aria-label={language === "kn" ? "ಮುಖ್ಯ ನ್ಯಾವಿಗೇಶನ್" : "Primary"}
          className="app-bottom-nav fixed z-40 flex gap-1"
        >
          {items.map(({ href, icon: Icon, ...labels }) => {
            const current = href === active;
            const destination =
              href === staffPaths.assignments &&
              staff &&
              pathname.startsWith(href + "/")
                ? assignmentHref(assignmentFilters(params))
                : href;
            return (
              <Link
                key={href}
                href={destination}
                onClick={href === home.href ? () => {
                  snapshots.setUiState(`home:scroll:${language}`, 0);
                  try { sessionStorage.setItem(`alansar-home-scroll:${language}`, "0"); } catch {}
                  const homeScroller = document.querySelector(".app-home");
                  if (homeScroller) homeScroller.scrollTop = 0;
                } : undefined}
                aria-current={
                  current
                    ? pathname === href
                      ? "page"
                      : "location"
                    : undefined
                }
                className={`flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-0.5 text-center text-[12px] font-semibold leading-tight transition focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)] ${current ? "bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "text-[var(--mobile-nav-text)] hover:bg-[var(--mobile-surface-secondary)] active:bg-[var(--mobile-selected)]"}`}
              >
                <Icon
                  size={19}
                  strokeWidth={1.8}
                  className="shrink-0"
                  aria-hidden="true"
                />
                <span className="relative">
                  {labels[language]}
                  {href === mobileAccountPaths.notifications && (
                    <NotificationBadge />
                  )}
                </span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}

function NotificationBadge() {
  const { user } = useAuth();
  const { language } = useAppLanguage();
  const { data, refresh } = usePersonalContent(
    user,
    "/api/notifications?count=true",
  );
  useInboxRefresh(refresh);
  const count = data?.unreadCount || 0;
  if (!count) return null;
  return (
    <span
      aria-label={mobileNotificationCopy[language].unreadCount(count)}
      className="absolute -right-4 -top-2 min-w-4 rounded-full bg-[#E8C77D] px-1 text-[9px] leading-4 text-[#093563]"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
