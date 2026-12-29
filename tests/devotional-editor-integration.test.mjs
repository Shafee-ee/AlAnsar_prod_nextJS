import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [categories, webEditor, mobileEditor, structured, desktopList] = await Promise.all([
  readFile(new URL("../src/lib/devotionalCategories.js", import.meta.url), "utf8"),
  readFile(new URL("../src/components/devotionals/DevotionalEditor.jsx", import.meta.url), "utf8"),
  readFile(new URL("../src/app/app/features/devotionals/ManageDevotionalsScreen.jsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/devotionals/MoulidStructuredEditor.jsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/devotionals/DevotionalList.jsx", import.meta.url), "utf8"),
]);

test("the real website Moulid category selection mounts visible structured editing and preview", () => {
  assert.match(categories, /id: "moulid", labelEn: "Moulid"/);
  assert.match(webEditor, /isStructuredMoulidCategory\(form\.categoryId, form\.moulidBlocks\)\s*\?\s*<MoulidStructuredEditor/);
  assert.match(structured, /data-testid="moulid-structured-editor"/);
  assert.match(structured, /parseMoulidText\(textArabic \|\| ""\)/);
  assert.match(structured, /Live reader preview/);
  assert.match(structured, /type="checkbox" checked=\{Boolean\(row\.chorus\)\}/);
});

test("mobile Moulid form mounts the same structured editor", () => {
  assert.match(mobileEditor, /isStructuredMoulidCategory\(editor\.form\.categoryId, editor\.form\.moulidBlocks\)\s*\?\s*<MoulidStructuredEditor mobile/);
});

test("desktop and mobile keep existing edits open, support save and targeted publication, and expose removal safely", () => {
  assert.match(webEditor, /\(initialized === true \|\| isEdit\) && <form/);
  assert.match(webEditor, /Save & publish/);
  assert.match(webEditor, /expectedContentRevision: contentRevision/);
  assert.match(webEditor, /\/\$\{targetContentId\}\/publication/);
  assert.match(webEditor, /Remove from library/);
  assert.match(mobileEditor, /publish: "Save & publish"/);
  assert.match(mobileEditor, /expectedContentRevision: revision/);
  assert.match(mobileEditor, /Remove from library/);
  assert.match(mobileEditor, /"admin", "superadmin"/);
  assert.match(desktopList, /role === "admin" \|\| role === "superadmin"/);
});

test("website and mobile topic selectors offer bilingual category topics and use the existing topic API", () => {
  assert.match(webEditor, /devotionals\/topics", \{ method: "POST"/);
  assert.match(webEditor, /canonicalDevotionalCategoryId\(topic\.categoryId\) === canonicalDevotionalCategoryId\(form\.categoryId\)/);
  assert.match(webEditor, /topic\.labelEn\} · \{topic\.labelKn/);
  assert.match(webEditor, /\+ Add topic/);
  assert.doesNotMatch(webEditor, /topicDraft && <form/);
  assert.match(webEditor, /disabled=\{!form\.categoryId\}/);
  assert.match(webEditor, /setForm\(\(current\) => \(\{ \.\.\.current, topicId, topicLabelEn: topic\.labelEn/);
  assert.match(mobileEditor, /method: editTarget \? "PATCH" : "POST"/);
  assert.match(mobileEditor, /canonicalDevotionalCategoryId\(item\.categoryId\) === canonicalDevotionalCategoryId\(editor\.form\.categoryId\)/);
  assert.match(mobileEditor, /item\.labelEn\} · \{item\.labelKn/);
  assert.match(mobileEditor, /topicForm\.forEntry/);
  assert.match(mobileEditor, /if \(!topicForm\.categoryId\)/);
  assert.match(mobileEditor, /<button type="submit" disabled=\{busy\} className=\{buttonClass\}>/);
  assert.doesNotMatch(webEditor, /Topic in English<input/);
  assert.doesNotMatch(webEditor, /ವಿಷಯ ಕನ್ನಡದಲ್ಲಿ<input/);
});
