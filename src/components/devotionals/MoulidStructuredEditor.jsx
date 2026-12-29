"use client";

import { ArrowDown, ArrowLeftRight, ArrowUp, Rows3, Text, Trash2 } from "lucide-react";
import RichTextEditor from "@/components/rich-text/RichTextEditor";
import MoulidBlocksContent from "@/components/devotionals/MoulidBlocksContent";
import { parseMoulidPaste, parseMoulidText, serializeMoulidBlocks } from "@/lib/devotionalStructure";
import { BAITH_BACKGROUND_PRESETS, DEFAULT_BAITH_BACKGROUND_COLOR, resolveBaithBackgroundColor } from "@/lib/moulidColors";
import { replaceRichDocumentText } from "@/lib/moulidText";

const labels = {
  en: { active: "Structured Moulid editor active", paste: "Paste or edit original Moulid text", hint: "Word tables and tab-separated pairs are detected. The first half is placed on the right and the second on the left. Paragraphs stay full width; no AI rewrites this text.", sections: "Editable reader layout", preview: "Live reader preview", prose: "Prose paragraph", heading: "Section heading", markHeading: "Toggle section heading", baith: "Paired Baith verses", toProse: "Change to prose", toBaith: "Change to verses", chorus: "Chorus row", left: "Left verse", right: "Right verse", backgroundRight: "Right background", backgroundLeft: "Left background", noColor: "No colour", swap: "Swap halves", addRow: "Add verse pair", addProse: "Add prose", addBaith: "Add verse section", remove: "Remove", moveUp: "Move up", moveDown: "Move down", empty: "Paste content or add a prose/verse block to begin." },
  kn: { active: "ರಚನೆಯ ಮೌಲಿದ್ ಸಂಪಾದಕ ಸಕ್ರಿಯವಾಗಿದೆ", paste: "ಮೌಲಿದ್ ಮೂಲ ಪಠ್ಯವನ್ನು ಅಂಟಿಸಿ ಅಥವಾ ತಿದ್ದಿ", hint: "Word ಕೋಷ್ಟಕಗಳು ಮತ್ತು ಟ್ಯಾಬ್ ಜೋಡಿಗಳನ್ನು ಗುರುತಿಸಲಾಗುತ್ತದೆ. ಮೊದಲ ಸಾಲು ಬಲಕ್ಕೆ, ಎರಡನೇ ಸಾಲು ಎಡಕ್ಕೆ ಬರುತ್ತದೆ. ಪ್ಯಾರಾಗ್ರಾಫ್‌ಗಳು ಪೂರ್ಣ ಅಗಲದಲ್ಲಿರುತ್ತವೆ; AI ಪಠ್ಯವನ್ನು ಮರುಬರೆಯುವುದಿಲ್ಲ.", sections: "ತಿದ್ದುಪಡಿ ಮಾಡಬಹುದಾದ ಓದು ವಿನ್ಯಾಸ", preview: "ನೇರ ಓದು ಪೂರ್ವವೀಕ್ಷಣೆ", prose: "ಗದ್ಯ ಪ್ಯಾರಾಗ್ರಾಫ್", heading: "ವಿಭಾಗದ ಶೀರ್ಷಿಕೆ", markHeading: "ವಿಭಾಗದ ಶೀರ್ಷಿಕೆಯಾಗಿ ಗುರುತಿಸಿ", baith: "ಜೋಡಿ ಬೈತ್ ಸಾಲುಗಳು", toProse: "ಗದ್ಯವಾಗಿ ಬದಲಿಸಿ", toBaith: "ಪದ್ಯವಾಗಿ ಬದಲಿಸಿ", chorus: "ಕೋರಸ್ ಸಾಲು", left: "ಎಡ ಸಾಲು", right: "ಬಲ ಸಾಲು", backgroundRight: "ಬಲ ಭಾಗದ ಹಿನ್ನೆಲೆ", backgroundLeft: "ಎಡ ಭಾಗದ ಹಿನ್ನೆಲೆ", noColor: "ಬಣ್ಣವಿಲ್ಲ", swap: "ಸಾಲುಗಳನ್ನು ಬದಲಿಸಿ", addRow: "ಪದ್ಯ ಜೋಡಿ ಸೇರಿಸಿ", addProse: "ಗದ್ಯ ಸೇರಿಸಿ", addBaith: "ಪದ್ಯ ವಿಭಾಗ ಸೇರಿಸಿ", remove: "ತೆಗೆದುಹಾಕಿ", moveUp: "ಮೇಲಕ್ಕೆ", moveDown: "ಕೆಳಕ್ಕೆ", empty: "ಪ್ರಾರಂಭಿಸಲು ಪಠ್ಯ ಅಂಟಿಸಿ ಅಥವಾ ಗದ್ಯ/ಪದ್ಯ ವಿಭಾಗ ಸೇರಿಸಿ." },
};

