"use client";

import { ArrowDown, ArrowUp, Plus, Rows3, Text, Trash2 } from "lucide-react";
import { parseMoulidPaste, parseMoulidText, serializeMoulidBlocks } from "@/lib/devotionalStructure";

const labels = {
  en: { active: "Structured Moulid editor active", paste: "Paste or edit original Moulid text", hint: "Word tables and tab-separated pairs are detected. Paragraphs stay full width; no AI rewrites this text.", sections: "Editable reader layout", preview: "Live reader preview", prose: "Prose paragraph", baith: "Paired Baith verses", toProse: "Change to prose", toBaith: "Change to verses", chorus: "Chorus row", left: "Left verse", right: "Right verse", addRow: "Add verse pair", addProse: "Add prose", addBaith: "Add verse section", remove: "Remove", moveUp: "Move up", moveDown: "Move down", empty: "Paste content or add a prose/verse block to begin." },
  kn: { active: "ರಚನೆಯ ಮೌಲಿದ್ ಸಂಪಾದಕ ಸಕ್ರಿಯವಾಗಿದೆ", paste: "ಮೌಲಿದ್ ಮೂಲ ಪಠ್ಯವನ್ನು ಅಂಟಿಸಿ ಅಥವಾ ತಿದ್ದಿ", hint: "Word ಕೋಷ್ಟಕಗಳು ಮತ್ತು ಟ್ಯಾಬ್ ಜೋಡಿಗಳನ್ನು ಗುರುತಿಸಲಾಗುತ್ತದೆ. ಪ್ಯಾರಾಗ್ರಾಫ್‌ಗಳು ಪೂರ್ಣ ಅಗಲದಲ್ಲಿರುತ್ತವೆ; AI ಪಠ್ಯವನ್ನು ಮರುಬರೆಯುವುದಿಲ್ಲ.", sections: "ತಿದ್ದುಪಡಿ ಮಾಡಬಹುದಾದ ಓದು ವಿನ್ಯಾಸ", preview: "ನೇರ ಓದು ಪೂರ್ವವೀಕ್ಷಣೆ", prose: "ಗದ್ಯ ಪ್ಯಾರಾಗ್ರಾಫ್", baith: "ಜೋಡಿ ಬೈತ್ ಸಾಲುಗಳು", toProse: "ಗದ್ಯವಾಗಿ ಬದಲಿಸಿ", toBaith: "ಪದ್ಯವಾಗಿ ಬದಲಿಸಿ", chorus: "ಕೋರಸ್ ಸಾಲು", left: "ಎಡ ಸಾಲು", right: "ಬಲ ಸಾಲು", addRow: "ಪದ್ಯ ಜೋಡಿ ಸೇರಿಸಿ", addProse: "ಗದ್ಯ ಸೇರಿಸಿ", addBaith: "ಪದ್ಯ ವಿಭಾಗ ಸೇರಿಸಿ", remove: "ತೆಗೆದುಹಾಕಿ", moveUp: "ಮೇಲಕ್ಕೆ", moveDown: "ಕೆಳಕ್ಕೆ", empty: "ಪ್ರಾರಂಭಿಸಲು ಪಠ್ಯ ಅಂಟಿಸಿ ಅಥವಾ ಗದ್ಯ/ಪದ್ಯ ವಿಭಾಗ ಸೇರಿಸಿ." },
};

function blankVerse() { return { left: "", right: "", chorus: false }; }

