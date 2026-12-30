const MAX_RICH_TEXT_NODES = 2000;
const MAX_RICH_TEXT_LENGTH = 100_000;
const ALLOWED_ALIGNMENTS = new Set(["left", "center", "right", "justify"]);
const ALLOWED_DIRECTIONS = new Set(["ltr", "rtl", "auto"]);
const ALLOWED_ORDERED_LIST_TYPES = new Set(["1", "a", "A", "i", "I"]);
const ALLOWED_MARKS = new Set(["bold", "italic", "underline", "highlight", "textStyle"]);
const ALLOWED_BLOCKS = new Set(["paragraph", "heading", "bulletList", "orderedList"]);

function validHexColor(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function validNodeAttributes(node) {
  const attrs = node.attrs;
  if (attrs === undefined) return true;
  if (!attrs || typeof attrs !== "object" || Array.isArray(attrs)) return false;
  if (node.type === "paragraph" || node.type === "heading") {
    if (Object.keys(attrs).some((key) => !["textAlign", "direction", "level"].includes(key))) return false;
    if (attrs.textAlign !== undefined && attrs.textAlign !== null && !ALLOWED_ALIGNMENTS.has(attrs.textAlign)) return false;
    if (attrs.direction !== undefined && attrs.direction !== null && !ALLOWED_DIRECTIONS.has(attrs.direction)) return false;
    if (node.type === "heading" && attrs.level !== undefined && ![2, 3].includes(attrs.level)) return false;
    return true;
  }
  return node.type === "orderedList"
    && Object.keys(attrs).every((key) => key === "start" || key === "type")
    && (attrs.start === undefined || Number.isInteger(attrs.start) && attrs.start > 0)
    && (attrs.type === undefined || attrs.type === null || ALLOWED_ORDERED_LIST_TYPES.has(attrs.type));
}

function validMark(mark) {
  if (!mark || typeof mark !== "object" || !ALLOWED_MARKS.has(mark.type)) return false;
  const attrs = mark.attrs;
  if (attrs === undefined) return true;
  if (!attrs || typeof attrs !== "object" || Array.isArray(attrs)) return false;
  if (mark.type === "textStyle") {
    return Object.keys(attrs).every((key) => key === "color" || key === "fontSize")
      && (attrs.color === undefined || attrs.color === null || validHexColor(attrs.color))
      && (attrs.fontSize === undefined || attrs.fontSize === null || typeof attrs.fontSize === "string" && /^(?:1[2-9]|[2-5][0-9]|6[0-4])px$/.test(attrs.fontSize));
  }
  if (mark.type === "highlight") return Object.keys(attrs).every((key) => key === "color") && (attrs.color === undefined || validHexColor(attrs.color));
  return false;
}

function normalizedHexColor(value) {
  if (typeof value !== "string") return null;
  const clean = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(clean)) return clean.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(clean)) return `#${[...clean.slice(1)].map((part) => part + part).join("")}`.toUpperCase();
  const named = { black: "#000000", blue: "#0000FF", gray: "#808080", green: "#008000", lime: "#00FF00", magenta: "#FF00FF", orange: "#FFA500", purple: "#800080", red: "#FF0000", white: "#FFFFFF", yellow: "#FFFF00" };
  if (named[clean]) return named[clean];
  const rgb = clean.match(/^rgba?\((.*)\)$/);
  if (!rgb) return null;
  const components = rgb[1].split(/[,\s/]+/u).filter(Boolean);
  if (components.length < 3 || components.length > 4) return null;
  if (components[3] !== undefined && Number(components[3]) < 1) return null;
  const channels = components.slice(0, 3).map((part) => {
    const percent = part.endsWith("%");
    const numeric = Number.parseFloat(part);
    if (!Number.isFinite(numeric)) return null;
    const channel = percent ? numeric * 2.55 : numeric;
    if (channel < 0 || channel > 255) return null;
    return Math.round(channel);
  });
  if (channels.some((channel) => channel === null)) return null;
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function normalizedFontSize(value) {
  if (typeof value !== "string") return null;
  const clean = value.trim().toLowerCase();
  const pixels = clean.match(/^(\d+(?:\.\d+)?)px$/u);
  const points = clean.match(/^(\d+(?:\.\d+)?)pt$/u);
  const number = pixels ? Number(pixels[1]) : points ? Number(points[1]) * 4 / 3 : NaN;
  if (!Number.isFinite(number) || number < 12 || number > 64) return null;
  return `${Math.round(number)}px`;
}

function normalizeRichTextMark(mark) {
  if (!mark || typeof mark !== "object" || Array.isArray(mark)) return null;
  if (["bold", "italic", "underline"].includes(mark.type)) return { type: mark.type };
  if (mark.type === "highlight") {
    const color = normalizedHexColor(mark.attrs?.color);
    return color ? { type: "highlight", attrs: { color } } : { type: "highlight" };
  }
  if (mark.type !== "textStyle") return null;
  const attrs = {};
  const color = normalizedHexColor(mark.attrs?.color);
  const fontSize = normalizedFontSize(mark.attrs?.fontSize);
  if (color) attrs.color = color;
  if (fontSize) attrs.fontSize = fontSize;
  return Object.keys(attrs).length ? { type: "textStyle", attrs } : null;
}

