"use client";

import { useEffect, useState } from "react";

export function useAssignmentDraft(uid, id, leaveMessage, guard, role = "ustaad") {
  const key = `${role}-answer-draft:${uid}:${id}`;
  const [draft, setDraft] = useState(null);
  const [storageFailed, setStorageFailed] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key));
      if (saved?.values && typeof saved.version === "string") setDraft(saved);
    } catch { setStorageFailed(true); }
  }, [key]);

  function keep(next) {
    setDraft(next);
    try {
      if (next) sessionStorage.setItem(key, JSON.stringify(next));
      else sessionStorage.removeItem(key);
      setStorageFailed(false);
    } catch { setStorageFailed(true); }
  }

  function clearSaved(operationId) {
    setDraft((current) => current?.operation?.id === operationId ? null : current);
    try {
      const saved = JSON.parse(sessionStorage.getItem(key));
      if (saved?.operation?.id === operationId) sessionStorage.removeItem(key);
    } catch { /* The in-memory copy follows the confirmed server response. */ }
  }

  const dirty = guard && Boolean(draft);
  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event) {
      event.preventDefault();
      event.returnValue = "";
    }
    function onLink(event) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const anchor = event.target.closest?.("a[href]");
      if (!anchor || anchor.target && anchor.target !== "_self" || anchor.hasAttribute("download")) return;
      if (!window.confirm(leaveMessage)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    function onTraverse(event) {
      if (event.navigationType === "traverse" && event.destination.sameDocument && event.cancelable && !window.confirm(leaveMessage)) {
        event.preventDefault();
      }
    }
    document.addEventListener("click", onLink, true);
    window.addEventListener("beforeunload", beforeUnload);
    window.navigation?.addEventListener("navigate", onTraverse);
    return () => {
      document.removeEventListener("click", onLink, true);
      window.removeEventListener("beforeunload", beforeUnload);
      window.navigation?.removeEventListener("navigate", onTraverse);
    };
  }, [dirty, leaveMessage]);

  return { draft, keep, clearSaved, storageFailed };
}
