"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Check, ChevronDown,
  Heading2, Heading3, Highlighter, Italic, Languages, List, ListOrdered,
  Pilcrow, Redo2, RemoveFormatting, RotateCcw, Underline,
} from "lucide-react";
import { normalizeRichTextDocument, plainTextToRichTextDocument, prepareRichTextChange } from "@/lib/richText";
import { createRichTextEditorExtensions } from "@/lib/richTextEditorExtensions";
const SIZE_OPTIONS = ["16px", "18px", "20px", "24px", "28px", "32px", "40px"];
const HIGHLIGHT_DEFAULT = "#fff1a6";
const RICH_TEXT_EDITOR_EXTENSIONS = createRichTextEditorExtensions();

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

function hsvToHex(h, s, v) {
  const chroma = v * s;
  const section = h / 60;
  const x = chroma * (1 - Math.abs(section % 2 - 1));
  const [r, g, b] = section < 1 ? [chroma, x, 0] : section < 2 ? [x, chroma, 0] : section < 3 ? [0, chroma, x] : section < 4 ? [0, x, chroma] : section < 5 ? [x, 0, chroma] : [chroma, 0, x];
  const m = v - chroma;
  return `#${[r, g, b].map((part) => Math.round((part + m) * 255).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function hexToHue(hex, fallback = 215) {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "013783";
  const values = [0, 2, 4].map((offset) => Number.parseInt(clean.slice(offset, offset + 2), 16) / 255);
  const max = Math.max(...values); const min = Math.min(...values); const delta = max - min;
  if (delta === 0) return fallback;
  const [r, g, b] = values;
  return ((max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4) * 60 + 360) % 360;
}

function hexToSaturationValue(hex) {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "013783";
  const [r, g, b] = [0, 2, 4].map((offset) => Number.parseInt(clean.slice(offset, offset + 2), 16) / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const delta = max - min;
  return { saturation: max === 0 ? 0 : delta / max, value: max };
}

function ToolbarButton({ label, active = false, disabled = false, onClick, children, className = "" }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={active} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={onClick} className={`grid size-9 shrink-0 place-items-center rounded-lg text-[var(--rich-editor-text)] transition-colors hover:bg-[var(--rich-editor-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rich-editor-brand)] disabled:opacity-40 ${active ? "bg-[var(--rich-editor-selected)] text-[var(--rich-editor-brand)]" : ""} ${className}`}>{children}</button>;
}

function useDismissibleDetails(ref) {
  useEffect(() => {
    function dismiss(event) {
      const details = ref.current;
      if (!details?.open) return;
      if (event.type === "keydown" && event.key === "Escape") {
        details.open = false;
        details.querySelector("summary")?.focus();
      } else if (event.type === "pointerdown" && !details.contains(event.target)) {
        details.open = false;
      }
    }
    window.document.addEventListener("pointerdown", dismiss, true);
    window.document.addEventListener("keydown", dismiss, true);
    return () => {
      window.document.removeEventListener("pointerdown", dismiss, true);
      window.document.removeEventListener("keydown", dismiss, true);
    };
  }, [ref]);
}

function ColorPickerPopover({ label, icon, initialColor, defaultColor, onPick, onReset }) {
  const detailsRef = useRef(null);
  useDismissibleDetails(detailsRef);
  const [hue, setHue] = useState(() => hexToHue(initialColor));
  const [hex, setHex] = useState(initialColor);
  useEffect(() => { setHex(initialColor); setHue((current) => hexToHue(initialColor, current)); }, [initialColor]);
  const pickerPoint = hexToSaturationValue(hex);
  function pick(value) {
    if (!/^#[0-9a-f]{6}$/i.test(value)) return;
    const normalized = value.toUpperCase();
    setHex(normalized);
    setHue((current) => hexToHue(normalized, current));
    onPick(normalized);
  }
  function pickAt(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const saturation = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const value = 1 - clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
    pick(hsvToHex(hue, saturation, value));
  }

  return <details ref={detailsRef} className="relative">
    <summary title={label} aria-label={label} onMouseDown={(event) => event.preventDefault()} className="grid size-9 cursor-pointer list-none place-items-center rounded-lg text-[var(--rich-editor-text)] hover:bg-[var(--rich-editor-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rich-editor-brand)] [&::-webkit-details-marker]:hidden">{icon}</summary>
    <div className="absolute left-0 top-11 z-30 w-64 rounded-xl border border-[var(--rich-editor-border)] bg-[var(--rich-editor-surface)] p-3 text-[var(--rich-editor-text)] shadow-xl" role="group" aria-label={`${label} picker`}>
      <div className="relative h-36 touch-none cursor-crosshair overflow-hidden rounded-lg border border-black/10" style={{ backgroundColor: `hsl(${hue} 100% 50%)` }} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pickAt(event); }} onPointerMove={(event) => { if (event.buttons) pickAt(event); }} aria-label="Colour spectrum">
        <div className="absolute inset-0 bg-gradient-to-r from-white to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
        <span className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_#17212b]" style={{ left: `${pickerPoint.saturation * 100}%`, top: `${(1 - pickerPoint.value) * 100}%` }} />
      </div>
      <label className="mt-2 block text-[11px] font-semibold text-[var(--rich-editor-muted)]">Hue</label>
      <input aria-label={`${label} hue`} type="range" min="0" max="359" value={hue} onChange={(event) => { const nextHue = Number(event.target.value); setHue(nextHue); pick(hsvToHex(nextHue, 1, 1)); }} className="mt-1 h-3 w-full cursor-pointer appearance-none rounded-full" style={{ background: "linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)" }} />
      <div className="mt-3 flex items-center gap-2">
        <span className="size-9 shrink-0 rounded-md border border-[var(--rich-editor-border)]" style={{ backgroundColor: hex }} aria-label={`Current colour ${hex}`} />
        <label className="min-w-0 flex-1 text-[11px] font-semibold text-[var(--rich-editor-muted)]">HEX<input aria-label={`${label} HEX`} value={hex.replace("#", "")} maxLength={6} onChange={(event) => setHex(`#${event.target.value.replace(/[^0-9a-f]/gi, "").slice(0, 6)}`)} onBlur={() => { if (/^#[0-9a-f]{6}$/i.test(hex)) pick(hex); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (/^#[0-9a-f]{6}$/i.test(hex)) pick(hex); } }} className="mt-1 h-8 w-full rounded-md border border-[var(--rich-editor-border)] bg-[var(--rich-editor-input)] px-2 font-mono text-xs uppercase outline-none focus:ring-2 focus:ring-[var(--rich-editor-brand)]" /></label>
        <button type="button" title="Reset to default" aria-label={`${label}: reset to default`} onMouseDown={(event) => event.preventDefault()} onClick={onReset} className="grid size-9 shrink-0 place-items-center rounded-md border border-[var(--rich-editor-border)] hover:bg-[var(--rich-editor-hover)]"><RotateCcw size={15} /></button>
      </div>
      <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--rich-editor-muted)]"><span>Default</span><span className="font-mono">{defaultColor.toUpperCase()}</span></div>
    </div>
  </details>;
}