function blankVerse() { return { left: "", right: "", chorus: false }; }

function BackgroundControl({ label, resetLabel, value, defaultColor, onChange }) {
  const color = value ?? defaultColor;
  return <fieldset className="mt-2 flex min-h-8 flex-wrap items-center gap-1.5">
    <legend className="sr-only">{label}</legend>
    <button type="button" title={`${label}: ${resetLabel}`} aria-label={`${label}: ${resetLabel}`} aria-pressed={value == null && !defaultColor} onClick={() => onChange(null)} className={`relative size-6 rounded-full border border-slate-500/60 bg-white transition-shadow ${value == null && !defaultColor ? "ring-2 ring-slate-800 ring-offset-2" : "hover:ring-2 hover:ring-slate-500/60 hover:ring-offset-1"}`}><span className="absolute left-0.5 top-1/2 h-0.5 w-5 -rotate-45 bg-red-600" aria-hidden="true" /></button>
    {BAITH_BACKGROUND_PRESETS.map((preset) => <button key={preset.color} type="button" title={`${label}: ${preset.name}`} aria-label={`${label}: ${preset.name}`} aria-pressed={color === preset.color} onClick={() => onChange(preset.color)} className={`size-6 rounded-full border border-slate-500/50 transition-shadow ${color === preset.color ? "ring-2 ring-slate-800 ring-offset-2" : "hover:ring-2 hover:ring-slate-500/60 hover:ring-offset-1"}`} style={{ backgroundColor: preset.color }} />)}
  </fieldset>;
}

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
  function updateHalfText(blockIndex, rowIndex, side, value) {
    const row = blocks[blockIndex].rows[rowIndex];
    const richField = side === "right" ? "richTextRight" : "richTextLeft";
    patchRow(blockIndex, rowIndex, {
      [side]: value,
      ...(row[richField] ? { [richField]: replaceRichDocumentText(row[richField], value) } : {}),
    });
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
        <div className="mb-3 flex flex-wrap items-center gap-2"><span className="min-w-0 flex-1 text-sm font-bold">{blockIndex + 1}. {block.type === "prose" ? block.role === "heading" ? t.heading : t.prose : t.baith}</span><button type="button" aria-label={t.moveUp} disabled={blockIndex === 0} onClick={() => moveBlock(blockIndex, -1)} className="grid size-9 place-items-center rounded-lg border disabled:opacity-40"><ArrowUp size={15} /></button><button type="button" aria-label={t.moveDown} disabled={blockIndex === blocks.length - 1} onClick={() => moveBlock(blockIndex, 1)} className="grid size-9 place-items-center rounded-lg border disabled:opacity-40"><ArrowDown size={15} /></button>{block.type === "prose" && <button type="button" aria-label={t.markHeading} aria-pressed={block.role === "heading"} onClick={() => patchBlock(blockIndex, { role: block.role === "heading" ? undefined : "heading" })} className="min-h-9 rounded-lg border px-2 text-xs font-semibold">{t.markHeading}</button>}<button type="button" onClick={() => patchBlock(blockIndex, block.type === "prose" ? { type: "baith", rows: parseMoulidText(block.text).flatMap((item) => item.type === "baith" ? item.rows : [{ left: item.text, right: "", chorus: false }]) } : { type: "prose", text: block.rows.map((row) => `${row.right}\t${row.left}`).join("\n") })} className="min-h-9 rounded-lg border px-2 text-xs font-semibold">{block.type === "prose" ? t.toBaith : t.toProse}</button><button type="button" aria-label={t.remove} onClick={() => setBlocks(blocks.filter((_, index) => index !== blockIndex))} className="grid size-9 place-items-center rounded-lg border border-red-200 text-red-700"><Trash2 size={15} /></button></div>
        {block.type === "prose" ? <>{(block.rows || []).some((row) => row.arabic) ? (block.rows || []).map((row) => row.repeatCount ? <p key={row.sourceRowId} className="mt-1 text-xs text-slate-500">{row.repeatCount} repetitions · {row.quranRef || ""}</p> : null) : block.richText ? <RichTextEditor compact label={`${t.prose} ${blockIndex + 1}`} value={block.text} document={block.richText} defaultDirection="rtl" minHeight="min-h-24" onChange={(result) => patchBlock(blockIndex, { text: result.text, richText: result.document })} /> : <textarea dir="rtl" lang="ar" spellCheck="false" rows={3} className={`${field} font-serif text-xl leading-9`} value={block.text} onChange={(event) => patchBlock(blockIndex, { text: event.target.value, richText: undefined })} />}</> : <div className="space-y-2">{block.rows.map((row, rowIndex) => <div key={`row-${rowIndex}`} className={`rounded-xl border p-2 ${row.chorus ? "border-amber-400" : "border-slate-200"}`}>
          <div dir="rtl" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-lg p-2 text-slate-900" style={{ backgroundColor: resolveBaithBackgroundColor(row, "right") }}>
              <label className="block text-xs font-semibold">{t.right} {rowIndex + 1}<textarea dir="rtl" lang="ar" spellCheck="false" rows={3} value={row.right} onChange={(event) => updateHalfText(blockIndex, rowIndex, "right", event.target.value)} className={`${field} mt-1 font-serif text-xl leading-9`} /></label>
              <BackgroundControl label={t.backgroundRight} resetLabel={t.noColor} value={row.backgroundColorRight} defaultColor={row.chorus ? DEFAULT_BAITH_BACKGROUND_COLOR : undefined} onChange={(backgroundColorRight) => patchRow(blockIndex, rowIndex, { backgroundColorRight })} />
            </div>
            <div className="rounded-lg p-2 text-slate-900" style={{ backgroundColor: resolveBaithBackgroundColor(row, "left") }}>
              <label className="block text-xs font-semibold">{t.left} {rowIndex + 1}<textarea dir="rtl" lang="ar" spellCheck="false" rows={3} value={row.left} onChange={(event) => updateHalfText(blockIndex, rowIndex, "left", event.target.value)} className={`${field} mt-1 font-serif text-xl leading-9`} /></label>
              <BackgroundControl label={t.backgroundLeft} resetLabel={t.noColor} value={row.backgroundColorLeft} defaultColor={row.chorus ? DEFAULT_BAITH_BACKGROUND_COLOR : undefined} onChange={(backgroundColorLeft) => patchRow(blockIndex, rowIndex, { backgroundColorLeft })} />
            </div>
          </div>
          <button type="button" aria-label={`${t.swap} ${rowIndex + 1}`} onClick={() => patchRow(blockIndex, rowIndex, { left: row.right, right: row.left, richTextLeft: row.richTextRight, richTextRight: row.richTextLeft, backgroundColorLeft: row.backgroundColorRight, backgroundColorRight: row.backgroundColorLeft })} className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-current/20 px-2 text-xs font-semibold"><ArrowLeftRight size={14} />{t.swap}</button>
          {(row.repeatCount || row.quranRef) && <p className="mt-1 text-xs text-slate-500">{row.repeatCount ? `${row.repeatCount} repetitions` : ""}{row.quranRef ? ` · Quran ${row.quranRef}` : ""}</p>}
          <div className="mt-2 flex items-center justify-between"><label className="inline-flex min-h-9 items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={Boolean(row.chorus)} onChange={(event) => patchRow(blockIndex, rowIndex, { chorus: event.target.checked })} />{t.chorus}</label><button type="button" onClick={() => patchBlock(blockIndex, { rows: block.rows.filter((_, index) => index !== rowIndex) })} disabled={block.rows.length === 1} className="min-h-9 rounded-lg border border-current/20 px-2 text-xs font-semibold disabled:opacity-40">{t.remove}</button></div>
        </div>)}<button type="button" onClick={() => patchBlock(blockIndex, { rows: [...block.rows, blankVerse()] })} className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-semibold">+ {t.addRow}</button></div>}
      </li>)}</ol>
    </div>
    <div className="rounded-2xl border-2 border-blue-300 bg-white p-4 text-slate-950 dark:bg-slate-900 dark:text-slate-50" aria-live="polite"><h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-blue-900 dark:text-blue-200">{t.preview}</h3>{blocks.length ? <MoulidBlocksContent blocks={blocks} language={language} fontSize={26} /> : <p className="text-sm text-slate-500">{t.empty}</p>}</div>
  </section>;
}
