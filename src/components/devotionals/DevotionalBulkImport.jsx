"use client";

import { useState } from "react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { ConfirmationDialog } from "@/components/hijri-admin/controls";

function message(body, fallback) {
  return body?.error?.message || body?.message || fallback;
}

function isExact(row) {
  return ["exact", "workbook_exact"].includes(row.duplicate?.kind);
}

function isPotential(row) {
  return ["potential", "workbook_potential"].includes(row.duplicate?.kind);
}

export default function DevotionalBulkImport({ user, onImported }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [potentialAcknowledged, setPotentialAcknowledged] = useState(new Set());
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [confirming, setConfirming] = useState(false);

  const selectedRows = [...selected].sort((a, b) => a - b);
  const selectedPotentialRows = selectedRows.filter((rowNumber) => potentialAcknowledged.has(rowNumber));

  function chooseFile(event) {
    const next = event.target.files?.[0] || null;
    setFile(next);
    setPreview(null);
    setResult(null);
    setError(null);
    setSelected(new Set());
    setPotentialAcknowledged(new Set());
  }

  async function downloadTemplate() {
    setBusy("download");
    setError(null);
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/import/template", {}, user);
      if (!response.ok) throw new Error(message(await response.json().catch(() => ({})), "Unable to download the template."));
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "SC-002-devotional-content-template.xlsx";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(downloadError.message || "Unable to download the template.");
    } finally {
      setBusy(null);
    }
  }

  async function previewFile() {
    if (!file) return;
    setBusy("preview");
    setError(null);
    setResult(null);
    const form = new FormData();
    form.set("action", "preview");
    form.set("file", file);
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/import", { method: "POST", body: form }, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(message(body, "Unable to validate the workbook."));
      setPreview(body);
      const defaultRows = (body.rows || []).filter((row) => !row.errors?.length && !isExact(row) && !isPotential(row)).map((row) => row.rowNumber);
      setSelected(new Set(defaultRows));
      setPotentialAcknowledged(new Set());
    } catch (previewError) {
      setError(previewError.message || "Unable to validate the workbook.");
    } finally {
      setBusy(null);
    }
  }

  function toggleRow(row) {
    if (row.errors?.length || isExact(row)) return;
    const next = new Set(selected);
    if (next.has(row.rowNumber)) next.delete(row.rowNumber);
    else next.add(row.rowNumber);
    setSelected(next);
  }

  function togglePotential(row) {
    const next = new Set(potentialAcknowledged);
    if (next.has(row.rowNumber)) next.delete(row.rowNumber);
    else next.add(row.rowNumber);
    setPotentialAcknowledged(next);
  }

  async function commitImport() {
    if (!file || !selectedRows.length) return;
    setConfirming(false);
    setBusy("commit");
    setError(null);
    const form = new FormData();
    form.set("action", "commit");
    form.set("file", file);
    form.set("importId", `imp_${crypto.randomUUID()}`);
    form.set("selectedRows", JSON.stringify(selectedRows));
    form.set("allowPotentialRows", JSON.stringify(selectedPotentialRows));
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/import", { method: "POST", body: form }, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(message(body, "The devotional import failed."));
      setResult(body);
      setPreview(null);
      setSelected(new Set());
      setPotentialAcknowledged(new Set());
      setFile(null);
      onImported?.();
    } catch (commitError) {
      setError(commitError.message || "The devotional import failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="rounded-xl bg-white p-5 shadow-sm" aria-labelledby="bulk-import-heading">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="bulk-import-heading" className="text-xl font-semibold text-gray-900">Bulk upload</h2>
          <p className="mt-1 max-w-3xl text-sm text-gray-600">Upload prepared entries for validation. Accepted rows become drafts only; nothing is approved or published automatically.</p>
        </div>
        <button type="button" className="min-h-11 rounded-lg border border-gray-300 px-4 font-semibold text-gray-800 disabled:opacity-60" onClick={downloadTemplate} disabled={busy !== null}>{busy === "download" ? "Preparing…" : "Download Excel template"}</button>
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="block min-w-64 flex-1 text-sm font-semibold text-gray-700">Completed .xlsx workbook
          <input className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 p-2 font-normal" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={chooseFile} disabled={busy !== null} />
        </label>
        <button type="button" className="min-h-11 rounded-lg bg-gray-900 px-4 font-semibold text-white disabled:opacity-60" onClick={previewFile} disabled={!file || busy !== null}>{busy === "preview" ? "Validating…" : "Validate and preview"}</button>
      </div>
      {busy === "preview" && <p className="mt-3 text-sm text-blue-800" role="status">Reading workbook, validating rows and checking existing content…</p>}
      {busy === "commit" && <p className="mt-3 text-sm text-blue-800" role="status">Importing selected drafts. Please keep this page open…</p>}
      {error && <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</div>}
      {result && <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">Imported {result.created} draft{result.created === 1 ? "" : "s"}. {result.alreadyImported ? `${result.alreadyImported} row${result.alreadyImported === 1 ? " was" : "s were"} already safely recorded.` : ""}</div>}
      {preview && <div className="mt-5 space-y-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{preview.summary?.total || 0} rows found · {preview.summary?.valid || 0} valid · {preview.summary?.invalid || 0} invalid · {preview.summary?.duplicates || 0} duplicate review item{preview.summary?.duplicates === 1 ? "" : "s"}. Unchecked rows will be excluded.</div>
        {preview.errors?.length > 0 && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><p className="font-semibold">Workbook errors</p>{preview.errors.map((item, index) => <p key={`${item.field}-${index}`}>{item.message}</p>)}</div>}
        <div className="space-y-3">
          {(preview.rows || []).map((row) => {
            const blocked = row.errors?.length > 0 || isExact(row);
            const chosen = selected.has(row.rowNumber);
            return <article key={row.rowNumber} className={`rounded-lg border p-4 ${blocked ? "border-red-200 bg-red-50" : row.duplicate ? "border-amber-200 bg-amber-50" : "border-slate-200"}`}>
              <div className="flex flex-wrap items-start gap-3">
                <input className="mt-1 h-5 w-5" type="checkbox" checked={chosen} disabled={blocked} onChange={() => toggleRow(row)} aria-label={`Include workbook row ${row.rowNumber}`} />
                <div className="min-w-0 flex-1"><p className="font-semibold text-gray-900">Row {row.rowNumber}: {row.values?.headingEn || "Missing English heading"}</p><p className="text-sm text-gray-700" lang="kn">{row.values?.headingKn || "Missing Kannada heading"} · {row.values?.categoryId || "No category"} · order {row.values?.displayOrder || "—"}</p><p className="mt-2 max-h-24 overflow-auto whitespace-pre-wrap rounded bg-white/70 p-2 text-right text-sm" dir="rtl" lang="ar">{row.values?.textArabic || "Missing Arabic text"}</p></div>
              </div>
              {row.errors?.length > 0 && <div className="mt-3 space-y-1 text-sm text-red-800">{row.errors.map((item, index) => <p key={`${item.field}-${index}`}>{item.message}</p>)}</div>}
              {row.duplicate && <div className="mt-3 text-sm text-amber-900"><p className="font-semibold">{row.duplicate.kind === "exact" || row.duplicate.kind === "workbook_exact" ? "Blocked exact duplicate" : "Potential duplicate"}</p><p>{row.duplicate.message}</p>{isPotential(row) && <label className="mt-2 flex items-center gap-2 font-semibold"><input type="checkbox" checked={potentialAcknowledged.has(row.rowNumber)} onChange={() => togglePotential(row)} disabled={!chosen} /> I reviewed this match and intentionally want a new draft</label>}</div>}
            </article>;
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-sm text-gray-700">{selectedRows.length} row{selectedRows.length === 1 ? "" : "s"} selected</p><button type="button" className="min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-60" disabled={!selectedRows.length || busy !== null || selectedRows.some((row) => isPotential(preview.rows.find((item) => item.rowNumber === row)) && !potentialAcknowledged.has(row))} onClick={() => setConfirming(true)}>Confirm import as drafts</button></div>
      </div>}
      {confirming && <ConfirmationDialog question={{ title: "Confirm devotional import", message: `Create ${selectedRows.length} selected row${selectedRows.length === 1 ? "" : "s"} as new draft entries? Existing content will not be overwritten, and no entry will be approved or published.`, confirmLabel: "Import drafts" }} onCancel={() => setConfirming(false)} onConfirm={commitImport} confirmDisabled={busy !== null} />}
    </section>
  );
}
