import { richTextDocumentToPlainText } from "./richText.js";

const TRANSLATION_FIELDS = {
  en: { text: "textEnglish", richText: "richTextEnglish" },
  kn: { text: "textKannada", richText: "richTextKannada" },
};

export function devotionalTranslationText(entry, language) {
  const fields = TRANSLATION_FIELDS[language];
  if (!fields) return "";
  const plainText = typeof entry?.[fields.text] === "string" ? entry[fields.text] : "";
  if (plainText.trim()) return plainText;
  return richTextDocumentToPlainText(entry?.[fields.richText]).trim();
}

export function hasDevotionalTranslation(entry, language) {
  return Boolean(devotionalTranslationText(entry, language).trim());
}

export function devotionalReaderText(entry, language = "en") {
  if (entry?.categoryId === "dua") {
    const translation = devotionalTranslationText(entry, language);
    return [entry.textArabic || "", translation || ""].filter(Boolean).join("\n\n");
  }
  if (!Array.isArray(entry?.moulidBlocks) || !entry.moulidBlocks.length) return entry?.textArabic || "";
  const lines = [];
  let previousChapter = null;
  entry.moulidBlocks.forEach((block) => {
    if (block.chapterNumber !== undefined && block.chapterNumber !== previousChapter) {
      previousChapter = block.chapterNumber;
      const heading = language === "kn" ? block.chapterHeadingKn : block.chapterHeadingEn;
      lines.push(heading || (language === "kn" ? `ಅಧ್ಯಾಯ ${block.chapterNumber}` : `Chapter ${block.chapterNumber}`));
    }
    if (block.type === "prose") {
      const rows = (block.rows || []).filter((row) => row.arabic);
      if (rows.length) rows.forEach((row) => lines.push(`${row.arabic}${row.repeatCount > 1 ? ` × ${row.repeatCount}` : ""}`));
      else if (block.text) lines.push(block.text);
    } else {
      (block.rows || []).forEach((row) => lines.push(`${row.right}${row.left && row.left !== "—" ? ` ۞ ${row.left}` : ""}${row.repeatCount > 1 ? ` × ${row.repeatCount}` : ""}${row.chorus ? (language === "kn" ? " · ಪಲ್ಲವಿ" : " · Chorus") : ""}`));
    }
    lines.push("");
  });
  return lines.join("\n").trim();
}
