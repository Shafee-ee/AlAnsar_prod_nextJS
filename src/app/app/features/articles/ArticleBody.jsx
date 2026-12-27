"use client";

import { createElement, Fragment } from "react";
import { safeImageUrl } from "@/lib/mobileArticleData";

const blocks = /<(?:h[1-6]|div|p|ul|ol|li|img|figure|blockquote|table)\b/i;
const allowed = new Set(["p", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "strong", "em", "b", "i",
  "br", "hr", "figure", "figcaption", "blockquote", "a", "div", "span", "table", "thead", "tbody", "tr", "td", "th"]);
const excluded = new Set(["script", "style", "iframe", "object", "embed", "svg", "template", "noscript"]);
const markdownImage = /^!\[([^\]]*)\]\(([^)]+)\)$/;
const markdownList = /^(?:([-*+])|(\d+)\.)\s+(.+)$/;

function inline(text) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={index}>{part.slice(1, -1)}</em>;
    return part;
  });
}

function EmbeddedImage({ src, alt }) {
  const url = safeImageUrl(src);
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt || ""} loading="lazy" decoding="async" />;
}

function renderHtml(node, key) {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType !== 1) return null;
  const tag = node.tagName.toLowerCase();
  if (excluded.has(tag)) return null;
  if (tag === "img") return <EmbeddedImage key={key} src={node.getAttribute("src")} alt={node.getAttribute("alt")} />;
  const children = Array.from(node.childNodes, (child, index) => renderHtml(child, index));
  if (tag === "br" || tag === "hr") return createElement(tag, { key });
  if (tag === "a") {
    const href = safeImageUrl(node.getAttribute("href"));
    return href ? <a key={key} href={href}>{children}</a> : <Fragment key={key}>{children}</Fragment>;
  }
  if (tag === "h1") return <h2 key={key}>{children}</h2>;
  return allowed.has(tag) ? createElement(tag, { key }, children) : <Fragment key={key}>{children}</Fragment>;
}

function renderWrittenContent(content) {
  const lines = content.split(/\r?\n/);
  const result = [];
  for (let index = 0; index < lines.length; index++) {
    const text = lines[index].trim();
    if (!text) continue;
    const heading = text.match(/^(#{1,5})\s+(.+)$/);
    const image = text.match(markdownImage);
    const item = text.match(markdownList);
    if (heading) {
      result.push(createElement(`h${heading[1].length + 1}`, { key: index }, inline(heading[2])));
    } else if (image) {
      result.push(<EmbeddedImage key={index} src={image[2]} alt={image[1]} />);
    } else if (item) {
      const start = index;
      const ordered = Boolean(item[2]);
      const items = [item[3]];
      while (index + 1 < lines.length) {
        const next = lines[index + 1].trim().match(markdownList);
        if (!next || Boolean(next[2]) !== ordered) break;
        items.push(next[3]);
        index++;
      }
      result.push(createElement(ordered ? "ol" : "ul", { key: start, ...(ordered && { start: Number(item[2]) }) },
        items.map((value, position) => <li key={position}>{inline(value)}</li>)));
    } else {
      result.push(<p key={index}>{inline(text)}</p>);
    }
  }
  return result;
}

export default function ArticleBody({ content, language }) {
  const text = typeof content === "string" ? content : "";
  const html = blocks.test(text) && typeof DOMParser !== "undefined"
    ? new DOMParser().parseFromString(text, "text/html") : null;
  return (
    <div lang={language} className="min-w-0 space-y-5 break-words text-[17px] leading-[1.85] text-[var(--mobile-text)] [&_a]:text-[var(--mobile-brand)] [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--mobile-warning)] [&_blockquote]:pl-3 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:font-serif [&_h3]:text-xl [&_h3]:font-bold [&_h4]:font-bold [&_h5]:font-bold [&_h6]:font-bold [&_img]:h-auto [&_img]:max-w-full [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6 [&_td]:border-[var(--mobile-border)] [&_td]:p-1 [&_th]:border-[var(--mobile-border)] [&_th]:p-1 [&_table]:block [&_table]:overflow-x-auto">
      {html ? Array.from(html.body.childNodes, (node, index) => renderHtml(node, index)) : renderWrittenContent(text)}
    </div>
  );
}
