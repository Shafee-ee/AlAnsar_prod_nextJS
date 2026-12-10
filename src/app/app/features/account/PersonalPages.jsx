"use client";

import { useState } from "react";
import { AuthError, AuthStatus, secondaryButton } from "../auth/MobileAuthUI";
import { usePersonalContent } from "./usePersonalContent";

export default function PersonalPages({ user, endpoint, t, children }) {
  const [cursors, setCursors] = useState([null]);
  const url = new URL(endpoint, "https://mobile.invalid");
  if (cursors.at(-1)) url.searchParams.set("cursor", cursors.at(-1));
  const { data, error, loading, refresh } = usePersonalContent(user, url.pathname + url.search);

  return <div className="mt-4">
    {loading ? <AuthStatus>{t.loading}</AuthStatus> : error ? (
      <>
        <AuthError>{t.error}</AuthError>
        <button type="button" onClick={refresh} className={secondaryButton + " mt-3"}>{t.retry}</button>
      </>
    ) : children(data, refresh)}
    {(cursors.length > 1 || data?.nextCursor) && (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={secondaryButton} disabled={loading || cursors.length === 1}
          onClick={() => setCursors((pages) => pages.slice(0, -1))}>{t.previous}</button>
        <span className="text-sm text-[#42566E]">{t.page(cursors.length)}</span>
        <button type="button" className={secondaryButton} disabled={!data?.nextCursor}
          onClick={() => setCursors((pages) => [...pages, data.nextCursor])}>{t.next}</button>
      </div>
    )}
  </div>;
}
