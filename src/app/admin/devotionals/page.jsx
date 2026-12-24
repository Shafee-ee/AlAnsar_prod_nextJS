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
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [cursorStack, setCursorStack] = useState([null]);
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
    resetPaging();
  }, [categoryId, status, debouncedSearch, resetPaging]);

  useEffect(() => {
    if (!authReady || !isDevotionalEditor || !user || initialized !== true) return undefined;
    const controller = new AbortController();
    const currentRequest = ++requestId.current;
    const params = new URLSearchParams({ pageSize: "25" });
    if (categoryId) params.set("categoryId", categoryId);
    if (status) params.set("status", status);
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (currentCursor) params.set("cursor", currentCursor);
    setLoadingEntries(true);
    setError(null);

    authenticatedFetch(`/api/admin/devotionals?${params.toString()}`, { signal: controller.signal }, user)
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          const requestError = new Error(errorMessage(body, "Unable to load devotional entries."));
          requestError.status = response.status;
          requestError.code = body?.error?.code;
          throw requestError;
        }
        if (currentRequest !== requestId.current) return;
        setEntries(body.entries || []);
        setNextCursor(body.nextCursor || null);
      })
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
  }, [authReady, isDevotionalEditor, user, initialized, categoryId, status, debouncedSearch, currentCursor, retryKey]);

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
  const noResultsMessage = debouncedSearch ? "No devotional headings match this search." : categoryId ? "This category has no entries yet." : "The devotional library is empty.";
  const authProblem = error?.status === 401 ? "Your session has expired. Sign in again to continue." : error?.status === 403 ? "You are not authorized to manage devotional content." : error?.status === 413 || error?.code === "SEARCH_SCOPE_TOO_LARGE" ? "This search scope is too large. Narrow the category, status or heading search and try again." : error?.message;

  if (!authReady || !isDevotionalEditor) return null;

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Devotionals</h1>
        <p className="mt-2 max-w-3xl text-gray-600">Create and publish individual entries across the eleven approved categories. Publication applies only to the selected entry.</p>
        <div className="mt-4 flex flex-wrap gap-3"><Link className="inline-flex min-h-11 items-center rounded-lg bg-gray-900 px-4 font-semibold text-white" href={`/admin/devotionals/new${categoryId ? `?categoryId=${encodeURIComponent(categoryId)}` : ""}`}>Add entry</Link><a className="inline-flex min-h-11 items-center rounded-lg border border-gray-300 bg-white px-4 font-semibold text-gray-800" href="#bulk-upload-section">Bulk upload</a></div>
      </div>

      {searchParams.get("saved") && <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-green-800" role="status">Draft saved successfully.</div>}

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
        {isAdmin && <details id="bulk-upload-section" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">Bulk upload (Excel)</summary>
          <div className="mt-4"><DevotionalBulkImport user={user} onImported={() => { setRetryKey((value) => value + 1); loadReleases().catch(() => {}); }} /></div>
        </details>}
        {isAdmin && <details className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><summary className="cursor-pointer text-sm font-semibold text-slate-800">Master dataset import and source cleanup (advanced)</summary><div className="mt-4"><MasterDevotionalImportPanel user={user} role={role} /></div></details>}
        <details className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><summary className="cursor-pointer text-sm font-semibold text-slate-800">Manage topics</summary><div className="mt-4"><DevotionalTopicManager user={user} /></div></details>
        <EditorialModeration user={user} />
        {isAdmin && <details className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">Advanced release history, recovery and technical controls</summary>
          <div className="mt-4"><DevotionalReleasePanel releaseData={releaseData} releaseLoading={releaseLoading} releaseError={releaseError} allCategories={allCategories} role={role} user={user} onRefresh={loadReleases} onEntriesRefresh={() => { setRetryKey((value) => value + 1); return Promise.resolve(); }} /></div>
        </details>}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6" aria-label="Devotional categories">
          <button type="button" className={`min-h-11 rounded-lg border px-3 text-left text-sm font-semibold ${!categoryId ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700"}`} onClick={() => setCategoryId("")}>All categories</button>
          {allCategories.map((category) => <button type="button" key={category.id} className={`min-h-11 rounded-lg border px-3 text-left text-sm ${categoryId === category.id ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700"}`} onClick={() => setCategoryId(category.id)}>{category.labelEn}<span className="ml-1" lang="kn">· {category.labelKn}</span></button>)}
        </div>
        <DevotionalFilters categories={allCategories} categoryId={categoryId} status={status} search={search} onCategoryChange={setCategoryId} onStatusChange={setStatus} onSearchChange={setSearch} />
        {loadingEntries && <div className="rounded-xl bg-white p-6 text-gray-600 shadow-sm" role="status">Loading devotional entries…</div>}
        {!loadingEntries && authProblem && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert"><p>{authProblem}</p><button type="button" className="mt-3 min-h-11 rounded-lg bg-red-700 px-4 font-semibold text-white" onClick={() => setRetryKey((value) => value + 1)}>Retry</button></div>}
        {!loadingEntries && !authProblem && entries.length === 0 && <div className="rounded-xl bg-white p-8 text-center text-gray-600 shadow-sm">{noResultsMessage}</div>}
        {!loadingEntries && !authProblem && entries.length > 0 && <DevotionalList entries={entries} categoryLabel={categoryLabel} user={user} />}
        {!loadingEntries && !authProblem && (cursorStack.length > 1 || nextCursor) && <div className="flex items-center justify-between rounded-xl bg-white p-4 shadow-sm"><button type="button" className="min-h-11 rounded-lg border border-gray-300 px-4 font-semibold disabled:opacity-50" disabled={cursorStack.length === 1} onClick={() => setCursorStack(cursorStack.slice(0, -1))}>Previous</button><span className="text-sm text-gray-600">Page {pageNumber}</span><button type="button" className="min-h-11 rounded-lg bg-gray-900 px-4 font-semibold text-white disabled:opacity-50" disabled={!nextCursor} onClick={() => setCursorStack([...cursorStack, nextCursor])}>Next</button></div>}
      </>}
    </section>
  );
}
