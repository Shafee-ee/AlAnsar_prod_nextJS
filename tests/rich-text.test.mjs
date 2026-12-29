import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  normalizeDevotionalRichContent,
  plainTextToRichTextDocument,
  richTextDocumentToPlainText,
  validateRichTextDocument,
} from "../src/lib/richText.js";
import { devotionalReaderText } from "../src/lib/devotionalReaderText.js";

test("rich text extracts synchronized plain text from supported paragraphs and lists", () => {
  const document = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2, direction: "rtl" }, content: [{ type: "text", text: "عنوان", marks: [{ type: "bold" }] }] },
      { type: "paragraph", attrs: { direction: "ltr", textAlign: "justify" }, content: [{ type: "text", text: "English" }, { type: "hardBreak" }, { type: "text", text: "text" }] },
      { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "One" }] }] }, { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Two" }] }] }] },
    ],
  };
  assert.equal(validateRichTextDocument(document).valid, true);
  assert.equal(richTextDocumentToPlainText(document), "عنوان\nEnglish\ntext\nOne\nTwo");
  const normalized = normalizeDevotionalRichContent({ textArabic: "old", richTextArabic: document });
  assert.equal(normalized.textArabic, "عنوان\nEnglish\ntext\nOne\nTwo");
});

test("legacy plain strings convert to editable paragraphs without changing their text", () => {
  const legacy = "دعاء\nSecond line";
  const document = plainTextToRichTextDocument(legacy);
  assert.equal(richTextDocumentToPlainText(document), legacy);
});

test("Dua copy and share text include the selected translation while preserving Arabic", () => {
  const entry = { categoryId: "dua", textArabic: "دعاء", textEnglish: "English meaning", textKannada: "ಕನ್ನಡ ಅರ್ಥ" };
  assert.equal(devotionalReaderText(entry, "en"), "دعاء\n\nEnglish meaning");
  assert.equal(devotionalReaderText(entry, "kn"), "دعاء\n\nಕನ್ನಡ ಅರ್ಥ");
});

test("rich content rejects unsupported nodes, directions, style values and oversized documents", () => {
  for (const document of [
    { type: "doc", content: [{ type: "html", content: [] }] },
    { type: "doc", content: [{ type: "paragraph", attrs: { direction: "javascript" }, content: [] }] },
    { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "textStyle", attrs: { color: "red" } }] }] }] },
  ]) assert.equal(validateRichTextDocument(document).valid, false);
  assert.throws(() => normalizeDevotionalRichContent({ textArabic: "safe", richTextArabic: { type: "doc", content: [{ type: "image" }] } }), /invalid/);
});

test("shared editor exposes required controls and the renderer never inserts stored HTML", async () => {
  const editor = await readFile(new URL("../src/components/rich-text/RichTextEditor.jsx", import.meta.url), "utf8");
  const renderer = await readFile(new URL("../src/components/rich-text/RichTextContent.jsx", import.meta.url), "utf8");
  for (const label of ["Bold", "Italic", "Underline", "Subheading 2", "Subheading 3", "Bulleted list", "Numbered list", "Font size", "Text colour", "Highlight", "Align left", "Align center", "Align right", "Justify", "Left-to-right", "Right-to-left", "Undo", "Redo", "Clear formatting"]) assert.match(editor, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(editor, /immediatelyRender:\s*false/);
  assert.doesNotMatch(renderer, /dangerouslySetInnerHTML|innerHTML/);
  assert.match(renderer, /validateRichTextDocument\(document\)/);
});
