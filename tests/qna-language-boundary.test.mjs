import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("shared editorial engagement receives language instead of requiring app context", async () => {
  const component = await source("../src/app/app/features/engagement/EditorialEngagement.jsx");
  const qnaContent = await source("../src/components/QnaContent.jsx");

  assert.doesNotMatch(component, /useAppLanguage/);
  assert.match(component, /EditorialEngagement\(\{\s*type,\s*id,\s*language = "en"\s*\}\)/);
  assert.match(qnaContent, /<EditorialEngagement type="qna" id=\{id\} language=\{lang\} \/>/);
});

test("mobile engagement callers pass the existing app language", async () => {
  const callers = [
    "../src/app/app/AppHome.jsx",
    "../src/app/app/features/articles/MobileArticleReader.jsx",
    "../src/app/app/features/digipaper/DigiPaperReader.jsx",
  ];

  for (const path of callers) {
    const component = await source(path);
    assert.match(component, /<EditorialEngagement[^>]*language=\{language\}/);
  }
});

test("public Q&A route selects language from direct URL query parameters", async () => {
  const page = await source("../src/app/qna/[id]/page.jsx");
  const qnaContent = await source("../src/components/QnaContent.jsx");
  const shareButton = await source("../src/components/QnaShareButton.jsx");

  assert.match(page, /searchParams\?\.lang === "en" \? "en" : "kn"/);
  assert.match(page, /<QnaContent[^>]*lang=\{lang\}/);
  assert.match(qnaContent, /href=\{`\/qna\/\$\{item\.id\}\?lang=\$\{lang\}`\}/);
  assert.match(shareButton, /\/qna\/\$\{encodeURIComponent\(id\)\}\?lang=\$\{lang === "kn" \? "kn" : "en"\}/);
});
