import assert from "node:assert/strict";
import test from "node:test";
import { articleReadingMinutes, readableArticleText } from "../src/lib/articleReadingTime.js";

test("counts visible words after stripping HTML, links, Markdown, and embedded images", () => {
  const source = `<h2>Heading</h2><p>Visible <strong>words</strong></p>
  <!-- excluded content -->
  <script>ignore excluded content</script>
  <img src="https://example.test/this-is-an-image.png" alt="alt words">
  ## Readable title
  2. [Text label](https://example.test/this-is-not-a-word)
  ![Picture caption](/image/photo.png)
  `;
  assert.deepEqual(readableArticleText(source).match(/[a-z]+/gi), ["Heading", "Visible", "words", "Readable", "title", "Text", "label"]);
  assert.equal(articleReadingMinutes(source, "en"), 1);
  assert.equal(articleReadingMinutes("![](/cover.png)\n<img src='/cover.png'>\n&nbsp; --", "en"), null);
  assert.equal(articleReadingMinutes(undefined, "kn"), null);
});

test("uses the displayed language's rate and rounds up at word boundaries", () => {
  const english = (words) => "word ".repeat(words);
  const kannada = (words) => "ಕನ್ನಡ ".repeat(words);
  assert.equal(articleReadingMinutes(english(200), "en"), 1);
  assert.equal(articleReadingMinutes(english(201), "en"), 2);
  assert.equal(articleReadingMinutes(kannada(150), "kn"), 1);
  assert.equal(articleReadingMinutes(kannada(151), "kn"), 2);
  assert.equal(articleReadingMinutes(english(170), "en"), 1);
});

test("ordered-list markers and inline formatting do not add words", () => {
  assert.equal(articleReadingMinutes(`### **Title**\n1. ${"word ".repeat(199)}`, "en"), 1);
  assert.equal(articleReadingMinutes(`<p>${"word&nbsp;".repeat(199)}<em>joined</em>word</p>`, "en"), 1);
});
