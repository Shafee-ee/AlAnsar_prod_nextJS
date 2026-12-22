"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Bell, CalendarDays, CircleCheck, ClipboardList, FileText, MessageSquare, Moon, Newspaper, PencilLine } from "lucide-react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { useAppLanguage } from "../../AppLanguageContext";
import MobileAccountGate from "../account/MobileAccountGate";
import { usePersonalContent } from "../account/usePersonalContent";
import { AuthError, AuthStatus, MobileAuthCard, secondaryButton, useAuthAction } from "../auth/MobileAuthUI";
import { mobileAccountPaths, mobileReturnTo } from "../auth/mobileAuthNavigation";
import { mobileNotificationCopy } from "./mobileNotificationCopy";
import { useInboxRefresh } from "./useInboxRefresh";

const icons = {
  question_pending: MessageSquare, question_assigned: ClipboardList, question_reassigned: ClipboardList,
  revision_requested: PencilLine, answer_rejected: PencilLine, answer_submitted: MessageSquare,
  answer_published: CircleCheck, "qna.answer-published": CircleCheck,
  "qna.assignment": ClipboardList, "qna.review": MessageSquare,
  "content.article-published": Newspaper, "content.digipaper-published": FileText,
  "hijri.sighting.reminder": Moon, "hijri.sighting.confirmed": Moon, "hijri.sighting.announcement": Moon, "hijri.occasion": CalendarDays,
};

function datesFor(language, t) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const locale = language === "kn" ? "kn-IN" : "en-IN";
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "long" });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const dayKey = (value) => `${value.getFullYear()}-${value.getMonth()}-${value.getDate()}`;
  return (value) => {
    if (!value) return { group: t.earlier, key: "unknown", time: "" };
    const date = new Date(value);
    const key = dayKey(date);
    const group = key === dayKey(today) ? t.today : key === dayKey(yesterday) ? t.yesterday : dateFormat.format(date);
    const minutes = Math.max(0, Math.floor((today - date) / 60000));
    const localDay = (day) => Date.UTC(day.getFullYear(), day.getMonth(), day.getDate());
    const days = (localDay(date) - localDay(today)) / 86400000;
    const time = days < 0 ? relative.format(days, "day") : minutes < 60
      ? relative.format(-minutes, minutes ? "minute" : "second") : relative.format(-Math.floor(minutes / 60), "hour");
    return { group, key, time };
  };
}

