import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { normalizeQnaRichUpdates } from "../src/lib/qnaRichText.js";
import { plainTextToRichTextDocument, richTextDocumentToPlainText, validateRichTextDocument } from "../src/lib/richText.js";

test("Q&A create and edit save rich JSON with synchronized searchable plain text", () => {
  const editor = new Editor({
    element: null,
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] } })],
    content: plainTextToRichTextDocument("Question preserved"),
  });
  editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
  editor.commands.toggleBold();
  editor.commands.toggleOrderedList();
  const richQuestion = editor.getJSON();
  const saved = normalizeQnaRichUpdates({ rich_question_en: richQuestion });
  assert.equal(validateRichTextDocument(saved.rich_question_en).valid, true);
  assert.equal(saved.question_en, "Question preserved");
  assert.equal(richTextDocumentToPlainText(saved.rich_question_en), saved.question_en);

  const persistedRecord = JSON.parse(JSON.stringify(saved));
  const reopened = normalizeQnaRichUpdates({ question_en: persistedRecord.question_en, rich_question_en: persistedRecord.rich_question_en }, persistedRecord);
  assert.deepEqual(reopened.rich_question_en, JSON.parse(JSON.stringify(richQuestion)));
  assert.equal(reopened.question_en, saved.question_en);
  editor.destroy();
});

test("plain-text-only Q&A write paths remove stale formatting and unchanged text keeps it", () => {
  const rich = plainTextToRichTextDocument("Formatted text");
  const existing = { answer_en: "Formatted text", rich_answer_en: rich };
  const deleteMarker = { deleted: true };
  const unchanged = normalizeQnaRichUpdates({ answer_en: "Formatted text" }, existing, () => deleteMarker);
  assert.equal(unchanged.rich_answer_en, undefined);

  const changed = normalizeQnaRichUpdates({ answer_en: "Updated elsewhere" }, existing, () => deleteMarker);
  assert.equal(changed.answer_en, "Updated elsewhere");
  assert.equal(changed.rich_answer_en, deleteMarker);

  const cleared = normalizeQnaRichUpdates({ answer_en: "" }, existing, () => deleteMarker);
  assert.equal(cleared.rich_answer_en, deleteMarker);
});

test("invalid rich Q&A documents fail without replacing plain content", () => {
  const existing = { question_kn: "Legacy question" };
  assert.throws(() => normalizeQnaRichUpdates({ rich_question_kn: { type: "doc", content: [{ type: "image" }] } }, existing), /rich_question_kn is invalid/);
  assert.equal(existing.question_kn, "Legacy question");
});

test("Q&A create, edit, publication and public reader use the shared editor schema", async () => {
  const [single, manage, update, workflow, reader, list, paginated] = await Promise.all([
    "../src/components/SingleUpload.jsx", "../src/components/ManageQnA.js", "../src/app/api/qna/update/route.js",
    "../src/app/api/workflow/route.js", "../src/components/QnaContent.jsx", "../src/app/api/qna/list/route.js",
    "../src/app/api/qna/paginated/route.js",
  ].map((path) => readFile(new URL(path, import.meta.url), "utf8")));
  for (const field of ["rich_question_en", "rich_question_kn", "rich_answer_en", "rich_answer_kn", "rich_editor_note_en", "rich_editor_note_kn"]) {
    assert.ok(single.includes(field), `create form handles ${field}`);
    assert.ok(manage.includes(field), `edit form handles ${field}`);
  }
  assert.match(single, /RichTextEditor/);
  assert.match(manage, /RichTextEditor/);
  assert.match(update, /normalizeQnaRichUpdates/);
  assert.match(workflow, /normalizeQnaRichUpdates/);
  assert.match(reader, /RichTextContent/);
  assert.match(list, /\.\.\.doc\.data\(\)/);
  assert.match(paginated, /\.\.\.doc\.data\(\)/);
});
