"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Bookmark } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { useAppLanguage } from "../../AppLanguageContext";
import { hasVerifiedMobileProfile, secondaryButton, useAuthAction } from "../auth/MobileAuthUI";
import { mobileAuthHref } from "../auth/mobileAuthNavigation";
import { mobileLibraryCopy } from "./mobileLibraryCopy";
import { usePersonalContent } from "./usePersonalContent";

function SignedInBookmark({ user, type, id, language, t, onRemove, mobileAppearance }) {
  const params = new URLSearchParams({ type, id, lang: language });
  const url = `/api/bookmarks?${params}`;
  const state = usePersonalContent(user, onRemove ? null : url);
  const { busy, run } = useAuthAction();
  const [pending, setPending] = useState(null);
  const [failed, setFailed] = useState(false);
  const saved = pending ?? (Boolean(onRemove) || state.data?.saved === true);

  function change() {
    void run(async () => {
      setFailed(false);
      setPending(!saved);
      try {
        const response = await authenticatedFetch(url, saved ? { method: "DELETE" } : {
          method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, id }),
        }, user);
        if (!response.ok) throw new Error("Bookmark update failed");
        if (onRemove) onRemove();
        else state.refresh();
      } catch {
        setFailed(true);
      } finally {
        setPending(null);
      }
    });
  }

  if (!onRemove && state.error && !busy) return (
    <div>
      <p role="alert" className="text-xs text-[#9B2525]">{t.checkError}</p>
      <button type="button" className={secondaryButton} onClick={state.refresh}>{t.retry}</button>
    </div>
  );
  if (!onRemove && state.data?.available === false && !state.data.saved) return <p className="text-xs text-[#42566E]">{t.unavailable}</p>;

  return <div>
    <button type="button" className={mobileAppearance ? "mobile-button-secondary inline-flex items-center justify-center gap-1.5 px-3 text-sm" : secondaryButton + " gap-1.5 bg-white"}
      aria-label={onRemove ? t.remove : t.save}
      aria-pressed={onRemove ? undefined : saved}
      disabled={busy || (!onRemove && state.loading)} onClick={change}>
      <Bookmark size={17} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
      {busy ? (saved ? t.saving : t.removing) : onRemove ? t.remove : saved ? t.saved : t.save}
    </button>
    {failed && <p role="alert" className="mt-1 max-w-44 text-xs text-[#9B2525]">{t.saveError}</p>}
  </div>;
}

export default function BookmarkButton({ type, id, returnTo, onRemove, mobileAppearance = false }) {
  const session = useAuth();
  const pathname = usePathname();
  const search = useSearchParams();
  const { language } = useAppLanguage();
  const t = mobileLibraryCopy[language];
  if (!id || !session.authReady) return null;
  if (!hasVerifiedMobileProfile(session)) {
    const destination = returnTo || pathname + (search.size ? `?${search}` : "");
    return <Link href={mobileAuthHref("login", destination)} className={mobileAppearance ? "mobile-button-secondary inline-flex items-center justify-center gap-1.5 px-3 text-sm" : secondaryButton + " gap-1.5 bg-white"}>
      <Bookmark size={17} aria-hidden="true" />{t.signIn}
    </Link>;
  }
  return <SignedInBookmark key={`${session.user.uid}:${type}:${id}`} user={session.user}
    type={type} id={id} language={language} t={t} onRemove={onRemove} mobileAppearance={mobileAppearance} />;
}
