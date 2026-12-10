"use client";

import { useEffect } from "react";

export function useInboxRefresh(refresh) {
  useEffect(() => {
    window.addEventListener("alansar:inbox-changed", refresh);
    return () => window.removeEventListener("alansar:inbox-changed", refresh);
  }, [refresh]);
}
