"use client";

import { useAuth } from "@/components/AuthProvider";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { DEVOTIONAL_CATEGORIES } from "@/lib/devotionalCategories";
import DevotionalFilters from "@/components/devotionals/DevotionalFilters";
import DevotionalList from "@/components/devotionals/DevotionalList";
import DevotionalReleasePanel from "@/components/devotionals/DevotionalReleasePanel";
import DevotionalBulkImport from "@/components/devotionals/DevotionalBulkImport";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import EditorialModeration from "@/components/devotionals/EditorialModeration";
import MasterDevotionalImportPanel from "@/components/devotionals/MasterDevotionalImportPanel";
import DevotionalTopicManager from "@/components/devotionals/DevotionalTopicManager";

function errorMessage(body, fallback) {
  return body?.error?.message || body?.message || fallback;
}

export default function DevotionalsAdminPage() {
  const { authReady, isAdmin, isDevotionalEditor, role, user } = useAuth();
  const searchParams = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [initialized, setInitialized] = useState(null);
  const [categoryId, setCategoryId] = useState(() => searchParams.get("categoryId") || "");
  const [topicId, setTopicId] = useState(() => searchParams.get("topicId") || "");
  const [topics, setTopics] = useState([]);
  const [status, setStatus] = useState(() => ["draft", "published", "archived", "unpublished", "removal_pending", ""].includes(searchParams.get("status")) ? searchParams.get("status") : "draft");
  const [activeTool, setActiveTool] = useState("");
  const [search, setSearch] = useState(() => searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get("search") || "");
  const [cursorStack, setCursorStack] = useState(() => {
    try {
      const parsed = JSON.parse(searchParams.get("cursors") || "null");
      if (Array.isArray(parsed) && parsed.length > 0 && parsed.length <= 100 && parsed[0] === null && parsed.slice(1).every((item) => typeof item === "string")) return parsed;
    } catch {}
    return [null];
  });
  const [entries, setEntries] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [error, setError] = useState(null);
  const [categoryError, setCategoryError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [releaseData, setReleaseData] = useState(null);
  const [releaseLoading, setReleaseLoading] = useState(false);
  const [releaseError, setReleaseError] = useState(null);
  const requestId = useRef(0);
  const initialFiltersApplied = useRef(false);
  const initialCategoryApplied = useRef(false);

  const allCategories = useMemo(() => {
    const fromApi = new Map(categories
      .filter(Boolean)
      .map((category) => [category.categoryId || category.id, category]));
    return DEVOTIONAL_CATEGORIES.map((fallback) => ({ ...fallback, ...(fromApi.get(fallback.id) || {}) }));
  }, [categories]);

  const loadCategories = useCallback(async () => {
    setLoadingCategories(true);
    setCategoryError(null);
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/categories", {}, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(errorMessage(body, "Unable to load devotional categories."));
      setCategories(body.categories || []);
      setInitialized(Boolean(body.initialized));
    } catch (loadError) {
      setCategoryError(loadError.message || "Unable to load devotional categories.");
    } finally {
      setLoadingCategories(false);
    }
  }, [user]);

  useEffect(() => {
    if (authReady && isDevotionalEditor && user) loadCategories();
  }, [authReady, isDevotionalEditor, user, loadCategories]);

  useEffect(() => {
    if (!authReady || !isDevotionalEditor || !user || initialized !== true) return;
    const params = categoryId ? `?categoryId=${encodeURIComponent(categoryId)}` : "";
    authenticatedFetch(`/api/admin/devotionals/topics${params}`, {}, user)
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (response.ok) setTopics(body.topics || []);
      })
      .catch(() => {});
  }, [authReady, isDevotionalEditor, user, initialized, categoryId]);

  const loadReleases = useCallback(async () => {
    setReleaseLoading(true);
    setReleaseError(null);
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/releases", {}, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(errorMessage(body, "Unable to load library release status."));
      setReleaseData(body);
      return body;
    } catch (loadError) {
      setReleaseError(loadError);
      throw loadError;
    } finally {
      setReleaseLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authReady && isAdmin && user) loadReleases().catch(() => {});
  }, [authReady, isAdmin, user, loadReleases]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const resetPaging = useCallback(() => setCursorStack([null]), []);
  const currentCursor = cursorStack[cursorStack.length - 1];

  useEffect(() => {
    if (!initialFiltersApplied.current) {
      initialFiltersApplied.current = true;
      return;
    }
    resetPaging();
  }, [categoryId, status, debouncedSearch, resetPaging]);

  useEffect(() => {
    if (!initialCategoryApplied.current) {
      initialCategoryApplied.current = true;
      return;
    }
    setTopicId("");
  }, [categoryId]);

  useEffect(() => {
    if (!authReady || !isDevotionalEditor || !user || initialized !== true) return undefined;
    const controller = new AbortController();
    const currentRequest = ++requestId.current;
    const params = new URLSearchParams({ pageSize: "25" });
    if (categoryId) params.set("categoryId", categoryId);
    if (topicId) params.set("topicId", topicId);
    if (status) params.set("status", status);
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (currentCursor) params.set("cursor", currentCursor);
    setLoadingEntries(true);
    setError(null);

    (async () => {
      const loadedEntries = [];
      const response = await authenticatedFetch(`/api/admin/devotionals?${params.toString()}`, { signal: controller.signal }, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const requestError = new Error(errorMessage(body, "Unable to load devotional entries."));
        requestError.status = response.status;
        requestError.code = body?.error?.code;
        throw requestError;
      }
      loadedEntries.push(...(body.entries || []));
      if (currentRequest !== requestId.current) return;
      setEntries(loadedEntries);
      setNextCursor(body.nextCursor || null);
    })()
      .catch((loadError) => {
        if (loadError.name === "AbortError" || currentRequest !== requestId.current) return;
        setEntries([]);
        setNextCursor(null);
        setError(loadError);
      })
      .finally(() => {
        if (currentRequest === requestId.current) setLoadingEntries(false);
      });

    return () => controller.abort();
  }, [authReady, isDevotionalEditor, user, initialized, categoryId, topicId, status, debouncedSearch, currentCursor, retryKey]);

  async function initializeCategories() {
    setInitializing(true);
    setCategoryError(null);
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/categories/initialize", { method: "POST" }, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(errorMessage(body, "Unable to initialize categories."));
      await loadCategories();
    } catch (initError) {
      setCategoryError(initError.message || "Unable to initialize categories.");
    } finally {
      setInitializing(false);
    }
  }

  const categoryLabel = (id) => {
    const category = allCategories.find((item) => item.id === id);
    return category ? `${category.labelEn} · ${category.labelKn}` : id;
  };
  const pageNumber = cursorStack.length;
  const editReturnTo = useMemo(() => {
    const params = new URLSearchParams();
    if (categoryId) params.set("categoryId", categoryId);
    if (topicId) params.set("topicId", topicId);
    if (status) params.set("status", status);
    if (debouncedSearch) params.set("search", debouncedSearch);
    params.set("cursors", JSON.stringify(cursorStack));
    return `/admin/devotionals?${params.toString()}`;
  }, [categoryId, topicId, status, debouncedSearch, cursorStack.length, currentCursor, pageNumber]);
  const visibleEntries = useMemo(() => topicId ? entries.filter((entry) => entry.topicId === topicId) : entries, [entries, topicId]);
  const noResultsMessage = topicId ? "No entries match this topic." : debouncedSearch ? "No devotional headings match this search." : categoryId ? "This category has no entries yet." : "The devotional library is empty.";
  const authProblem = error?.status === 401 ? "Your session has expired. Sign in again to continue." : error?.status === 403 ? "You are not authorized to manage devotional content." : error?.status === 413 || error?.code === "SEARCH_SCOPE_TOO_LARGE" ? "This search scope is too large. Narrow the category, status or heading search and try again." : error?.message;

  if (!authReady || !isDevotionalEditor) return null;

  return (
    <section className="mx-auto max-w-7xl space-y-5 pb-10">
      <header className="rounded-2xl border border-slate-200 bg-white px-5 py-5 shadow-sm sm:px-7">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-blue-700">Content manager</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Devotionals</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Create and manage devotional entries across the approved categories. Publishing an entry remains an individual editorial action.</p>
        <nav className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4" aria-label="Devotional manager">
          {[{ value: "draft", label: "Drafts" }, { value: "published", label: "Published" }, { value: "archived", label: "Archived" }, { value: "removal_pending", label: "Removal pending" }].map((tab) => <button key={tab.value} type="button" aria-pressed={status === tab.value} onClick={() => { setStatus(tab.value); setCursorStack([null]); }} className={`min-h-10 rounded-lg px-4 text-sm font-semibold transition ${status === tab.value ? "bg-blue-700 text-white shadow-sm" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>{tab.label}</button>)}
          <span className="mx-1 hidden h-7 border-l border-slate-200 sm:block" />
          <Link className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700" href={`/admin/devotionals/new${categoryId ? `?categoryId=${encodeURIComponent(categoryId)}` : ""}`}>Add entry</Link>
          {isAdmin && <button type="button" aria-expanded={activeTool === "bulk"} onClick={() => setActiveTool((value) => value === "bulk" ? "" : "bulk")} className={`min-h-10 rounded-lg border px-4 text-sm font-semibold ${activeTool === "bulk" ? "border-blue-300 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>Bulk upload</button>}
          <button type="button" aria-expanded={activeTool === "topics"} onClick={() => setActiveTool((value) => value === "topics" ? "" : "topics")} className={`min-h-10 rounded-lg border px-4 text-sm font-semibold ${activeTool === "topics" ? "border-blue-300 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>Manage topics</button>
          <button type="button" aria-expanded={activeTool === "more"} onClick={() => setActiveTool((value) => value === "more" ? "" : "more")} className={`min-h-10 rounded-lg border px-4 text-sm font-semibold ${activeTool === "more" ? "border-blue-300 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>More</button>
        </nav>
      </header>

      {searchParams.get("saved") && <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-green-800" role="status">Draft saved successfully.</div>}
      {searchParams.get("published") && <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-green-800" role="status">Entry published successfully.</div>}

      {loadingCategories && <div className="rounded-xl bg-white p-6 text-gray-600 shadow-sm" role="status">Loading devotional categories…</div>}
      {categoryError && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert"><p>{categoryError}</p><button type="button" className="mt-3 min-h-11 rounded-lg bg-red-700 px-4 font-semibold text-white" onClick={loadCategories}>Retry</button></div>}

      {!loadingCategories && !categoryError && initialized === false && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-6 text-blue-900">
          <h2 className="text-lg font-semibold">Categories require initialization</h2>
          <p className="mt-1">The eleven approved devotional categories are ready to be created in the development database.</p>
          <button type="button" className="mt-4 min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-60" onClick={initializeCategories} disabled={initializing}>{initializing ? "Initializing…" : "Initialize categories"}</button>
        </div>
      )}

      {!loadingCategories && !categoryError && initialized === true && <>
        {activeTool === "bulk" && isAdmin && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><DevotionalBulkImport user={user} onImported={() => { setRetryKey((value) => value + 1); loadReleases().catch(() => {}); }} /></div>}
        {activeTool === "topics" && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><DevotionalTopicManager user={user} /></div>}
        {activeTool === "more" && <section className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5" aria-label="More devotional management tools">
          <div><h2 className="text-lg font-semibold text-slate-900">More</h2><p className="text-sm text-slate-600">Imports, release history, recovery and comment moderation.</p></div>
          <div className="flex flex-wrap gap-2" aria-label="Additional entry statuses">{[{ value: "", label: "All entries" }, { value: "unpublished", label: "Unpublished" }].map((tab) => <button key={tab.label} type="button" onClick={() => setStatus(tab.value)} className={`min-h-10 rounded-lg border px-3 text-sm font-semibold ${status === tab.value ? "border-slate-800 bg-slate-800 text-white" : "border-slate-200 bg-white text-slate-700"}`}>{tab.label}</button>)}</div>
          {isAdmin && <div className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="font-semibold text-slate-900">External dataset imports</h3><div className="mt-3"><MasterDevotionalImportPanel user={user} role={role} /></div></div>}
          {isAdmin && <div className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="font-semibold text-slate-900">Release history and recovery</h3><div className="mt-3"><DevotionalReleasePanel releaseData={releaseData} releaseLoading={releaseLoading} releaseError={releaseError} allCategories={allCategories} role={role} user={user} onRefresh={loadReleases} onEntriesRefresh={() => { setRetryKey((value) => value + 1); return Promise.resolve(); }} /></div></div>}
          <div className="rounded-xl border border-slate-200 bg-white p-4"><EditorialModeration user={user} /></div>
        </section>}
        <DevotionalFilters categories={allCategories} topics={topics} categoryId={categoryId} topicId={topicId} search={search} onCategoryChange={setCategoryId} onTopicChange={(value) => { setTopicId(value); setCursorStack([null]); }} onSearchChange={setSearch} />
        {loadingEntries && <div className="rounded-xl bg-white p-6 text-gray-600 shadow-sm" role="status">Loading devotional entries…</div>}
        {!loadingEntries && authProblem && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert"><p>{authProblem}</p><button type="button" className="mt-3 min-h-11 rounded-lg bg-red-700 px-4 font-semibold text-white" onClick={() => setRetryKey((value) => value + 1)}>Retry</button></div>}
        {!loadingEntries && !authProblem && visibleEntries.length === 0 && <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-gray-600 shadow-sm">{noResultsMessage}</div>}
        {!loadingEntries && !authProblem && visibleEntries.length > 0 && <DevotionalList entries={visibleEntries} categoryLabel={categoryLabel} user={user} role={role} returnTo={editReturnTo} onDeleted={() => { setRetryKey((value) => value + 1); loadReleases().catch(() => {}); }} />}
        {!loadingEntries && !authProblem && (cursorStack.length > 1 || nextCursor) && <div className="flex items-center justify-between rounded-xl bg-white p-4 shadow-sm"><button type="button" className="min-h-11 rounded-lg border border-gray-300 px-4 font-semibold disabled:opacity-50" disabled={cursorStack.length === 1} onClick={() => setCursorStack(cursorStack.slice(0, -1))}>Previous</button><span className="text-sm text-gray-600">Page {pageNumber}</span><button type="button" className="min-h-11 rounded-lg bg-gray-900 px-4 font-semibold text-white disabled:opacity-50" disabled={!nextCursor} onClick={() => setCursorStack([...cursorStack, nextCursor])}>Next</button></div>}
      </>}
    </section>
  );
}
