"use client";

import { useAuth } from "@/components/AuthProvider";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function AdminLayout({ children }) {
  const { loading, authReady, isAdmin, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const compactCalendar = pathname === "/admin/calendar";
  const [calendarNavOpen, setCalendarNavOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;

    async function fetchCount() {
      try {
        const res = await authenticatedFetch("/api/qna/submissions-count", {}, user);

        if (!res.ok) {
          throw new Error(`Request failed: ${res.status}`);
        }

        const data = await res.json();
        setPendingCount(data.count);
      } catch (err) {
        console.error("Count fetch error:", err);
      }
    }

    fetchCount();
  }, [authReady, user, isAdmin]);

  useEffect(() => {
    // Wait until authReady — means provider finished admin check
    if (authReady && (!user || isAdmin === false)) {
      router.replace("/");
    }
  }, [authReady, user, isAdmin, router]);

  // show checking UI until authReady is true (so no flash redirect)
  if (loading || !authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Checking admin access…
      </div>
    );
  }

  if (!isAdmin) {
    // In case authReady is true and user is not admin, nothing renders because the effect will redirect.
    // Provide a fallback UI to avoid a blank page in case router.replace fails.
    return null;
  }

  return (
    <div className={`flex min-h-screen bg-gray-100 ${compactCalendar ? "flex-col md:flex-row" : ""}`}>
      {/* Sidebar */}
      <aside className={`bg-white p-4 shadow-md ${compactCalendar ? "w-full md:w-64 md:shrink-0" : "w-64"}`}>
        <h2 className={`text-xl font-bold ${compactCalendar ? "hidden md:mb-6 md:block" : "mb-6"}`}>Admin Panel</h2>
        {compactCalendar && (
          <button type="button" className="min-h-11 rounded-lg border border-slate-400 px-3 text-sm font-semibold md:hidden"
            aria-expanded={calendarNavOpen} aria-controls="admin-navigation"
            onClick={() => setCalendarNavOpen(!calendarNavOpen)}>Admin menu</button>
        )}

        <nav id="admin-navigation" className={`space-y-3 ${compactCalendar ? `${calendarNavOpen ? "mt-3 block" : "hidden"} md:mt-0 md:block` : ""}`}>
          <a href="/admin" className="block text-gray-700 hover:text-black">
            Dashboard
          </a>
          <a href="/admin/qna" className="block text-gray-700 hover:text-black">
            Q&A Manager
          </a>
          <a href="/admin/workflow" className="block text-gray-700 hover:text-black">
            Q&amp;A Workflow
          </a>
          <Link href="/admin/articles" className="block text-gray-700 hover:text-black">
            Articles
          </Link>
          <Link href="/admin/devotionals" className="block text-gray-700 hover:text-black">
            Devotionals
          </Link>
          <Link href="/admin/devotionals#editorial-moderation" className="block text-gray-700 hover:text-black">
            Editorial moderation
          </Link>
          <a
            href="/admin/qna/qna-submissions"
            className="flex items-center justify-between text-gray-700 hover:text-black"
          >
            <span>Submitted Questions</span>

            {pendingCount > 0 && (
              <span className="ml-2 bg-green-600 text-white text-xs px-2 py-0.5 rounded-full">
                {pendingCount}
              </span>
            )}
          </a>
          <a
            href="/admin/digipaper"
            className="block text-gray-700 hover:text-black"
          >
            Manage Digipaper
          </a>

          <a
            href="/admin/calendar"
            className="block text-gray-700 hover:text-black"
          >
            Calendar
          </a>

          <a href="/admin/ads" className="block text-gray-700 hover:text-black">
            Ads
          </a>
        </nav>
      </aside>

      {/* Main content */}
      <main className={`flex-1 ${compactCalendar ? "min-w-0 p-3 sm:p-6 md:p-8" : "p-8"}`}>{children}</main>
    </div>
  );
}