export default function RichTextEditor({ label, value = "", document = null, onChange, defaultDirection = "ltr", required = false, minHeight = "min-h-40", compact = false }) {
  const normalizedSourceDocument = useMemo(() => normalizeRichTextDocument(document), [document]);
  const incomingDocument = useMemo(() => normalizedSourceDocument
    || plainTextToRichTextDocument(value), [normalizedSourceDocument, value]);
  const unrecoverableEmptySource = Boolean(document && !normalizedSourceDocument && !value);
  const [themeColor, setThemeColor] = useState("#013783");
  const [documentError, setDocumentError] = useState("");
  const [normalizationNotice, setNormalizationNotice] = useState("");
  const lastEmittedDocument = useRef(null);
  const blockStyleRef = useRef(null);
  useDismissibleDetails(blockStyleRef);
  const editor = useEditor({
    extensions: RICH_TEXT_EDITOR_EXTENSIONS,
    content: incomingDocument,
    immediatelyRender: false,
    editorProps: { attributes: {
      class: `al-rich-text-content ${minHeight} w-full px-3 py-3 text-base leading-7 outline-none`,
      dir: defaultDirection,
      lang: defaultDirection === "rtl" ? "ar" : undefined,
      "aria-label": label,
    } },
    onUpdate: ({ editor: current }) => {
      const nextDocument = current.getJSON();
      const change = prepareRichTextChange(nextDocument);
      if (!change.valid) {
        setDocumentError(`This edit could not be saved: ${change.errors.join(", ")}. Existing content was kept.`);
        return;
      }
      setDocumentError("");
      setNormalizationNotice(JSON.stringify(change.document) === JSON.stringify(nextDocument)
        ? "" : "Unsupported formatting was removed; text was preserved.");
      lastEmittedDocument.current = JSON.stringify(nextDocument);
      onChange?.({ document: change.document, text: change.text });
    },
  });

  useEffect(() => {
    const root = editor?.view?.dom;
    if (!root || typeof window === "undefined") return undefined;
    const update = () => {
      const value = window.getComputedStyle(root).getPropertyValue("--rich-editor-brand").trim();
      if (/^#[0-9a-f]{6}$/i.test(value)) setThemeColor(value.toUpperCase());
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(window.document.documentElement, { attributes: true, attributeFilter: ["data-mobile-theme", "data-mobile-color-theme"] });
    return () => observer.disconnect();
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    const incomingKey = JSON.stringify(incomingDocument);
    const currentKey = JSON.stringify(editor.getJSON());
    if (currentKey === incomingKey) {
      if (lastEmittedDocument.current === incomingKey) lastEmittedDocument.current = null;
      return;
    }
    if (incomingKey === lastEmittedDocument.current) return;
    // Only external changes should replace the document. A local transaction
    // must never be replayed as setContent, since that resets selection/history.
    lastEmittedDocument.current = null;
    editor.commands.setContent(incomingDocument, { emitUpdate: false });
  }, [editor, incomingDocument]);

  const sourceDocumentKey = document ? JSON.stringify(document) : "";
  const normalizedDocumentKey = JSON.stringify(incomingDocument);
  const needsInitialNormalization = Boolean(sourceDocumentKey && sourceDocumentKey !== normalizedDocumentKey);
  const normalizedCallbackKey = useRef("");
  useEffect(() => {
    if (!editor || !needsInitialNormalization) return;
    if (unrecoverableEmptySource) {
      setDocumentError("This saved rich-text content cannot be normalized safely. Existing content was kept.");
      return;
    }
    const key = `${sourceDocumentKey}:${normalizedDocumentKey}`;
    if (normalizedCallbackKey.current === key) return;
    normalizedCallbackKey.current = key;
    setNormalizationNotice("Unsupported formatting was removed; text was preserved.");
    // Initial rendering is not an editorial change. Keep the caller's saved
    // baseline intact; normalized content is emitted after an actual edit or
    // accepted by the server's normal save normalization.
  }, [editor, incomingDocument, needsInitialNormalization, normalizedDocumentKey, onChange, sourceDocumentKey, unrecoverableEmptySource]);

  if (!editor) return <label className="block text-sm font-medium text-gray-700">{label}<div aria-busy="true" className={`mt-1 ${minHeight} animate-pulse rounded-lg border border-gray-300 bg-slate-50`} /></label>;
  const currentBlock = editor.isActive("heading") ? "heading" : "paragraph";
  const currentDirection = editor.getAttributes(currentBlock).direction || defaultDirection;
  const currentColor = editor.getAttributes("textStyle").color || themeColor;
  const currentHighlight = editor.getAttributes("highlight").color || HIGHLIGHT_DEFAULT;
  function direction() {
    editor.chain().focus().updateAttributes(currentBlock, { direction: currentDirection === "rtl" ? "ltr" : "rtl" }).run();
  }
  const paragraphStyle = editor.isActive("heading", { level: 2 }) ? "heading2" : editor.isActive("heading", { level: 3 }) ? "heading3" : "paragraph";
  function setBlockStyle(style) {
    const chain = editor.chain().focus();
    if (style === "paragraph") chain.setParagraph().run();
    else chain.toggleHeading({ level: style === "heading2" ? 2 : 3 }).run();
  }
  const size = editor.getAttributes("textStyle").fontSize || "20px";

  return <fieldset className="al-rich-text-editor min-w-0" aria-label={label}>
    <legend className="mb-1 text-sm font-medium text-[var(--rich-editor-text)]">{label}{required ? " *" : ""}</legend>
    <div className="overflow-visible rounded-xl border border-[var(--rich-editor-border)] bg-[var(--rich-editor-surface)] text-[var(--rich-editor-text)] shadow-sm">
      <div className={`flex flex-wrap items-center gap-0.5 rounded-t-xl border-b border-[var(--rich-editor-border)] bg-[var(--rich-editor-toolbar)] p-1.5 ${compact ? "gap-0" : ""}`} role="toolbar" aria-label={`${label} formatting`}>
        <details ref={blockStyleRef} className="relative">
          <summary title="Paragraph style" aria-label="Paragraph style" onMouseDown={(event) => event.preventDefault()} className="flex h-9 min-w-24 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-2 text-xs font-semibold hover:bg-[var(--rich-editor-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rich-editor-brand)] [&::-webkit-details-marker]:hidden"><span className="flex items-center gap-1.5">{paragraphStyle === "heading2" ? <Heading2 size={16} /> : paragraphStyle === "heading3" ? <Heading3 size={16} /> : <Pilcrow size={16} />}{paragraphStyle === "heading2" ? "Heading 2" : paragraphStyle === "heading3" ? "Heading 3" : "Paragraph"}</span><ChevronDown size={14} /></summary>
          <div className="absolute left-0 top-10 z-30 min-w-40 rounded-lg border border-[var(--rich-editor-border)] bg-[var(--rich-editor-surface)] p-1 shadow-lg">
            {[{ id: "paragraph", label: "Paragraph", Icon: Pilcrow }, { id: "heading2", label: "Heading 2", Icon: Heading2 }, { id: "heading3", label: "Heading 3", Icon: Heading3 }].map(({ id, label: itemLabel, Icon }) => <button key={id} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => setBlockStyle(id)} className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-xs hover:bg-[var(--rich-editor-hover)]"><Icon size={16} />{itemLabel}{paragraphStyle === id && <Check size={14} className="ml-auto" />}</button>)}
          </div>
        </details>
        <span className="mx-1 h-6 w-px bg-[var(--rich-editor-border)]" />
        <ToolbarButton label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={17} /></ToolbarButton>
        <ToolbarButton label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={17} /></ToolbarButton>
        <ToolbarButton label="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><Underline size={17} /></ToolbarButton>
        <label title="Font size" className="flex h-9 items-center rounded-lg px-1.5 text-[11px] text-[var(--rich-editor-text)]"><select aria-label="Font size" value={SIZE_OPTIONS.includes(size) ? size : "20px"} onMouseDown={(event) => event.stopPropagation()} onChange={(event) => editor.chain().focus().setFontSize(event.target.value).run()} className="h-8 max-w-16 rounded-md border border-[var(--rich-editor-border)] bg-[var(--rich-editor-input)] px-1 text-xs outline-none focus:ring-2 focus:ring-[var(--rich-editor-brand)]">{SIZE_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
        <span className="mx-1 h-6 w-px bg-[var(--rich-editor-border)]" />
        <ColorPickerPopover label="Text colour" icon={<span className="relative grid size-5 place-items-center"><span className="text-sm font-bold">A</span><span className="absolute bottom-0 h-1 w-4 rounded-full" style={{ backgroundColor: currentColor }} /></span>} initialColor={currentColor} defaultColor={themeColor} onPick={(color) => editor.chain().setColor(color).run()} onReset={() => editor.chain().unsetColor().run()} />
        <ColorPickerPopover label="Highlight colour" icon={<Highlighter size={17} />} initialColor={currentHighlight} defaultColor={HIGHLIGHT_DEFAULT} onPick={(color) => editor.chain().setHighlight({ color }).run()} onReset={() => editor.chain().unsetHighlight().run()} />
        <span className="mx-1 h-6 w-px bg-[var(--rich-editor-border)]" />
        <div className="flex items-center rounded-lg border border-[var(--rich-editor-border)] bg-[var(--rich-editor-surface)] p-0.5" role="group" aria-label="Text alignment">
          {[{ label: "Align left", value: "left", Icon: AlignLeft }, { label: "Align center", value: "center", Icon: AlignCenter }, { label: "Align right", value: "right", Icon: AlignRight }, { label: "Justify", value: "justify", Icon: AlignJustify }].map(({ label: itemLabel, value, Icon }) => <ToolbarButton key={value} label={itemLabel} className="size-8 rounded-md" active={editor.isActive({ textAlign: value })} onClick={() => editor.chain().focus().setTextAlign(value).run()}><Icon size={15} /></ToolbarButton>)}
        </div>
        <ToolbarButton label={`Set ${currentDirection === "rtl" ? "left-to-right" : "right-to-left"} direction`} active={Boolean(editor.getAttributes(currentBlock).direction)} onClick={direction}><Languages size={17} /></ToolbarButton>
        <ToolbarButton label="Bulleted list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={17} /></ToolbarButton>
        <ToolbarButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={17} /></ToolbarButton>
        <span className="mx-1 h-6 w-px bg-[var(--rich-editor-border)]" />
        <ToolbarButton label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><RotateCcw size={16} /></ToolbarButton>
        <ToolbarButton label="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><Redo2 size={16} /></ToolbarButton>
        <ToolbarButton label="Clear formatting" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}><RemoveFormatting size={17} /></ToolbarButton>
      </div>
      <EditorContent editor={editor} />
    </div>
    {documentError && <p role="alert" className="mt-2 text-sm text-red-700">{documentError}</p>}
    {normalizationNotice && <p role="status" className="mt-2 text-sm text-[var(--rich-editor-muted)]">{normalizationNotice}</p>}
  </fieldset>;
}
