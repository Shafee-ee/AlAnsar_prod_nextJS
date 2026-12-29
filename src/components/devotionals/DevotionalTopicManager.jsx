"use client";

import { useCallback, useEffect, useState } from "react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { DEVOTIONAL_CATEGORIES, canonicalDevotionalCategoryId } from "@/lib/devotionalCategories";
import { topicEditTarget } from "@/lib/devotionalTopicEdit";

const blank = (categoryId = DEVOTIONAL_CATEGORIES[0].id) => ({ topicId: "", categoryId, labelEn: "", labelKn: "", displayOrder: 1 });
const messageOf = (body, fallback) => body?.error?.message || fallback;

function nextTopicId(label, topics) {
  const base = label.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "topic";
  let candidate = base;
  let suffix = 2;
  while (topics.some((topic) => topic.topicId === candidate)) candidate = `${base}-${suffix++}`;
  return candidate;
}

function nextOrder(categoryId, topics) {
  return Math.max(0, ...topics.filter((topic) => canonicalDevotionalCategoryId(topic.categoryId) === canonicalDevotionalCategoryId(categoryId)).map((topic) => Number(topic.displayOrder) || 0)) + 1;
}

export default function DevotionalTopicManager({ user }) {
  const [topics, setTopics] = useState([]);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const load = useCallback(async () => {
    const response = await authenticatedFetch("/api/admin/devotionals/topics", {}, user);
    const body = await response.json();
    if (!response.ok) throw new Error(messageOf(body, "Topics could not be loaded."));
    setTopics(body.topics || []);
  }, [user]);

  useEffect(() => { void load().catch((error) => setFeedback({ error: true, message: error.message })); }, [load]);

  function reflectTopic(topic) {
    setTopics((current) => [...current.filter((item) => item.topicId !== topic.topicId), topic]
      .sort((left, right) => left.categoryId.localeCompare(right.categoryId) || left.displayOrder - right.displayOrder));
  }

  async function save(event) {
    event.preventDefault();
    if (!form || busy) return;
    setBusy(true);
    setFeedback(null);
    const editTarget = topicEditTarget(form);
    const editing = Boolean(editTarget);
    const topicId = editTarget?.topicId || nextTopicId(form.labelEn, topics);
    const displayOrder = editing ? form.displayOrder : nextOrder(form.categoryId, topics);
    const topic = { ...form, topicId, displayOrder, labelEn: form.labelEn.trim(), labelKn: form.labelKn.trim(), active: true };
    try {
      const response = await authenticatedFetch(editing ? `/api/admin/devotionals/topics/${encodeURIComponent(topicId)}` : "/api/admin/devotionals/topics", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...topic, expectedTopicRevision: editTarget?.expectedTopicRevision, operationId: `topic-${crypto.randomUUID()}` }),
      }, user);
      const body = await response.json();
      if (!response.ok) {
        const savedRevision = body?.error?.details?.topicRevision;
        if (Number.isSafeInteger(savedRevision)) {
          reflectTopic({ ...topic, topicRevision: savedRevision, pendingPublication: true });
          setForm(null);
        }
        throw new Error(messageOf(body, "Topic could not be saved."));
      }
      const revision = body.topicRevision || body.topic?.topicRevision || (form.topicRevision || 1);
      reflectTopic({ ...topic, topicRevision: revision, publishedTopicRevision: revision, pendingPublication: false });
      setForm(null);
      setFeedback({ message: "Topic saved." });
    } catch (error) {
      setFeedback({ error: true, message: error.message || "Topic could not be saved." });
    } finally { setBusy(false); }
  }

  async function retryTopicPublication(topic) {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const response = await authenticatedFetch(`/api/admin/devotionals/topics/${encodeURIComponent(topic.topicId)}/publication`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topicRevision: topic.topicRevision, operationId: `topic-retry-${crypto.randomUUID()}` }),
      }, user);
      const body = await response.json();
      if (!response.ok) throw new Error(messageOf(body, "Topic publication failed."));
      reflectTopic({ ...topic, publishedTopicRevision: body.topicRevision || topic.topicRevision, pendingPublication: false });
      setFeedback({ message: "Topic saved." });
    } catch (error) {
      setFeedback({ error: true, message: error.message || "Topic publication failed. Retry when ready." });
    } finally { setBusy(false); }
  }

  async function remove(topic) {
    if (!window.confirm(`Delete “${topic.labelEn}”?`) || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      let response = await authenticatedFetch(`/api/admin/devotionals/topics/${encodeURIComponent(topic.topicId)}`, {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operationId: `topic-delete-${crypto.randomUUID()}` }),
      }, user);
      let body = await response.json();
      if (response.status === 409 && body?.error?.code === "TOPIC_HAS_ENTRIES" && window.confirm(body.error.message)) {
        response = await authenticatedFetch(`/api/admin/devotionals/topics/${encodeURIComponent(topic.topicId)}`, {
          method: "DELETE", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmEntries: true, operationId: `topic-delete-${crypto.randomUUID()}` }),
        }, user);
        body = await response.json();
      }
      if (!response.ok) {
        const savedRevision = body?.error?.details?.topicRevision;
        if (Number.isSafeInteger(savedRevision)) reflectTopic({ ...topic, topicRevision: savedRevision, active: false, pendingPublication: true });
        throw new Error(messageOf(body, "Topic could not be deleted."));
      }
      setTopics((current) => current.filter((item) => item.topicId !== topic.topicId));
      setFeedback({ message: "Topic removed." });
    } catch (error) {
      setFeedback({ error: true, message: error.message || "Topic could not be deleted." });
    } finally { setBusy(false); }
  }

  const activeTopics = topics.filter((topic) => topic.active !== false || topic.pendingPublication);
  return <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Topics</h2><button type="button" onClick={() => setForm(blank())} className="min-h-10 rounded-lg bg-gray-900 px-4 text-sm font-semibold text-white">Add topic</button></div>
    {feedback && <p role={feedback.error ? "alert" : "status"} className={`mt-3 rounded-lg p-3 text-sm ${feedback.error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-900"}`}>{feedback.message}</p>}
    {form && <form onSubmit={save} className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-2">
      {!form.topicId && <label className="text-sm font-medium">Category<select className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3" value={form.categoryId} onChange={(event) => setForm((current) => ({ ...current, categoryId: event.target.value }))}>{DEVOTIONAL_CATEGORIES.map((item) => <option value={item.id} key={item.id}>{item.labelEn}</option>)}</select></label>}
      <label className="text-sm font-medium">English heading<input autoFocus className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3" value={form.labelEn} onChange={(event) => setForm((current) => ({ ...current, labelEn: event.target.value }))} required /></label>
      <label className="text-sm font-medium">Kannada heading<input lang="kn" className="mt-1 min-h-11 w-full rounded-lg border bg-white px-3" value={form.labelKn} onChange={(event) => setForm((current) => ({ ...current, labelKn: event.target.value }))} required /></label>
      <div className="flex gap-2 md:col-span-2"><button disabled={busy} className="min-h-10 rounded-lg bg-gray-900 px-4 font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save"}</button><button type="button" disabled={busy} className="min-h-10 rounded-lg border px-4" onClick={() => setForm(null)}>Cancel</button></div>
    </form>}
    <ul className="mt-4 divide-y border-y">{activeTopics.map((topic) => <li key={topic.topicId} className="flex items-center gap-3 py-3"><span className="min-w-0 flex-1"><strong>{topic.labelEn}</strong> · <span lang="kn">{topic.labelKn}</span><small className="block text-gray-500">{DEVOTIONAL_CATEGORIES.find((item) => item.id === canonicalDevotionalCategoryId(topic.categoryId))?.labelEn}</small></span>{topic.pendingPublication && <button type="button" disabled={busy} className="min-h-10 rounded-lg border border-amber-500 px-3 text-sm font-semibold" onClick={() => void retryTopicPublication(topic)}>Retry</button>}{topic.active !== false && <><button type="button" className="min-h-10 rounded-lg border px-3" onClick={() => setForm({ ...topic })}>Edit</button><button type="button" className="min-h-10 rounded-lg border border-red-300 px-3 text-red-800" disabled={busy} onClick={() => void remove(topic)}>Delete</button></>}</li>)}</ul>
  </section>;
}
