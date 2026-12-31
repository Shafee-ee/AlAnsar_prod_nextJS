import { createElement as h } from "react";
import { richTextFontSizeToEm, validateRichTextDocument } from "@/lib/richText";

function renderMark(content, mark, key, ignoreInlineTextStyles) {
  const attrs = mark.attrs || {};
  if (mark.type === "bold") return h("strong", { key }, content);
  if (mark.type === "italic") return h("em", { key }, content);
  if (mark.type === "underline") return h("u", { key }, content);
  if (mark.type === "highlight") return h("mark", { key, style: attrs.color ? { backgroundColor: attrs.color } : undefined, className: "rounded px-0.5 text-inherit" }, content);
  if (mark.type === "textStyle") {
    if (ignoreInlineTextStyles) return content;
    const style = {};
    if (attrs.color) style.color = attrs.color;
    if (attrs.fontSize) style.fontSize = richTextFontSizeToEm(attrs.fontSize);
    return h("span", { key, style }, content);
  }
  return content;
}

function renderInline(content = [], ignoreInlineTextStyles = false) {
  return content.map((node, index) => {
    if (node.type === "hardBreak") return h("br", { key: index });
    let result = node.text;
    (node.marks || []).forEach((mark, markIndex) => { result = renderMark(result, mark, `${index}-${markIndex}`, ignoreInlineTextStyles); });
    return h("span", { key: index }, result);
  });
}

function blockProps(node) {
  const attrs = node.attrs || {};
  return {
    dir: attrs.direction || undefined,
    style: attrs.textAlign ? { textAlign: attrs.textAlign } : undefined,
  };
}

function renderBlock(node, key, ignoreInlineTextStyles = false) {
  if (node.type === "paragraph") return h("p", { key, ...blockProps(node), className: "my-3 whitespace-pre-wrap" }, renderInline(node.content, ignoreInlineTextStyles));
  if (node.type === "heading") {
    const level = node.attrs?.level || 2;
    return h(level === 3 ? "h3" : "h2", { key, ...blockProps(node), className: "my-4 font-semibold leading-snug" }, renderInline(node.content, ignoreInlineTextStyles));
  }
  const children = (node.content || []).map((item, index) => h("li", { key: index, className: "my-1" }, (item.content || []).map((child, childIndex) => renderBlock(child, childIndex, ignoreInlineTextStyles))));
  return h(node.type === "orderedList" ? "ol" : "ul", {
    key,
    start: node.type === "orderedList" ? node.attrs?.start : undefined,
    type: node.type === "orderedList" && node.attrs?.type ? node.attrs.type : undefined,
    className: node.type === "orderedList" ? "my-3 list-decimal ps-7" : "my-3 list-disc ps-7",
  }, children);
}

export default function RichTextContent({ document, text = "", direction = "ltr", language, fontSize, style, className = "", ignoreInlineTextStyles = false }) {
  const valid = validateRichTextDocument(document).valid;
  const combinedStyle = { ...(fontSize ? { fontSize } : {}), ...style };
  if (!valid) return <p dir={direction} lang={language} style={combinedStyle} className={`whitespace-pre-wrap ${className}`}>{text}</p>;
  return <div dir={direction} lang={language} style={combinedStyle} className={className}>{document.content.map((node, index) => renderBlock(node, index, ignoreInlineTextStyles))}</div>;
}