function NotificationRows({ items, language, t, busy, act }) {
  const describeDate = datesFor(language, t);
  const groups = new Map();
  for (const item of items) {
    const date = describeDate(item.createdAt);
    if (!groups.has(date.key)) groups.set(date.key, { label: date.group, rows: [] });
    groups.get(date.key).rows.push({ ...item, time: date.time });
  }

  return <div className="mt-4 space-y-4">
    {[...groups].map(([key, { label, rows }]) => <section key={key} className="space-y-1.5">
      <h2 className="px-1 text-sm font-semibold text-[#42566E]">{label}</h2>
      <ul className="space-y-2">
        {rows.map((item) => {
          const Icon = Object.hasOwn(icons, item.type) ? icons[item.type] : Bell;
          return <li key={item.id} className={`flex items-center rounded-xl border border-[#DCE4ED] ${item.read ? "bg-white" : "bg-[var(--mobile-brand-tint)]"}`}>
            <button type="button" disabled={busy} onClick={() => act("open", item.id)}
              className="flex min-h-14 min-w-0 flex-1 items-start gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-[var(--mobile-selected)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--mobile-brand-tint)] text-[var(--mobile-brand)]">
                <Icon size={17} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 break-words text-sm leading-snug">
                <span className="block font-semibold text-[#142C54]">{item.title}</span>
                <span className="block text-[#42566E]">{item.body}</span>
                {item.time && <time dateTime={item.createdAt} className="mt-0.5 block text-xs text-[#42566E]">{item.time}</time>}
                <span className="sr-only">{item.read ? t.readStatus : t.unread}</span>
              </span>
            </button>
            {!item.read && <button type="button" disabled={busy} aria-label={t.mark(item.title)} onClick={() => act("mark-read", item.id)}
              className="grid size-11 shrink-0 place-items-center rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
              <span aria-hidden="true" className="size-2.5 rounded-full bg-[var(--mobile-interactive)]" />
            </button>}
            {item.read && <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center"><span className="size-2.5 rounded-full bg-[var(--mobile-text-muted)]" /></span>}
          </li>;
        })}
      </ul>
    </section>)}
  </div>;
}

function Inbox({ user, filter, language, t }) {
  const [cursors, setCursors] = useState([null]);
  const [error, setError] = useState("");
  const { busy, run } = useAuthAction();
  const router = useRouter();
  const params = new URLSearchParams({ filter, lang: language });
  if (cursors.at(-1)) params.set("cursor", cursors.at(-1));
  const resource = usePersonalContent(user, `/api/notifications?${params}`);
  const { data } = resource;
  useInboxRefresh(resource.refresh);

  function act(action, id) {
    void run(async () => {
      setError("");
      try {
        const response = await authenticatedFetch("/api/notifications", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, id }),
        }, user);
        if (!response.ok) throw new Error("Inbox update failed");
        const { destination } = await response.json();
        window.dispatchEvent(new Event("alansar:inbox-changed"));
        if (action === "open" && destination && mobileReturnTo(destination) === destination) {
          router.push(destination);
          return;
        }
        if (action === "open") setError(t.unavailable);
        if (filter === "unread" && action === "mark-all-read") setCursors([null]);
      } catch { setError(t.updateError); }
    });
  }

  return <>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <nav aria-label={t.heading} className="flex gap-1 rounded-xl bg-[var(--mobile-brand-tint)] p-1">
        {["all", "unread"].map((value) => <Link key={value}
          href={mobileAccountPaths.notifications + (value === "unread" ? "?filter=unread" : "")}
          aria-current={filter === value ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 ${filter === value ? "bg-white shadow-sm" : ""}`}>
          {t[value]}
        </Link>)}
      </nav>
      <button type="button" className={secondaryButton} disabled={busy || !data?.unreadCount} onClick={() => act("mark-all-read")}>{t.markAll}</button>
    </div>
    <AuthError>{error}</AuthError>
    {resource.loading ? <AuthStatus>{t.loading}</AuthStatus> : resource.error ? <>
      <AuthError>{t.error}</AuthError>
      <button type="button" onClick={resource.refresh} className={secondaryButton + " mt-3"}>{t.retry}</button>
    </> : <>
      {data.notifications.length ? <NotificationRows items={data.notifications} language={language} t={t} busy={busy} act={act} />
        : <p role="status" className="mt-4 rounded-xl bg-[var(--mobile-brand-tint)] px-3 py-4 text-sm text-[#42566E]">{filter === "unread" ? t.noUnread : t.empty}</p>}
      {(cursors.length > 1 || data.nextCursor) && <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={secondaryButton} disabled={busy || cursors.length === 1}
          onClick={() => setCursors(cursors.slice(0, -1))}>{t.previous}</button>
        <span className="text-sm text-[#42566E]">{t.page(cursors.length)}</span>
        <button type="button" className={secondaryButton} disabled={busy || !data.nextCursor}
          onClick={() => setCursors([...cursors, data.nextCursor])}>{t.next}</button>
      </div>}
    </>}
  </>;
}

export default function MobileNotificationsScreen() {
  const { language } = useAppLanguage();
  const t = mobileNotificationCopy[language];
  const filter = useSearchParams().get("filter") === "unread" ? "unread" : "all";
  const destination = mobileAccountPaths.notifications + (filter === "unread" ? "?filter=unread" : "");
  return <MobileAccountGate title={t.heading} destination={destination}>
    {({ user, role }) => <MobileAuthCard title={t.heading} back={null}>
      <Inbox key={`${user.uid}:${role}:${filter}`} user={user} filter={filter} t={t} language={language} />
    </MobileAuthCard>}
  </MobileAccountGate>;
}
