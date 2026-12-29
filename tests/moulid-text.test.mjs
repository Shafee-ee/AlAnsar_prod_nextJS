import test from "node:test";
import assert from "node:assert/strict";
import { replaceRichDocumentText } from "../src/lib/moulidText.js";
import { richTextDocumentToPlainText, validateRichTextDocument } from "../src/lib/richText.js";

test("Baith textarea text stays synchronized with saved inline marks", () => {
  const source = {
    type: "doc",
    content: [{
      type: "paragraph",
      content: [
        { type: "text", text: "نور", marks: [{ type: "bold" }] },
        { type: "text", text: " جميل", marks: [{ type: "textStyle", attrs: { color: "#013783" } }] },
      ],
    }],
  };
  const updated = replaceRichDocumentText(source, "نور جميل");
  assert.equal(validateRichTextDocument(updated).valid, true);
  assert.equal(richTextDocumentToPlainText(updated), "نور جميل");
  assert.deepEqual(updated.content[0].content, source.content[0].content);
});

test("Baith textarea edits retain inline style by character position and support new lines", () => {
  const source = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "أول", marks: [{ type: "underline" }] }] }] };
  const updated = replaceRichDocumentText(source, "أول جديد\nثانٍ");
  assert.equal(validateRichTextDocument(updated).valid, true);
  assert.equal(richTextDocumentToPlainText(updated), "أول جديد\nثانٍ");
  assert.ok(updated.content.every((paragraph) => paragraph.content.every((node) => node.marks?.some((mark) => mark.type === "underline"))));
});
