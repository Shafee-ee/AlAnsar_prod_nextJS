"use client";

import { useEffect, useMemo } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import { Color, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { plainTextToRichTextDocument, richTextDocumentToPlainText, validateRichTextDocument } from "@/lib/richText";

const TextDirection = Extension.create({
  name: "textDirection",
  addGlobalAttributes() {
    return [{
      types: ["paragraph", "heading"],
      attributes: {
        direction: {
          default: null,
          parseHTML: (element) => element.getAttribute("dir"),
          renderHTML: (attributes) => attributes.direction ? { dir: attributes.direction } : {},
        },
      },
    }];
  },
});

const EXTENSIONS = [
  StarterKit.configure({ heading: { levels: [2, 3] } }),
  Highlight.configure({ multicolor: true }),
  TextStyle,
  Color,
  FontSize,
  TextAlign.configure({ types: ["paragraph", "heading"], alignments: ["left", "center", "right", "justify"] }),
  TextDirection,
];

const SIZE_OPTIONS = ["16px", "20px", "24px", "28px", "32px", "40px"];
const COLOR_OPTIONS = ["#202124", "#8b1e1e", "#155e75", "#166534", "#6b21a8"];
const HIGHLIGHT_OPTIONS = ["#fff1a6", "#c8f2d1", "#cce8ff", "#ffd8d8"];

function ToolbarButton({ label, active = false, disabled = false, onClick, children }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={active} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={onClick} className={`min-h-9 min-w-9 rounded-md border px-2 text-sm font-semibold disabled:opacity-40 ${active ? "border-blue-700 bg-blue-50 text-blue-800" : "border-slate-300 bg-white text-slate-800"}`}>{children}</button>;
}

export default function RichTextEditor({ label, value = "", document = null, onChange, defaultDirection = "ltr", required = false, minHeight = "min-h-40" }) {
  const incomingDocument = useMemo(() => validateRichTextDocument(document).valid
    ? document : plainTextToRichTextDocument(value), [document, value]);
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: incomingDocument,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: `al-rich-text-content ${minHeight} w-full px-3 py-3 text-base leading-7 outline-none`,
        dir: defaultDirection,
        lang: defaultDirection === "rtl" ? "ar" : undefined,
        "aria-label": label,
      },
    },
    onUpdate: ({ editor: current }) => {
      const nextDocument = current.getJSON();
      onChange?.({ document: nextDocument, text: richTextDocumentToPlainText(nextDocument) });
    },
  });

  useEffect(() => {
    if (!editor) return;
    const current = editor.getJSON();
    if (JSON.stringify(current) !== JSON.stringify(incomingDocument)) editor.commands.setContent(incomingDocument, { emitUpdate: false });
  }, [editor, incomingDocument]);

  if (!editor) return <label className="block text-sm font-medium text-gray-700">{label}<div aria-busy="true" className={`mt-1 ${minHeight} animate-pulse rounded-lg border border-gray-300 bg-slate-50`} /></label>;
  const currentBlock = editor.isActive("heading") ? "heading" : "paragraph";
  function direction(directionValue) {
    editor.chain().focus().updateAttributes(currentBlock, { direction: directionValue }).run();
  }
  function color(value) { editor.chain().focus().setColor(value).run(); }
  function highlight(value) { editor.chain().focus().setHighlight({ color: value }).run(); }

  return <fieldset className="min-w-0" aria-label={label}>
    <legend className="mb-1 text-sm font-medium text-gray-700">{label}{required ? " *" : ""}</legend>
    <div className="overflow-hidden rounded-lg border border-gray-300 bg-white">
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 p-2" role="toolbar" aria-label={`${label} formatting`}>
        <ToolbarButton label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>B</ToolbarButton>
        <ToolbarButton label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><em>I</em></ToolbarButton>
        <ToolbarButton label="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></ToolbarButton>
        <ToolbarButton label="Subheading 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</ToolbarButton>
        <ToolbarButton label="Subheading 3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>H3</ToolbarButton>
        <ToolbarButton label="Bulleted list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>• List</ToolbarButton>
        <ToolbarButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>1. List</ToolbarButton>
        <label title="Font size" className="flex min-h-9 items-center rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700">Size<select aria-label="Font size" value={editor.getAttributes("textStyle").fontSize || "20px"} onChange={(event) => editor.chain().focus().setFontSize(event.target.value).run()} className="ml-1 max-w-16 bg-transparent text-xs">{SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
        <label title="Text colour" className="flex min-h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700">Text<input aria-label="Text colour" type="color" onChange={(event) => color(event.target.value)} className="size-6 cursor-pointer border-0 bg-transparent p-0" /><span className="sr-only">Preset colours</span></label>
        <div className="flex items-center gap-0.5" aria-label="Text colour presets">{COLOR_OPTIONS.map((value) => <button key={value} type="button" aria-label={`Set text colour ${value}`} title={`Text ${value}`} onMouseDown={(event) => event.preventDefault()} onClick={() => color(value)} className="size-6 rounded border border-slate-300" style={{ backgroundColor: value }} />)}</div>
        <div className="flex items-center gap-0.5" aria-label="Highlight presets">{HIGHLIGHT_OPTIONS.map((value) => <button key={value} type="button" aria-label={`Highlight ${value}`} title={`Highlight ${value}`} onMouseDown={(event) => event.preventDefault()} onClick={() => highlight(value)} className="size-6 rounded border border-slate-300" style={{ backgroundColor: value }} />)}</div>
        <ToolbarButton label="Clear highlighting" onClick={() => editor.chain().focus().unsetHighlight().run()}>No mark</ToolbarButton>
        <ToolbarButton label="Align left" active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()}>←</ToolbarButton>
        <ToolbarButton label="Align center" active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()}>↔</ToolbarButton>
        <ToolbarButton label="Align right" active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()}>→</ToolbarButton>
        <ToolbarButton label="Justify" active={editor.isActive({ textAlign: "justify" })} onClick={() => editor.chain().focus().setTextAlign("justify").run()}>≋</ToolbarButton>
        <ToolbarButton label="Left-to-right" active={editor.getAttributes(currentBlock).direction === "ltr" || !editor.getAttributes(currentBlock).direction && defaultDirection === "ltr"} onClick={() => direction("ltr")}>LTR</ToolbarButton>
        <ToolbarButton label="Right-to-left" active={editor.getAttributes(currentBlock).direction === "rtl" || !editor.getAttributes(currentBlock).direction && defaultDirection === "rtl"} onClick={() => direction("rtl")}>RTL</ToolbarButton>
        <ToolbarButton label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}>↶</ToolbarButton>
        <ToolbarButton label="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}>↷</ToolbarButton>
        <ToolbarButton label="Clear formatting" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}>Clear formatting</ToolbarButton>
      </div>
      <EditorContent editor={editor} />
    </div>
  </fieldset>;
}
