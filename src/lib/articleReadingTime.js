const RATES = { en: 200, kn: 150 };
const segmenters = new Map();
const namedEntities = { amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "<", gt: ">", ndash: "–", mdash: "—" };

function decodeEntities(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]+);/gi, (_, entity) => {
    if (!entity.startsWith("#")) return namedEntities[entity.toLowerCase()] ?? " ";
    const value = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : " ";
  });
}

export function readableArticleText(content) {
  if (typeof content !== "string") return "";
  const htmlText = content
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|template|iframe|object|svg|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<\/?([a-z][\w-]*)(?:\s+(?:[^>"']|"[^"]*"|'[^']*')*)?\s*\/?>/gi, (tag, name) =>
      /^(?:p|div|h[1-6]|br|li|ul|ol|table|tr|td|th|blockquote|hr|figure|figcaption|img)$/i.test(name) ? " " : "");
  return decodeEntities(htmlText
    .replace(/!?\[[^\]\n]*\]:[ \t]*[^\n]*$/gm, " ")
    .replace(/!\[[^\]\n]*\](?:\((?:[^()\n]|\([^()\n]*\))*\)|\[[^\]\n]*\])/g, " ")
    .replace(/\[([^\]\n]+)\](?:\((?:[^()\n]|\([^()\n]*\))*\)|\[[^\]\n]*\])/g, "$1")
    .replace(/(?:https?:\/\/|www\.)[^\s<>]+/gi, " ")
    .replace(/^\s*(?:\d+[.)]|[-*+]|#{1,6}|>+)\s+/gm, " ")
    .replace(/^\s*(?:```|~~~).*$/gm, " ")
    .replace(/[*_`~]/g, ""));
}

export function articleReadingMinutes(content, language) {
  const text = readableArticleText(content);
  const lang = language === "kn" ? "kn" : "en";
  if (!Intl.Segmenter) {
    const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}\u200c\u200d]*/gu)?.length || 0;
    return words ? Math.ceil(words / RATES[lang]) : null;
  }
  if (!segmenters.has(lang)) segmenters.set(lang, new Intl.Segmenter(lang, { granularity: "word" }));
  let words = 0;
  for (const { isWordLike } of segmenters.get(lang).segment(text)) if (isWordLike) words++;
  return words ? Math.ceil(words / RATES[lang]) : null;
}
