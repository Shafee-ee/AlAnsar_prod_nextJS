import { richTextDocumentToPlainText, validateRichTextDocument } from "./richText.js";

export const QNA_RICH_TEXT_FIELDS = Object.freeze([
  ["question_en", "rich_question_en"],
  ["question_kn", "rich_question_kn"],
  ["answer_en", "rich_answer_en"],
  ["answer_kn", "rich_answer_kn"],
  ["editor_note_en", "rich_editor_note_en"],
  ["editor_note_kn", "rich_editor_note_kn"],
]);

export function normalizeQnaRichUpdates(updates, existing = {}, deleteField) {
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    throw new TypeError("Q&A updates must be an object");
  }

  const normalized = { ...updates };
  for (const [plainField, richField] of QNA_RICH_TEXT_FIELDS) {
    const hasPlain = Object.prototype.hasOwnProperty.call(updates, plainField);
    const hasRich = Object.prototype.hasOwnProperty.call(updates, richField);

    if (hasRich && updates[richField] !== null) {
      const validation = validateRichTextDocument(updates[richField]);
      if (!validation.valid) throw new TypeError(`${richField} is invalid: ${validation.errors.join(", ")}`);
      normalized[plainField] = richTextDocumentToPlainText(updates[richField]);
    } else if (hasRich || hasPlain && updates[plainField] !== (existing[plainField] || "")) {
      if (typeof deleteField === "function") normalized[richField] = deleteField();
      else delete normalized[richField];
    }
  }
  return normalized;
}
