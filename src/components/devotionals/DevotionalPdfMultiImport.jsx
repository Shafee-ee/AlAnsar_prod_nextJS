"use client";

import { useEffect, useRef, useState } from "react";
import { validateDevotionalPdfMultiEntries } from "@/lib/devotionalPdfMultiSave";

const newEntry = (pageNumber, region) => ({
  itemId: `pdf-item-${crypto.randomUUID()}`,
  contentId: `dv_${crypto.randomUUID()}`,
  pageNumber,
  region,
  headingEn: "",
  headingKn: "",
  categoryId: "",
  topicId: "",
  textArabic: "",
  imageUrl: "",
  confidence: null,
  status: "working",
  suggestionStatus: "waiting",
  suggestionError: "",
  textArabicEdited: false,
  headingEnEdited: false,
  headingKnEdited: false,
  categoryIdEdited: false,
  topicIdEdited: false,
  error: "",
});

function normalizeHeading(value) {
  return String(value || "").trim().normalize("NFKC").toLocaleLowerCase("en-US");
}

export default function DevotionalPdfMultiImport({ pdfDocument, categories, topics, existingEntries, recognizeRegion, suggestHeadings, onSave }) {
  const [entries, setEntries] = useState([]);
  const [commonCategoryId, setCommonCategoryId] = useState("");
  const [commonTopicId, setCommonTopicId] = useState("");
  const [drag, setDrag] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [results, setResults] = useState(null);
  const [renderError, setRenderError] = useState("");
  const canvasRefs = useRef(new Map());
  const dragRef = useRef(null);
  const imageUrlsRef = useRef(new Set());
  const manualArabicEditsRef = useRef(new Map());
  const entryRefs = useRef(new Map());

  useEffect(() => () => { imageUrlsRef.current.forEach((url) => URL.revokeObjectURL(url)); }, []);

  useEffect(() => {
    let active = true;
    const renderTasks = [];
    async function renderPages() {
      if (!pdfDocument) return;
      for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
        if (!active) return;
        const canvas = canvasRefs.current.get(pageNumber);
        if (!canvas) continue;
        try {
          const page = await pdfDocument.getPage(pageNumber);
          if (!active) return;
          const viewport = page.getViewport({ scale: 1.25 });
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const task = page.render({ canvasContext: canvas.getContext("2d"), viewport });
          renderTasks.push(task);
          await task.promise;
        } catch (caught) {
          if (active) {
            console.error(`[Devotional PDF multi-entry] page ${pageNumber} preview render failed`, caught, { name: caught?.name, message: caught?.message, stack: caught?.stack });
            setRenderError(`Page ${pageNumber} preview render failed: ${caught?.message || String(caught)}`);
          }
          return;
        }
      }
    }
    void renderPages();
    return () => { active = false; renderTasks.forEach((task) => task.cancel()); };
  }, [pdfDocument]);

  useEffect(() => {
    if (!commonCategoryId && categories.length) setCommonCategoryId(categories[0].id);
  }, [categories, commonCategoryId]);

  async function sourceContextFor(pageNumber) {
    try {
      const page = await pdfDocument.getPage(pageNumber);
      const content = await page.getTextContent();
      return (content.items || []).map((item) => item?.str || "").filter(Boolean).join(" ").slice(0, 3000);
    } catch (error) {
      console.warn(`[Devotional PDF multi-entry] page ${pageNumber} context extraction failed`, error);
      return "";
    }
  }

  async function requestSuggestions(entry, textArabic) {
    setEntries((current) => current.map((item) => item.itemId === entry.itemId ? { ...item, suggestionStatus: "working", suggestionError: "" } : item));
    try {
      const suggestions = await suggestHeadings({ textArabic, sourceContext: await sourceContextFor(entry.pageNumber) });
      setEntries((current) => current.map((item) => item.itemId !== entry.itemId ? item : {
        ...item,
        headingEn: item.headingEnEdited ? item.headingEn : (suggestions.headingEn || ""),
        headingKn: item.headingKnEdited ? item.headingKn : (suggestions.headingKn || ""),
        categoryId: item.categoryIdEdited ? item.categoryId : (suggestions.categoryId || ""),
        topicId: item.topicIdEdited ? item.topicId : (suggestions.topicId || ""),
        suggestionStatus: "done",
        suggestionError: "",
      }));
    } catch (error) {
      setEntries((current) => current.map((item) => item.itemId === entry.itemId ? { ...item, suggestionStatus: "error", suggestionError: error?.message || "Heading suggestions failed." } : item));
    }
  }

  async function extract(pageNumber, region, existingItemId = null) {
    const entry = existingItemId
      ? entries.find((item) => item.itemId === existingItemId)
      : newEntry(pageNumber, region);
    if (!entry) return;
    if (existingItemId) setEntries((current) => current.map((item) => item.itemId === existingItemId ? { ...item, status: "working", error: "" } : item));
    else setEntries((current) => [...current, entry]);
    setReviewed(false);
    setResults(null);
    try {
      const page = await pdfDocument.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 2.25 });
      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = Math.ceil(viewport.width);
      pageCanvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: pageCanvas.getContext("2d"), viewport }).promise;
      const x = Math.floor(region.x * pageCanvas.width);
      const y = Math.floor(region.y * pageCanvas.height);
      const width = Math.max(1, Math.floor(region.width * pageCanvas.width));
      const height = Math.max(1, Math.floor(region.height * pageCanvas.height));
      const crop = document.createElement("canvas");
      crop.width = width;
      crop.height = height;
      crop.getContext("2d").drawImage(pageCanvas, x, y, width, height, 0, 0, width, height);
      const recognized = await recognizeRegion(crop);
      if (recognized.imageUrl) imageUrlsRef.current.add(recognized.imageUrl);
      const recognizedText = String(recognized.text || "").trim();
      const textArabic = manualArabicEditsRef.current.has(entry.itemId) ? manualArabicEditsRef.current.get(entry.itemId) : recognizedText;
      setEntries((current) => current.map((item) => item.itemId === entry.itemId
        ? { ...item, textArabic, imageUrl: recognized.imageUrl || item.imageUrl, confidence: recognized.confidence, status: "done", error: "" }
        : item));
      await requestSuggestions(entry, textArabic);
    } catch (error) {
      console.error(`[Devotional PDF multi-entry] page ${pageNumber} selected-region OCR failed`, error, { name: error?.name, message: error?.message, stack: error?.stack });
      setEntries((current) => current.map((item) => item.itemId === entry.itemId
        ? { ...item, status: "error", error: error?.message || "Region OCR failed." }
        : item));
    }
  }

  function beginSelection(event, pageNumber) {
    if (busy) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const start = { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height };
    const selection = { pageNumber, start, current: start };
    dragRef.current = selection;
    setDrag(selection);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveSelection(event) {
    if (!dragRef.current) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const current = dragRef.current;
    const next = { ...current, current: { x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)), y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) } };
    dragRef.current = next;
    setDrag(next);
  }

  function endSelection() {
    const selection = dragRef.current;
    if (!selection) return;
    const x = Math.min(selection.start.x, selection.current.x);
    const y = Math.min(selection.start.y, selection.current.y);
    const region = { x, y, width: Math.abs(selection.current.x - selection.start.x), height: Math.abs(selection.current.y - selection.start.y) };
    dragRef.current = null;
    setDrag(null);
    if (region.width < 0.015 || region.height < 0.01) return;
    void extract(selection.pageNumber, region);
  }

  function patchEntry(itemId, patch) {
    if (Object.hasOwn(patch, "textArabic")) manualArabicEditsRef.current.set(itemId, patch.textArabic);
    setEntries((current) => current.map((entry) => entry.itemId === itemId
      ? {
        ...entry,
        ...patch,
        ...(Object.hasOwn(patch, "textArabic") ? { textArabicEdited: true, status: patch.textArabic.trim() ? "done" : entry.status, error: "" } : {}),
        ...(Object.hasOwn(patch, "headingEn") ? { headingEnEdited: true } : {}),
        ...(Object.hasOwn(patch, "headingKn") ? { headingKnEdited: true } : {}),
        ...(Object.hasOwn(patch, "categoryId") ? { categoryIdEdited: true } : {}),
        ...(Object.hasOwn(patch, "topicId") ? { topicIdEdited: true } : {}),
      }
      : entry));
    setReviewed(false);
    setResults(null);
  }

  function applyCommon() {
    setEntries((current) => current.map((entry) => entry.saved ? entry : ({ ...entry, categoryId: commonCategoryId, topicId: commonTopicId, categoryIdEdited: true, topicIdEdited: true })));
    setReviewed(false);
  }

  async function saveAll() {
    if (busy || !reviewed) return;
    const submissionValidation = validateDevotionalPdfMultiEntries(entries);
    if (!submissionValidation.valid) {
      const firstIssue = submissionValidation.issues[0];
      if (firstIssue) focusEntry(firstIssue.itemId);
      return;
    }
    setBusy(true);
    setResults(null);
    try {
      const response = await onSave(entries);
      const savedIds = new Set((response.saved || []).map((item) => item.itemId));
      setEntries((current) => current.map((entry) => savedIds.has(entry.itemId) ? { ...entry, saved: true } : entry));
      setResults(response);
    } catch (error) {
      const stage = error?.stage || "draft";
      setResults({ stage, failed: entries.filter((entry) => !entry.saved).map((entry) => ({ itemId: entry.itemId, headingEn: entry.headingEn, message: error?.message || "Could not save this entry." })) });
    } finally { setBusy(false); }
  }

  function focusEntry(itemId) {
    const article = entryRefs.current.get(itemId);
    article?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    article?.querySelector?.('[aria-invalid="true"]')?.focus?.({ preventScroll: true });
  }

  const duplicateSet = (field) => new Set(entries.filter((entry) => entry[field].trim() && existingEntries.some((existing) => existing.status !== "archived" && existing.categoryId === entry.categoryId && normalizeHeading(existing[field]) === normalizeHeading(entry[field]))).map((entry) => entry.itemId));
  const duplicateEnglish = duplicateSet("headingEn");
  const duplicateKannada = duplicateSet("headingKn");
  const validation = validateDevotionalPdfMultiEntries(entries);
  const issueFor = (itemId, field) => validation.issues.find((issue) => issue.itemId === itemId)?.missingFields.find((missing) => missing.field === field);

  return <div className="space-y-4">
    <p className="text-sm text-slate-700">Drag over one Arabic passage on a page to OCR that region. Make another selection for each supplication; selections can come from the same page.</p>
    {renderError && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{renderError}</p>}
    <div className="grid gap-3 xl:grid-cols-3">
      {Array.from({ length: pdfDocument?.numPages || 0 }, (_, index) => {
        const pageNumber = index + 1;
        const selected = entries.filter((entry) => entry.pageNumber === pageNumber);
        const visibleDrag = drag?.pageNumber === pageNumber ? drag : null;
        const bounds = visibleDrag && { left: Math.min(visibleDrag.start.x, visibleDrag.current.x) * 100, top: Math.min(visibleDrag.start.y, visibleDrag.current.y) * 100, width: Math.abs(visibleDrag.current.x - visibleDrag.start.x) * 100, height: Math.abs(visibleDrag.current.y - visibleDrag.start.y) * 100 };
        return <div key={pageNumber} className={`space-y-2 rounded-lg border bg-white p-2 ${busy ? "opacity-60" : ""}`}><strong className="text-sm">Page {pageNumber} · {selected.length} selections</strong><div className={`relative touch-none select-none ${busy ? "pointer-events-none" : ""}`}><canvas ref={(node) => { if (node) canvasRefs.current.set(pageNumber, node); else canvasRefs.current.delete(pageNumber); }} className="block h-auto w-full" onPointerDown={(event) => beginSelection(event, pageNumber)} onPointerMove={moveSelection} onPointerUp={endSelection} />{bounds && <div className="pointer-events-none absolute border-2 border-indigo-600 bg-indigo-300/20" style={{ left: `${bounds.left}%`, top: `${bounds.top}%`, width: `${bounds.width}%`, height: `${bounds.height}%` }} />}{selected.map((entry, index) => <div key={entry.itemId} className="pointer-events-none absolute border-2 border-emerald-600 bg-emerald-300/10" style={{ left: `${entry.region.x * 100}%`, top: `${entry.region.y * 100}%`, width: `${entry.region.width * 100}%`, height: `${entry.region.height * 100}%` }}><span className="absolute -top-5 left-0 rounded bg-emerald-700 px-1 text-xs text-white">{index + 1}</span></div>)}</div></div>;
      })}
    </div>
    {entries.length > 0 && <div className="space-y-3 border-t pt-4">
      <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Gemini receives only each selected image crop for Arabic transcription. Heading suggestions are a separate request using the extracted Arabic and, when available, selectable text from that PDF page. Review and correct every suggestion before saving.</p>
      <div className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-3"><label className="text-sm font-semibold">Apply category to all<select className="mt-1 block min-h-10 rounded border px-2" value={commonCategoryId} onChange={(event) => { setCommonCategoryId(event.target.value); setCommonTopicId(""); }}>{categories.map((item) => <option key={item.id} value={item.id}>{item.labelEn} · {item.labelKn}</option>)}</select></label><label className="text-sm font-semibold">Topic for all<select className="mt-1 block min-h-10 rounded border px-2" value={commonTopicId} onChange={(event) => setCommonTopicId(event.target.value)}><option value="">No topic</option>{topics.filter((topic) => topic.categoryId === commonCategoryId && topic.active !== false).map((topic) => <option key={topic.topicId} value={topic.topicId}>{topic.labelEn} · {topic.labelKn}</option>)}</select></label><button type="button" className="min-h-10 rounded bg-slate-800 px-3 text-sm font-semibold text-white" onClick={applyCommon}>Apply to all</button></div>
      {validation.issues.length > 0 && <div className="space-y-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900" role="alert" aria-live="polite"><p className="font-semibold">Complete the required fields before saving:</p><ul className="list-disc space-y-1 pl-5">{validation.issues.map((issue) => <li key={issue.itemId}><button type="button" className="font-semibold underline" onClick={() => focusEntry(issue.itemId)}>Entry {entries.findIndex((entry) => entry.itemId === issue.itemId) + 1} · PDF page {issue.pageNumber}</button>: {issue.missingFields.map((field) => field.label).join(", ")}</li>)}</ul></div>}
      {entries.map((entry, index) => {
        const arabicIssue = issueFor(entry.itemId, "textArabic");
        const statusIssue = issueFor(entry.itemId, "status");
        const englishIssue = issueFor(entry.itemId, "headingEn");
        const kannadaIssue = issueFor(entry.itemId, "headingKn");
        const categoryIssue = issueFor(entry.itemId, "categoryId");
        return <article key={entry.itemId} ref={(node) => { if (node) entryRefs.current.set(entry.itemId, node); else entryRefs.current.delete(entry.itemId); }} tabIndex={-1} className={`space-y-3 rounded-xl border bg-white p-4 outline-none ${[arabicIssue, statusIssue, englishIssue, kannadaIssue, categoryIssue].some(Boolean) ? "border-red-400 ring-1 ring-red-200" : ""}`}>
        <div className="flex items-center justify-between"><h3 className="font-bold">Entry {index + 1} · PDF page {entry.pageNumber}{entry.confidence != null && <span className="ml-2 text-xs font-normal text-slate-500">OCR {Math.round(entry.confidence)}%</span>}{entry.saved && <span className="ml-2 text-xs font-semibold text-emerald-700">Saved draft</span>}</h3>{!entry.saved && <button type="button" disabled={busy} className="text-sm font-semibold text-red-700 disabled:opacity-50" onClick={() => { manualArabicEditsRef.current.delete(entry.itemId); setEntries((current) => current.filter((item) => item.itemId !== entry.itemId)); setReviewed(false); }}>Remove</button>}</div>
        {statusIssue && <p className="text-sm font-semibold text-red-800" role="alert">{statusIssue.label} is required before this entry can be saved.</p>}
        {entry.status === "working" ? <p role="status" className="text-sm text-slate-600">Running Arabic transcription on selected region…</p> : entry.status === "error" ? <div role="alert" className="text-sm text-red-700">{entry.error} <button type="button" className="underline" onClick={() => void extract(entry.pageNumber, entry.region, entry.itemId)}>Retry transcription</button></div> : null}
        {entry.status === "done" && entry.confidence != null && entry.confidence < 65 && <p className="rounded bg-amber-50 p-2 text-sm text-amber-900">OCR confidence is low. Compare and correct this text against the PDF.</p>}
        {entry.textArabicEdited && entry.status === "working" && <p className="text-xs text-slate-600">Your manual Arabic corrections will be kept when retry finishes.</p>}
        <div className="grid items-start gap-3 lg:grid-cols-2"><div className="rounded-lg border bg-slate-50 p-2"><p className="mb-1 text-xs font-semibold text-slate-600">Selected original image</p>{entry.imageUrl ? <img src={entry.imageUrl} alt={`Selected Arabic image from PDF page ${entry.pageNumber}`} className="max-h-64 w-full object-contain" /> : <p className="text-sm text-slate-500">The selected crop preview appears after transcription starts.</p>}</div><label className="block text-sm font-semibold">Extracted Arabic<textarea aria-invalid={Boolean(arabicIssue)} disabled={entry.saved || busy} dir="rtl" lang="ar" spellCheck="false" className={`mt-1 min-h-36 w-full rounded border px-3 py-2 text-right font-serif text-lg leading-8 disabled:bg-slate-100 ${arabicIssue ? "border-red-500" : ""}`} value={entry.textArabic} onChange={(event) => patchEntry(entry.itemId, { textArabic: event.target.value })} /></label></div>
        <div className="flex flex-wrap items-center gap-2 text-sm">{entry.suggestionStatus === "working" && <span role="status" className="text-slate-600">Suggesting bilingual headings…</span>}{entry.suggestionStatus === "done" && <span className="text-emerald-700">Heading suggestions ready for review.</span>}{entry.suggestionStatus === "error" && <span role="alert" className="text-red-700">{entry.suggestionError}</span>}{entry.status === "done" && <button type="button" disabled={entry.saved} className="min-h-9 rounded border border-indigo-300 px-3 font-semibold text-indigo-800 disabled:opacity-50" onClick={() => void requestSuggestions(entry, entry.textArabic)}>Suggest headings again</button>}{entry.status === "working" && <span className="text-xs text-slate-600">Your manual heading changes are kept during retries.</span>}</div>
        <div className="grid gap-3 md:grid-cols-2"><label className="text-sm font-semibold">English heading<input aria-invalid={Boolean(englishIssue)} disabled={entry.saved || busy} className={`mt-1 min-h-10 w-full rounded border px-3 disabled:bg-slate-100 ${englishIssue ? "border-red-500" : ""}`} value={entry.headingEn} onChange={(event) => patchEntry(entry.itemId, { headingEn: event.target.value })} />{englishIssue && <span className="text-xs font-semibold text-red-800">Required</span>}</label><label className="text-sm font-semibold">Kannada heading<input aria-invalid={Boolean(kannadaIssue)} disabled={entry.saved || busy} lang="kn" className={`mt-1 min-h-10 w-full rounded border px-3 disabled:bg-slate-100 ${kannadaIssue ? "border-red-500" : ""}`} value={entry.headingKn} onChange={(event) => patchEntry(entry.itemId, { headingKn: event.target.value })} />{kannadaIssue && <span className="text-xs font-semibold text-red-800">Required</span>}</label><label className="text-sm font-semibold">Category<select aria-invalid={Boolean(categoryIssue)} disabled={entry.saved || busy} className={`mt-1 min-h-10 w-full rounded border px-3 disabled:bg-slate-100 ${categoryIssue ? "border-red-500" : ""}`} value={entry.categoryId} onChange={(event) => patchEntry(entry.itemId, { categoryId: event.target.value, topicId: "" })}><option value="">Select category</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.labelEn} · {item.labelKn}</option>)}</select>{categoryIssue && <span className="text-xs font-semibold text-red-800">Required</span>}</label><label className="text-sm font-semibold">Topic<select disabled={entry.saved || busy} className="mt-1 min-h-10 w-full rounded border px-3 disabled:bg-slate-100" value={entry.topicId} onChange={(event) => patchEntry(entry.itemId, { topicId: event.target.value })}><option value="">No topic</option>{topics.filter((topic) => topic.categoryId === entry.categoryId && topic.active !== false).map((topic) => <option key={topic.topicId} value={topic.topicId}>{topic.labelEn} · {topic.labelKn}</option>)}</select></label></div>
        {(duplicateEnglish.has(entry.itemId) || duplicateKannada.has(entry.itemId)) && <p className="rounded bg-amber-50 p-2 text-sm text-amber-900">Possible duplicate in the existing library: {[duplicateEnglish.has(entry.itemId) && "English heading", duplicateKannada.has(entry.itemId) && "Kannada heading"].filter(Boolean).join(" and ")}.</p>}
      </article>;
      })}
      <label className="flex items-start gap-2 text-sm font-semibold"><input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} />I reviewed every selection and heading against the original PDF.</label>
      <button type="button" disabled={!validation.valid || !reviewed || busy} onClick={() => void saveAll()} className="min-h-11 rounded-lg bg-indigo-700 px-4 font-semibold text-white disabled:opacity-50">{busy ? "Saving drafts…" : "Save entries as drafts"}</button>
      {!reviewed && entries.length > 0 && <p className="text-sm text-slate-700">Review every selection and heading, then check the box to enable saving.</p>}
      {results && <div className="space-y-1 rounded-lg border bg-slate-50 p-3 text-sm" role="status">{results.stage === "upload" && <p className="font-semibold text-red-800">The original PDF could not be uploaded, so no draft requests were sent. Your selections and edits are preserved.</p>}<p>Saved: {results.saved?.length || 0} · Failed: {results.failed?.length || 0}</p>{results.saved?.map((item) => <p key={item.itemId} className="text-emerald-800">Saved: {item.headingEn || "Untitled entry"}</p>)}{results.failed?.map((item) => <p key={item.itemId} className="text-red-800">Failed: {item.headingEn || "Untitled entry"} — {item.message}</p>)}</div>}
    </div>}
  </div>;
}
