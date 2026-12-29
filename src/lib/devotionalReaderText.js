export function devotionalReaderText(entry, language = "en") {
  if (entry?.categoryId === "dua") {
    const translation = language === "kn" ? entry.textKannada : entry.textEnglish;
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
      (block.rows || []).forEach((row) => lines.push(`${row.left}${row.right && row.right !== "—" ? ` ۞ ${row.right}` : ""}${row.repeatCount > 1 ? ` × ${row.repeatCount}` : ""}${row.chorus ? (language === "kn" ? " · ಪಲ್ಲವಿ" : " · Chorus") : ""}`));
    }
    lines.push("");
  });
  return lines.join("\n").trim();
}
