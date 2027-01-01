import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [categories, webEditor, mobileEditor, structured, desktopList, sharedMoulidContent, richTextEditor, publicationSource, readerRoute] = await Promise.all([
  readFile(new URL("../src/lib/devotionalCategories.js", import.meta.url), "utf8"),
  readFile(new URL("../src/components/devotionals/DevotionalEditor.jsx", import.meta.url), "utf8"),
  readFile(new URL("../src/app/app/features/devotionals/ManageDevotionalsScreen.jsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/devotionals/MoulidStructuredEditor.jsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/devotionals/DevotionalList.jsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/devotionals/MoulidBlocksContent.jsx", import.meta.url), "utf8"),
  readFile(new URL("../src/components/rich-text/RichTextEditor.jsx", import.meta.url), "utf8"),
  readFile(new URL("../src/lib/devotionalPublication.js", import.meta.url), "utf8"),
  readFile(new URL("../src/app/app/library/[contentId]/page.jsx", import.meta.url), "utf8"),
]);

test("legacy rich-text initialization does not dirty entries or block removal recovery", () => {
  assert.match(richTextEditor, /Initial rendering is not an editorial change/);
  assert.doesNotMatch(richTextEditor, /onChange\?\.\(\{ document: incomingDocument/);
  assert.match(webEditor, /activeContentId, contentRevision, "retry_removal"/);
  assert.match(webEditor, /disabled=\{publishing \|\| lifecycleAction \|\| saving\}>\{publishing \? "Removing…" : "Retry removal"\}/);
  assert.match(webEditor, /dirty && publicationState !== "removal_pending"/);
  assert.match(publicationSource, /retryPendingDevotionalRemoval/);
  assert.match(publicationSource, /expectedStatus,\s*actualStatus: target\.status/);
  assert.match(publicationSource, /expectedContentRevision: release\.targetedChange\.expectedContentRevision/);
  assert.match(publicationSource, /failureDetails/);
});

test("the real website Moulid category selection mounts visible structured editing and preview", () => {
  assert.match(categories, /id: "moulid", labelEn: "Moulid"/);
  assert.match(webEditor, /isStructuredMoulidCategory\(form\.categoryId, form\.moulidBlocks\)\s*\?\s*<MoulidStructuredEditor/);
  assert.match(structured, /data-testid="moulid-structured-editor"/);
  assert.match(structured, /parseMoulidText\(textArabic \|\| ""\)/);
  assert.match(readerRoute, /const isMoulid = entry\.categoryId === "moulid"/);
  assert.match(readerRoute, /const isFullPage = isMoulid \|\| \(isFullPageDevotionalCategory\(entry\.categoryId\) && !hasStructuredBlocks\)/);
  assert.match(structured, /Live reader preview/);
  assert.match(structured, /type="checkbox" checked=\{Boolean\(row\.chorus\)\}/);
  assert.match(structured, /<textarea dir="rtl" lang="ar" spellCheck="false" rows=\{3\}/);
  assert.match(structured, /block\.richText \? <RichTextEditor/);
  assert.match(structured, /<div dir="rtl" className="grid grid-cols-1 gap-2 sm:grid-cols-2">/);
});

test("mobile Moulid form mounts the same structured editor", () => {
  assert.match(mobileEditor, /isStructuredMoulidCategory\(editor\.form\.categoryId, editor\.form\.moulidBlocks\)\s*\?\s*<MoulidStructuredEditor mobile/);
});

test("Baith first-half ordering, explicit correction and preview/public rendering share one contract", async () => {
  assert.match(structured, /aria-label=\{`\$\{t\.swap\} \$\{rowIndex \+ 1\}`\}/);
  assert.match(structured, /left: row\.right, right: row\.left, richTextLeft: row\.richTextRight, richTextRight: row\.richTextLeft/);
  assert.match(structured, /<textarea dir="rtl" lang="ar" spellCheck="false" rows=\{3\} value=\{row\.right\}/);
  assert.match(structured, /<textarea dir="rtl" lang="ar" spellCheck="false" rows=\{3\} value=\{row\.left\}/);
  assert.match(structured, /replaceRichDocumentText\(row\[richField\], value\)/);
  assert.match(structured, /size-6 rounded-full border/);
  assert.match(structured, /backgroundColorLeft: row\.backgroundColorRight, backgroundColorRight: row\.backgroundColorLeft/);
  assert.match(structured, /backgroundColorRight/);
  assert.match(structured, /backgroundColorLeft/);
  assert.match(webEditor, /moulidBlocks: nextCategoryId === "moulid" \? parseMoulidPaste\(\{ text: textArabic \}\)/);
  assert.match(structured, /<MoulidBlocksContent blocks=\{blocks\} language=\{language\} fontSize=\{26\}/);
  assert.match(sharedMoulidContent, /row\.richTextRight/);
  assert.match(sharedMoulidContent, /row\.richTextLeft/);
  assert.match(sharedMoulidContent, /sm:col-start-2/);
  assert.match(sharedMoulidContent, /sm:col-start-1 sm:row-start-1/);
  assert.match(structured, /resolveBaithBackgroundColor\(row, "right"\)/);
  assert.match(structured, /resolveBaithBackgroundColor\(row, "left"\)/);
  assert.match(sharedMoulidContent, /resolveBaithBackgroundColor\(row, "right"\)/);
  assert.match(sharedMoulidContent, /resolveBaithBackgroundColor\(row, "left"\)/);
  assert.match(structured, /onClick=\{\(\) => onChange\(null\)\}/);
  assert.doesNotMatch(sharedMoulidContent, /#8B1E24/);
  const reader = await readFile(new URL("../src/components/ArabicReader.jsx", import.meta.url), "utf8");
  assert.match(reader, /<MoulidBlocksContent blocks=\{entry\.moulidBlocks\} language=\{language\} fontSize=\{fontSize\}/);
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

test("Arabic and optional translation rich-text fields save revisions without losing retry identity", async () => {
  assert.match(webEditor, /RichTextEditor label="Arabic content" value=\{form\.textArabic\} document=\{form\.richTextArabic\}/);
  assert.match(webEditor, /RichTextEditor label="English translation \(optional\)" value=\{form\.textEnglish\}/);
  assert.match(webEditor, /RichTextEditor label="Kannada translation \(optional\)" value=\{form\.textKannada\}/);
  assert.match(webEditor, /setCreatedTarget\(\{ contentId: targetContentId, revisionId: targetRevision \}\)/);
  assert.match(webEditor, /isEdit \? `\/api\/admin\/devotionals\/\$\{activeContentId\}` : "\/api\/admin\/devotionals"/);
  assert.match(webEditor, /setSavedForm\(\{ \.\.\.form, displayOrder: String\(Number\(form\.displayOrder\)\) \}\)/);
  assert.match(webEditor, /router\.push\(devotionalAdminSaveDestination\(\{ published: true, succeeded: true, returnTo: safeReturnTo \}\)\)/);
  assert.match(webEditor, /Your entry remains here so you can review it and retry Publish/);
});

test("source PDF viewer requires a persisted path and list return state includes filters and cursors", async () => {
  const pdf = await readFile(new URL("../src/components/devotionals/DevotionalOriginalPdf.jsx", import.meta.url), "utf8");
  const adminPage = await readFile(new URL("../src/app/admin/devotionals/page.jsx", import.meta.url), "utf8");
  assert.match(webEditor, /typeof sourceMetadata\?\.sourcePdfPath === "string" && sourceMetadata\.sourcePdfPath\.trim\(\)/);
  assert.match(pdf, /getBlob\(ref\(storage, sourcePdfPath\)\)/);
  assert.doesNotMatch(pdf, /devotional-originals\/\$\{contentId\}\/original\.pdf/);
  assert.match(adminPage, /params\.set\("cursors", JSON\.stringify\(cursorStack\)\)/);
  assert.match(adminPage, /searchParams\.get\("status"\)/);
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
