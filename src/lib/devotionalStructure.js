const MAX_BLOCKS = 500;
const MAX_ROWS_PER_BLOCK = 1000;
const MAX_BLOCK_TEXT = 100_000;
function validBackgroundColor(value) {
  return value === undefined || value === null || typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function verseCells(line) {
  const marker = line.match(/^(.+?)\s*[۞۩]\s*(.+)$/u);
  if (marker) return [marker[1].trim(), marker[2].trim()];
  const tab = line.match(/^(.+?)\t+(.+)$/u);
  if (tab) return [tab[1].trim(), tab[2].trim()];
  const pipe = line.match(/^(.+?)\s+\|\s+(.+)$/u);
  if (pipe) return [pipe[1].trim(), pipe[2].trim()];
  const spaced = line.match(/^(.+?)\s{3,}(.+)$/u);
  if (spaced) return [spaced[1].trim(), spaced[2].trim()];
  return null;
}

function appendProse(blocks, lines) {
  const text = lines.join("\n").trim();
  if (text) blocks.push({ type: "prose", text });
}

function appendVerseRows(blocks, rows) {
  // Text/table source order is reading order: first hemistich on the right,
  // second on the left. Keep stored field names spatially meaningful.
  if (rows.length) blocks.push({ type: "baith", rows: rows.map(([right, left]) => ({ left, right, chorus: false })) });
}

export function parseMoulidText(text) {
  if (typeof text !== "string" || !text.trim()) return [];
  const blocks = [];
  for (const paragraph of text.replace(/\r\n?/gu, "\n").split(/\n\s*\n+/gu)) {
    const prose = [];
    const rows = [];
    const flushRows = () => appendVerseRows(blocks, rows.splice(0));
    for (const rawLine of paragraph.split("\n")) {
      const line = rawLine.trim();
      if (!line) continue;
      const cells = verseCells(line);
      if (cells) {
        appendProse(blocks, prose.splice(0));
        rows.push(cells);
      } else {
        flushRows();
        prose.push(rawLine);
      }
    }
    flushRows();
    appendProse(blocks, prose);
  }
  return blocks;
}

export function parseMoulidPaste({ text = "", html = "" } = {}) {
  if (typeof html === "string" && html.trim() && typeof DOMParser !== "undefined") {
    const document = new DOMParser().parseFromString(html, "text/html");
    const nodes = [...document.body.children];
    const blocks = [];
    for (const node of nodes) {
      if (node.tagName === "TABLE") {
        const rows = [...node.querySelectorAll("tr")].map((row) => [...row.querySelectorAll("th,td")].map((cell) => cell.textContent || "")).filter((cells) => cells.length >= 2 && cells.some((cell) => cell.trim()));
        if (rows.length) appendVerseRows(blocks, rows.map((cells) => [cells[0].trim(), cells[1].trim()]));
      } else {
        const plain = node.textContent || "";
        blocks.push(...parseMoulidText(plain));
      }
    }
    if (blocks.length) return blocks;
  }
  return parseMoulidText(text);
}

export function serializeMoulidBlocks(blocks) {
  if (!Array.isArray(blocks)) return "";
  return blocks.map((block) => block.type === "prose"
    ? block.text
    : block.rows.map((row) => `${row.right}\t${row.left}`).join("\n"))
    .filter(Boolean).join("\n\n");
}

export function validateMoulidBlocks(value) {
  const errors = [];
  if (!Array.isArray(value)) return { valid: false, errors: ["moulidBlocks must be an array"] };
  if (value.length > MAX_BLOCKS) errors.push(`moulidBlocks cannot contain more than ${MAX_BLOCKS} blocks`);
  value.forEach((block, index) => {
    if (!block || typeof block !== "object" || Array.isArray(block)) {
      errors.push(`moulidBlocks[${index}] must be an object`);
      return;
    }
    if (block.type === "prose") {
      if (typeof block.text !== "string" || !block.text.trim() || block.text.length > MAX_BLOCK_TEXT) errors.push(`moulidBlocks[${index}].text must be non-empty text`);
      if (block.richText !== undefined && (!validateRichTextDocument(block.richText).valid || richTextDocumentToPlainText(block.richText) !== block.text)) errors.push(`moulidBlocks[${index}].richText must match its plain text`);
      return;
    }
    if (block.type !== "baith") {
      errors.push(`moulidBlocks[${index}].type must be prose or baith`);
      return;
    }
    if (!Array.isArray(block.rows) || block.rows.length < 1 || block.rows.length > MAX_ROWS_PER_BLOCK) {
      errors.push(`moulidBlocks[${index}].rows must contain between 1 and ${MAX_ROWS_PER_BLOCK} rows`);
      return;
    }
    block.rows.forEach((row, rowIndex) => {
      if (!row || typeof row !== "object" || Array.isArray(row)
        || typeof row.left !== "string" || !row.left.trim() || typeof row.right !== "string" || !row.right.trim()
        || (row.chorus !== undefined && typeof row.chorus !== "boolean")) {
        errors.push(`moulidBlocks[${index}].rows[${rowIndex}] needs left/right text and an optional chorus boolean`);
        return;
      }
      if (!validBackgroundColor(row.backgroundColorLeft)) errors.push(`moulidBlocks[${index}].rows[${rowIndex}].backgroundColorLeft must be a six-digit hex color`);
      if (!validBackgroundColor(row.backgroundColorRight)) errors.push(`moulidBlocks[${index}].rows[${rowIndex}].backgroundColorRight must be a six-digit hex color`);
      if (row.richTextLeft !== undefined && (!validateRichTextDocument(row.richTextLeft).valid || richTextDocumentToPlainText(row.richTextLeft) !== row.left)) errors.push(`moulidBlocks[${index}].rows[${rowIndex}].richTextLeft must match its plain text`);
      if (row.richTextRight !== undefined && (!validateRichTextDocument(row.richTextRight).valid || richTextDocumentToPlainText(row.richTextRight) !== row.right)) errors.push(`moulidBlocks[${index}].rows[${rowIndex}].richTextRight must match its plain text`);
    });
  });
  return { valid: errors.length === 0, errors };
}
import { richTextDocumentToPlainText, validateRichTextDocument } from "./richText.js";