function normalizeRichTextAttrs(type, attrs) {
  if (!attrs || typeof attrs !== "object" || Array.isArray(attrs)) return {};
  if (type === "paragraph" || type === "heading") {
    const normalized = {};
    if (ALLOWED_ALIGNMENTS.has(attrs.textAlign)) normalized.textAlign = attrs.textAlign;
    if (ALLOWED_DIRECTIONS.has(attrs.direction)) normalized.direction = attrs.direction;
    if (type === "heading" && [2, 3].includes(attrs.level)) normalized.level = attrs.level;
    return normalized;
  }
  if (type === "orderedList") {
    const normalized = {};
    if (Number.isInteger(attrs.start) && attrs.start > 0) normalized.start = attrs.start;
    if (ALLOWED_ORDERED_LIST_TYPES.has(attrs.type)) normalized.type = attrs.type;
    return normalized;
  }
  return {};
}

export function normalizeRichTextDocument(document) {
  if (!document || typeof document !== "object" || Array.isArray(document)
    || document.type !== "doc" || !Array.isArray(document.content)) return null;
  let visited = 0;
  let containsText = false;
  let containsUnrecoverableNode = false;
  let exceededSafeLimits = false;
  function inline(node, depth = 1) {
    visited += 1;
    if (visited > MAX_RICH_TEXT_NODES || depth > 8) { exceededSafeLimits = true; return []; }
    if (!node || typeof node !== "object" || Array.isArray(node)) return [];
    if (node.type === "text" && typeof node.text === "string") {
      if (node.text.length) containsText = true;
      const marks = (Array.isArray(node.marks) ? node.marks : []).map(normalizeRichTextMark).filter(Boolean);
      return [{ type: "text", text: node.text, ...(marks.length ? { marks } : {}) }];
    }
    if (node.type === "hardBreak") return [{ type: "hardBreak" }];
    if (typeof node.text === "string") {
      if (node.text.length) containsText = true;
      return [{ type: "text", text: node.text }];
    }
    if (!Array.isArray(node.content)) containsUnrecoverableNode = true;
    return Array.isArray(node.content) ? node.content.flatMap((child) => inline(child, depth + 1)) : [];
  }
  function blocks(nodes, depth = 1) {
    if (!Array.isArray(nodes)) return [];
    if (depth > 8) { exceededSafeLimits = true; return []; }
    return nodes.flatMap((node) => {
      visited += 1;
      if (visited > MAX_RICH_TEXT_NODES) { exceededSafeLimits = true; return []; }
      if (!node || typeof node !== "object" || Array.isArray(node)) return [];
      if (node.type === "paragraph" || node.type === "heading") {
        const type = node.type === "heading" && ![2, 3].includes(node.attrs?.level) ? "paragraph" : node.type;
        const attrs = normalizeRichTextAttrs(type, node.attrs);
        const content = (Array.isArray(node.content) ? node.content : []).flatMap((child) => inline(child, depth + 1));
        return [{ type, ...(Object.keys(attrs).length ? { attrs } : {}), content }];
      }
      if (node.type === "bulletList" || node.type === "orderedList") {
        const attrs = normalizeRichTextAttrs(node.type, node.attrs);
        const items = (Array.isArray(node.content) ? node.content : []).flatMap((item) => {
          if (item?.type === "listItem") {
            return [{ type: "listItem", content: blocks(item.content || [], depth + 1) }];
          }
          const fallback = blocks([item], depth + 1);
          return fallback.length ? [{ type: "listItem", content: fallback }] : [];
        });
        return [{ type: node.type, ...(Object.keys(attrs).length ? { attrs } : {}), content: items }];
      }
      if (Array.isArray(node.content)) return blocks(node.content, depth + 1);
      if (typeof node.text === "string") return [{ type: "paragraph", content: [{ type: "text", text: node.text }] }];
      if (!Array.isArray(node.content) && typeof node.text !== "string") containsUnrecoverableNode = true;
      return [];
    });
  }
  const normalized = { type: "doc", content: blocks(document.content) };
  return exceededSafeLimits || containsUnrecoverableNode && !containsText ? null : normalized;
}