export default function MoulidStructuredEditor({ textArabic, moulidBlocks, onTextArabicChange, onMoulidBlocksChange, language = "en", mobile = false }) {
  const t = labels[language] || labels.en;
  const blocks = Array.isArray(moulidBlocks) && moulidBlocks.length
    ? moulidBlocks
    : parseMoulidText(textArabic || "");
  const field = `w-full rounded-xl border border-[var(--mobile-border,#CBD5E1)] bg-[var(--mobile-surface,#fff)] px-3 py-2.5 text-[var(--mobile-text,#142C54)] outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${mobile ? "text-base" : "text-sm"}`;

  function setBlocks(next) {
    onMoulidBlocksChange(next);
    onTextArabicChange(serializeMoulidBlocks(next));
  }
  function patchBlock(index, patch) {
    setBlocks(blocks.map((block, current) => current === index ? { ...block, ...patch } : block));
  }
  function patchRow(blockIndex, rowIndex, patch) {
    const block = blocks[blockIndex];
    patchBlock(blockIndex, { rows: block.rows.map((row, current) => current === rowIndex ? { ...row, ...patch } : row) });
  }
  function moveBlock(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    setBlocks(next);
  }
  function paste(event) {
    const html = event.clipboardData?.getData("text/html") || "";
    if (!/<table[\s>]/i.test(html)) return;
    event.preventDefault();
    const text = event.clipboardData?.getData("text/plain") || "";
    onTextArabicChange(text);
    onMoulidBlocksChange(parseMoulidPaste({ text, html }));
  }
  function updateSource(value) {
    onTextArabicChange(value);
    onMoulidBlocksChange(parseMoulidText(value));
  }

  return <section className={`space-y-4 ${mobile ? "text-[var(--mobile-text)]" : "text-slate-900"}`}>
    <div data-testid="moulid-structured-editor" className="rounded-xl border-2 border-emerald-500 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100">{t.active}</div>
    <label className="block text-sm font-semibold">{t.paste}<textarea dir="rtl" lang="ar" spellCheck="false" rows={7} value={textArabic || ""} onPaste={paste} onChange={(event) => updateSource(event.target.value)} className={`${field} mt-1 min-h-40 resize-y font-serif text-xl leading-9`} /></label>
    <p className="-mt-2 text-xs text-slate-500">{t.hint}</p>
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{t.sections}</h3><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setBlocks([...blocks, { type: "prose", text: "" }])} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold"><Text size={15} />{t.addProse}</button><button type="button" onClick={() => setBlocks([...blocks, { type: "baith", rows: [blankVerse()] }])} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold"><Rows3 size={15} />{t.addBaith}</button></div></div>
      {blocks.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-sm text-slate-500">{t.empty}</p>}
      <ol className="space-y-3">{blocks.map((block, blockIndex) => <li key={`block-${blockIndex}`} className="rounded-xl border border-slate-200 bg-white p-3">
        {(block.chapterNumber != null || block.chapterHeadingEn || block.chapterHeadingKn || block.chapterSourceHeading) && <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2"><p className="font-semibold">{block.chapterNumber != null ? `Chapter ${block.chapterNumber}${block.chapterHeadingEn || block.chapterHeadingKn || block.chapterSourceHeading ? " · " : ""}` : ""}{block.chapterHeadingEn || block.chapterHeadingKn || block.chapterSourceHeading || ""}</p>{block.chapterHeadingKn && block.chapterHeadingEn && <p lang="kn" className="text-sm">{block.chapterHeadingKn}</p>}{block.chapterSourceHeading && <p dir="rtl" lang="ar" className="text-right font-serif">{block.chapterSourceHeading}</p>}</div>}
        <div className="mb-3 flex flex-wrap items-center gap-2"><span className="min-w-0 flex-1 text-sm font-bold">{blockIndex + 1}. {block.type === "prose" ? t.prose : t.baith}</span><button type="button" aria-label={t.moveUp} disabled={blockIndex === 0} onClick={() => moveBlock(blockIndex, -1)} className="grid size-9 place-items-center rounded-lg border disabled:opacity-40"><ArrowUp size={15} /></button><button type="button" aria-label={t.moveDown} disabled={blockIndex === blocks.length - 1} onClick={() => moveBlock(blockIndex, 1)} className="grid size-9 place-items-center rounded-lg border disabled:opacity-40"><ArrowDown size={15} /></button><button type="button" onClick={() => patchBlock(blockIndex, block.type === "prose" ? { type: "baith", rows: parseMoulidText(block.text).flatMap((item) => item.type === "baith" ? item.rows : [{ left: item.text, right: "", chorus: false }]) } : { type: "prose", text: block.rows.map((row) => `${row.left}\t${row.right}`).join("\n") })} className="min-h-9 rounded-lg border px-2 text-xs font-semibold">{block.type === "prose" ? t.toBaith : t.toProse}</button><button type="button" aria-label={t.remove} onClick={() => setBlocks(blocks.filter((_, index) => index !== blockIndex))} className="grid size-9 place-items-center rounded-lg border border-red-200 text-red-700"><Trash2 size={15} /></button></div>
        {block.type === "prose" ? <><textarea dir="rtl" lang="ar" spellCheck="false" rows={3} className={`${field} font-serif text-xl leading-9`} value={block.text} onChange={(event) => patchBlock(blockIndex, { text: event.target.value })} />{block.rows?.map((row) => row.repeatCount ? <p key={row.sourceRowId} className="mt-1 text-xs text-slate-500">{row.repeatCount} repetitions · {row.quranRef || ""}</p> : null)}</> : <div className="space-y-2">{block.rows.map((row, rowIndex) => <div key={`row-${rowIndex}`} className={`rounded-xl border p-2 ${row.chorus ? "border-red-900 bg-[#9B1C1C] text-white" : "border-slate-200 bg-slate-50"}`}><div dir="rtl" className="grid grid-cols-2 gap-2"><label className="block min-w-0 text-xs font-semibold">{t.right}<textarea dir="rtl" lang="ar" spellCheck="false" rows={2} className={`${field} mt-1 resize-y font-serif text-lg leading-8 ${row.chorus ? "border-red-200 bg-white text-slate-950" : ""}`} value={row.right} onChange={(event) => patchRow(blockIndex, rowIndex, { right: event.target.value })} /></label><label className="block min-w-0 text-xs font-semibold">{t.left}<textarea dir="rtl" lang="ar" spellCheck="false" rows={2} className={`${field} mt-1 resize-y font-serif text-lg leading-8 ${row.chorus ? "border-red-200 bg-white text-slate-950" : ""}`} value={row.left} onChange={(event) => patchRow(blockIndex, rowIndex, { left: event.target.value })} /></label></div>{(row.repeatCount || row.quranRef) && <p className="mt-1 text-xs text-slate-500">{row.repeatCount ? `${row.repeatCount} repetitions` : ""}{row.quranRef ? ` · Quran ${row.quranRef}` : ""}</p>}<div className="mt-2 flex items-center justify-between"><label className="inline-flex min-h-9 items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={Boolean(row.chorus)} onChange={(event) => patchRow(blockIndex, rowIndex, { chorus: event.target.checked })} />{t.chorus}</label><button type="button" onClick={() => patchBlock(blockIndex, { rows: block.rows.filter((_, index) => index !== rowIndex) })} disabled={block.rows.length === 1} className="min-h-9 rounded-lg border border-current/20 px-2 text-xs font-semibold disabled:opacity-40">{t.remove}</button></div></div>)}<button type="button" onClick={() => patchBlock(blockIndex, { rows: [...block.rows, blankVerse()] })} className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold">+ {t.addRow}</button></div>}
      </li>)}</ol>
    </div>
    <div className="rounded-2xl border-2 border-blue-300 bg-white p-4" aria-live="polite"><h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-blue-900">{t.preview}</h3>{blocks.length ? <div className="space-y-5">{blocks.map((block, blockIndex) => block.type === "prose" ? <p key={`preview-prose-${blockIndex}`} dir="rtl" lang="ar" className="whitespace-pre-wrap text-right font-serif text-xl leading-10">{block.text || "…"}</p> : <div key={`preview-baith-${blockIndex}`} className="space-y-2">{block.rows.map((row, rowIndex) => <div key={`preview-row-${rowIndex}`} dir="rtl" className={`grid grid-cols-2 gap-3 rounded-lg px-3 py-2 text-right font-serif text-lg leading-9 ${row.chorus ? "bg-[#9B1C1C] text-white" : "bg-slate-50 text-slate-950"}`}><p className="whitespace-pre-wrap">{row.right || "…"}</p><p className="whitespace-pre-wrap">{row.left || "…"}</p></div>)}</div>)}</div> : <p className="text-sm text-slate-500">{t.empty}</p>}</div>
  </section>;
}