export function validateRichTextDocument(document) {
  if (!document || typeof document !== "object" || Array.isArray(document) || document.type !== "doc"
    || !Array.isArray(document.content)) return { valid: false, errors: ["Document must be a rich-text doc"] };
  let nodes = 0;
  let characters = 0;
  const errors = [];
  function visit(node, parentType, depth) {
    nodes += 1;
    if (nodes > MAX_RICH_TEXT_NODES) { errors.push("Document has too many nodes"); return; }
    if (depth > 8 || !node || typeof node !== "object" || Array.isArray(node)) { errors.push("Document node is invalid"); return; }
    if (parentType === "doc" && !ALLOWED_BLOCKS.has(node.type)) errors.push("Unsupported top-level rich-text node");
    else if (parentType === "bulletList" || parentType === "orderedList") { if (node.type !== "listItem") errors.push("Lists can contain list items only"); }
    else if (parentType === "listItem") { if (!ALLOWED_BLOCKS.has(node.type)) errors.push("List item contains an unsupported block"); }
    else if (parentType === "paragraph" || parentType === "heading") { if (node.type !== "text" && node.type !== "hardBreak") errors.push("Text blocks contain unsupported content"); }
    else if (node.type !== "paragraph" && node.type !== "heading" && node.type !== "bulletList" && node.type !== "orderedList" && node.type !== "listItem" && node.type !== "text" && node.type !== "hardBreak") errors.push("Unsupported rich-text node");
    if (node.type === "text") {
      if (typeof node.text !== "string") errors.push("Text node must contain text");
      else characters += node.text.length;
      if (node.content !== undefined) errors.push("Text nodes cannot have child nodes");
      if (node.marks !== undefined && (!Array.isArray(node.marks) || node.marks.some((mark) => !validMark(mark)))) errors.push("Unsupported text mark");
    } else {
      if (!validNodeAttributes(node)) errors.push("Unsupported node attributes");
      if (node.type === "hardBreak") {
        if (node.content !== undefined) errors.push("Hard breaks cannot have child nodes");
      } else if (node.type === "listItem" || node.type === "paragraph" || node.type === "heading" || node.type === "bulletList" || node.type === "orderedList") {
        if (node.content !== undefined && !Array.isArray(node.content)) errors.push("Node content must be an array");
        else (node.content || []).forEach((child) => visit(child, node.type, depth + 1));
      } else if (Array.isArray(node.content)) node.content.forEach((child) => visit(child, node.type, depth + 1));
    }
    if (characters > MAX_RICH_TEXT_LENGTH) errors.push("Document text is too long");
  }
  document.content.forEach((node) => visit(node, "doc", 1));
  return { valid: errors.length === 0, errors };
}

export function plainTextToRichTextDocument(value) {
  const text = typeof value === "string" ? value : "";
  const lines = text.split("\n");
  return {
    type: "doc",
    content: lines.map((line) => ({ type: "paragraph", content: line ? [{ type: "text", text: line }] : [] })),
  };
}

function blockPlainText(node) {
  if (!node || typeof node !== "object") return "";
  if (node.type === "text") return typeof node.text === "string" ? node.text : "";
  if (node.type === "hardBreak") return "\n";
  const children = Array.isArray(node.content) ? node.content.map(blockPlainText) : [];
  if (node.type === "listItem") return children.join(" ");
  if (node.type === "bulletList" || node.type === "orderedList") return children.join("\n");
  if (node.type === "paragraph" || node.type === "heading") return children.join("");
  return children.join("\n");
}

export function richTextDocumentToPlainText(document) {
  if (!validateRichTextDocument(document).valid) return "";
  return document.content.map(blockPlainText).join("\n");
}

export function prepareRichTextChange(document) {
  const normalized = normalizeRichTextDocument(document);
  if (!normalized) return { valid: false, errors: ["Document must be a rich-text doc"] };
  const validation = validateRichTextDocument(normalized);
  if (!validation.valid) return { valid: false, errors: validation.errors };
  return { valid: true, document: normalized, text: richTextDocumentToPlainText(normalized) };
}

export function richTextFontSizeToEm(fontSize) {
  const pixels = Number.parseInt(fontSize, 10);
  if (!Number.isFinite(pixels) || !/^\d+px$/.test(fontSize || "")) return null;
  return `${pixels / 20}em`;
}

export function normalizeDevotionalRichContent(input) {
  const normalized = { ...input };
  const fields = [
    ["textArabic", "richTextArabic"],
    ["textEnglish", "richTextEnglish"],
    ["textKannada", "richTextKannada"],
  ];
  for (const [plainField, richField] of fields) {
    if (!Object.prototype.hasOwnProperty.call(normalized, richField) || normalized[richField] === undefined) {
      if (Object.prototype.hasOwnProperty.call(normalized, plainField)) delete normalized[richField];
      continue;
    }
    if (normalized[richField] === null) {
      delete normalized[richField];
      continue;
    }
    const validation = validateRichTextDocument(normalized[richField]);
    if (!validation.valid) throw new TypeError(`${richField} is invalid: ${validation.errors.join(", ")}`);
    normalized[plainField] = richTextDocumentToPlainText(normalized[richField]);
  }
  return normalized;
}

export function clearStaleDevotionalRichTextCompanions(current, changes) {
  const effective = { ...changes };
  for (const [plainField, richField] of [["textEnglish", "richTextEnglish"], ["textKannada", "richTextKannada"]]) {
    if (Object.hasOwn(effective, plainField) && !Object.hasOwn(effective, richField)
      && current?.[richField] != null) effective[richField] = null;
  }
  return effective;
}
