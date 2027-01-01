import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Editor, Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import { Color, FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import {
  normalizeDevotionalRichContent,
  normalizeRichTextDocument,
  plainTextToRichTextDocument,
  prepareRichTextChange,
  richTextFontSizeToEm,
  richTextDocumentToPlainText,
  validateRichTextDocument,
} from "../src/lib/richText.js";
import { createRichTextEditorExtensions } from "../src/lib/richTextEditorExtensions.js";
import { devotionalReaderText, devotionalTranslationText, hasDevotionalTranslation } from "../src/lib/devotionalReaderText.js";
import { adaptiveDevotionalFontSize, countArabicLetters, FULL_PAGE_DEVOTIONAL_CATEGORY_IDS, isFullPageDevotionalCategory, isShortArabicPassage } from "../src/lib/devotionalTypography.js";

function createRichEditor(content) {
  return new Editor({
    element: null,
    extensions: createRichTextEditorExtensions(),
    content,
  });
}

function findTextNode(node) {
  if (node?.type === "text") return node;
  for (const child of node?.content || []) {
    const found = findTextNode(child);
    if (found) return found;
  }
  return null;
}

test("rich text extracts synchronized plain text from supported paragraphs and lists", () => {
  const document = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2, direction: "rtl" }, content: [{ type: "text", text: "عنوان", marks: [{ type: "bold" }] }] },
      { type: "paragraph", attrs: { direction: "ltr", textAlign: "justify" }, content: [{ type: "text", text: "English" }, { type: "hardBreak" }, { type: "text", text: "text" }] },
      { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "One" }] }] }, { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Two" }] }] }] },
    ],
  };
  assert.equal(validateRichTextDocument(document).valid, true);
  assert.equal(richTextDocumentToPlainText(document), "عنوان\nEnglish\ntext\nOne\nTwo");
  const normalized = normalizeDevotionalRichContent({ textArabic: "old", richTextArabic: document });
  assert.equal(normalized.textArabic, "عنوان\nEnglish\ntext\nOne\nTwo");
});

test("legacy plain strings convert to editable paragraphs without changing their text", () => {
  const legacy = "دعاء\nSecond line";
  const document = plainTextToRichTextDocument(legacy);
  assert.equal(richTextDocumentToPlainText(document), legacy);
});

test("admin font sizes remain proportional to the public reader size control", () => {
  assert.equal(richTextFontSizeToEm("28px"), "1.4em");
  assert.equal(richTextFontSizeToEm("20px"), "1em");
  assert.equal(richTextFontSizeToEm("auto"), null);
  const scale = Number.parseFloat(richTextFontSizeToEm("28px"));
  assert.equal(26 * scale, 36.4);
  assert.equal(40 * scale, 56);
});

test("devotional typography adapts short and long text without changing the saved baseline", () => {
  assert.equal(countArabicLetters("اَلسَّلَامُ عليكم"), 11);
  assert.equal(adaptiveDevotionalFontSize(26, "دعاء"), 33.8);
  assert.equal(adaptiveDevotionalFontSize(32, "دعاء"), 41.6);
  assert.equal(isShortArabicPassage("دعاء"), true);
  assert.equal(isShortArabicPassage("ا".repeat(150)), false);
  assert.equal(adaptiveDevotionalFontSize(26, "ا".repeat(300)), 26);
  assert.equal(adaptiveDevotionalFontSize(26, "ا".repeat(500)), 26);
  assert.equal(adaptiveDevotionalFontSize(26, "ا".repeat(501)), 23.4);
  assert.equal(adaptiveDevotionalFontSize(26, "ا".repeat(594)), 23.4);
  assert.equal(adaptiveDevotionalFontSize(26, "ا".repeat(700)), 23.4);
  assert.equal(adaptiveDevotionalFontSize(46, "دعاء"), 46);
  assert.equal(adaptiveDevotionalFontSize(18, "ا".repeat(700)), 18);
});

test("all requested non-Moulid categories use the full-page reader scope", () => {
  assert.deepEqual(FULL_PAGE_DEVOTIONAL_CATEGORY_IDS, ["adkar", "dua", "swalath", "prayer", "qasida-baith", "rathib-mala", "jalsa", "hajj-umrah", "ramadan", "zakat"]);
  for (const categoryId of FULL_PAGE_DEVOTIONAL_CATEGORY_IDS) assert.equal(isFullPageDevotionalCategory(categoryId), true, categoryId);
  assert.equal(isFullPageDevotionalCategory("moulid"), false);
});

test("Dua copy and share text include the selected translation while preserving Arabic", () => {
  const entry = { categoryId: "dua", textArabic: "دعاء", textEnglish: "English meaning", textKannada: "ಕನ್ನಡ ಅರ್ಥ" };
  assert.equal(devotionalReaderText(entry, "en"), "دعاء\n\nEnglish meaning");
  assert.equal(devotionalReaderText(entry, "kn"), "دعاء\n\nಕನ್ನಡ ಅರ್ಥ");
});

test("selected translation availability supports rich-only data and does not fall back", () => {
  const englishRich = plainTextToRichTextDocument("Formatted English meaning");
  const kannadaRich = plainTextToRichTextDocument("ಶೈಲಿಯ ಕನ್ನಡ ಅರ್ಥ");
  const englishOnly = { textArabic: "دعاء", richTextEnglish: englishRich };
  const kannadaOnly = { textArabic: "دعاء", richTextKannada: kannadaRich };
  const empty = { textEnglish: "  ", richTextEnglish: plainTextToRichTextDocument("\n") };

  assert.equal(hasDevotionalTranslation(englishOnly, "en"), true);
  assert.equal(hasDevotionalTranslation(englishOnly, "kn"), false);
  assert.equal(devotionalTranslationText(englishOnly, "en"), "Formatted English meaning");
  assert.equal(hasDevotionalTranslation(kannadaOnly, "kn"), true);
  assert.equal(hasDevotionalTranslation(kannadaOnly, "en"), false);
  assert.equal(devotionalReaderText({ categoryId: "dua", ...englishOnly }, "en"), "دعاء\n\nFormatted English meaning");
  assert.equal(hasDevotionalTranslation(empty, "en"), false);
  assert.equal(devotionalTranslationText(englishOnly, "ar"), "");
});

test("rich content rejects unsupported nodes, directions, style values and oversized documents", () => {
  for (const document of [
    { type: "doc", content: [{ type: "html", content: [] }] },
    { type: "doc", content: [{ type: "paragraph", attrs: { direction: "javascript" }, content: [] }] },
    { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "textStyle", attrs: { color: "red" } }] }] }] },
  ]) assert.equal(validateRichTextDocument(document).valid, false);
  assert.throws(() => normalizeDevotionalRichContent({ textArabic: "safe", richTextArabic: { type: "doc", content: [{ type: "image" }] } }), /invalid/);
  const failedChange = prepareRichTextChange({ type: "doc", content: [{ type: "image" }] });
  assert.equal(failedChange.valid, false);
  assert.ok(failedChange.errors.length > 0);
  assert.equal(Object.hasOwn(failedChange, "text"), false);
  assert.equal(prepareRichTextChange(plainTextToRichTextDocument("keep existing text")).text, "keep existing text");
});

test("Tiptap colour and size transactions keep Arabic, English and Kannada JSON and plain text", () => {
  const samples = ["اللَّهُمَّ اغْفِرْ لِي", "Allah forgive me", "ಅಲ್ಲಾಹ್ ಕ್ಷಮಿಸು"];
  for (const text of samples) {
    const createEditor = () => new Editor({
      element: null,
      extensions: createRichTextEditorExtensions(),
      content: plainTextToRichTextDocument(text),
    });
    const editor = createEditor();
    const before = editor.getJSON();
    const plainBefore = editor.state.doc.textContent;
    editor.commands.setTextSelection({ from: 1, to: Math.min(6, editor.state.doc.content.size - 1) });
    editor.commands.setColor("#7F20C0");
    const colourDocument = editor.getJSON();
    const plainAfterColour = richTextDocumentToPlainText(colourDocument);
    assert.equal(validateRichTextDocument(colourDocument).valid, true);
    assert.equal(plainAfterColour, plainBefore);
    const colourMark = colourDocument.content[0].content.find((node) => node.marks?.some((mark) => mark.type === "textStyle"));
    assert.equal(colourMark.marks.find((mark) => mark.type === "textStyle").attrs.color, "#7F20C0");
    assert.equal(colourMark.marks.find((mark) => mark.type === "textStyle").attrs.fontSize, null);
    editor.commands.setFontSize("28px");
    const sizedDocument = editor.getJSON();
    const plainAfterSize = richTextDocumentToPlainText(sizedDocument);
    assert.equal(validateRichTextDocument(sizedDocument).valid, true);
    assert.equal(plainAfterSize, plainBefore);
    const styleMark = sizedDocument.content[0].content.find((node) => node.marks?.some((mark) => mark.type === "textStyle"));
    assert.equal(styleMark.marks.find((mark) => mark.type === "textStyle").attrs.fontSize, "28px");
    assert.equal(richTextDocumentToPlainText(before), plainBefore);
    editor.destroy();

    const sizeOnlyEditor = createEditor();
    sizeOnlyEditor.commands.setTextSelection({ from: 1, to: Math.min(6, sizeOnlyEditor.state.doc.content.size - 1) });
    sizeOnlyEditor.commands.setFontSize("28px");
    const sizeOnlyDocument = sizeOnlyEditor.getJSON();
    assert.equal(validateRichTextDocument(sizeOnlyDocument).valid, true);
    assert.equal(richTextDocumentToPlainText(sizeOnlyDocument), text);
    assert.equal(sizeOnlyDocument.content[0].content[0].marks[0].attrs.color, null);
    sizeOnlyEditor.destroy();
  }
});

test("actual Tiptap list conversions retain text, marks and ordered-list defaults", () => {
  const editor = createRichEditor(plainTextToRichTextDocument("Preserve this text"));
  editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
  editor.commands.toggleBold();
  editor.commands.setColor("#7F20C0");
  const originalText = richTextDocumentToPlainText(editor.getJSON());

  assert.equal(editor.commands.toggleBulletList(), true);
  const bullet = editor.getJSON();
  assert.equal(validateRichTextDocument(bullet).valid, true);
  assert.equal(richTextDocumentToPlainText(bullet), originalText);
  assert.equal(findTextNode(bullet).marks.some((mark) => mark.type === "bold"), true);

  assert.equal(editor.commands.toggleOrderedList(), true);
  const ordered = editor.getJSON();
  assert.deepEqual({ ...ordered.content[0].attrs }, { start: 1, type: null });
  assert.equal(validateRichTextDocument(ordered).valid, true);
  assert.equal(richTextDocumentToPlainText(ordered), originalText);
  assert.equal(findTextNode(ordered).marks.some((mark) => mark.type === "textStyle"), true);

  assert.equal(editor.commands.liftListItem("listItem"), true);
  const paragraph = editor.getJSON();
  assert.equal(validateRichTextDocument(paragraph).valid, true);
  assert.equal(richTextDocumentToPlainText(paragraph), originalText);
  assert.equal(findTextNode(paragraph).marks.some((mark) => mark.type === "bold"), true);
  assert.equal(findTextNode(paragraph).marks.some((mark) => mark.type === "textStyle"), true);
  editor.destroy();
});

test("every supported Tiptap node and mark serializes into the validation schema", () => {
  const editor = createRichEditor(plainTextToRichTextDocument("Audit marks"));
  editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
  for (const [command, args] of [
    ["toggleBold", []], ["toggleItalic", []], ["toggleUnderline", []],
    ["setHighlight", [{ color: "#FFF1A6" }]], ["setColor", ["#013783"]], ["setFontSize", ["28px"]],
  ]) {
    assert.equal(editor.commands[command](...args), true, command);
    const document = editor.getJSON();
    assert.equal(validateRichTextDocument(document).valid, true, `${command}: ${JSON.stringify(document)}`);
    assert.equal(richTextDocumentToPlainText(document), "Audit marks");
  }

  assert.equal(editor.commands.setHeading({ level: 2 }), true);
  assert.equal(validateRichTextDocument(editor.getJSON()).valid, true, "heading defaults");
  assert.equal(editor.commands.setTextAlign("justify"), true);
  assert.equal(validateRichTextDocument(editor.getJSON()).valid, true, "alignment attrs");
  assert.equal(editor.commands.updateAttributes("heading", { direction: "rtl" }), true);
  assert.equal(validateRichTextDocument(editor.getJSON()).valid, true, "direction attrs");
  assert.equal(editor.commands.setParagraph(), true);
  editor.commands.setTextSelection({ from: 1, to: 1 });
  assert.equal(editor.commands.setHardBreak(), true);
  assert.equal(validateRichTextDocument(editor.getJSON()).valid, true, "hardBreak node");
  editor.destroy();
});

test("previous and Word-pasted rich JSON normalizes unsupported formatting without losing Arabic text", () => {
  const legacyDirection = Extension.create({
    name: "richTextDirection",
    addGlobalAttributes() { return [{ types: ["paragraph", "heading"], attributes: { direction: { default: null } } }]; },
  });
  const arabic = "مِنِّي رَبِّي وَنَجِّنِي، الحمدُ لِلَّٰهِ!";
  const editor = new Editor({
    element: null,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Highlight.configure({ multicolor: true }), TextStyle, Color, FontSize, FontFamily,
      TextAlign.configure({ types: ["paragraph", "heading"], alignments: ["left", "center", "right", "justify"] }),
      legacyDirection,
    ],
    content: { type: "doc", content: [
      { type: "paragraph", attrs: { direction: "rtl", textAlign: "justify" }, content: [{ type: "text", text: arabic, marks: [
        { type: "strike" },
        { type: "textStyle", attrs: { color: "rgb(31, 73, 125)", fontSize: "14pt", fontFamily: "Calibri" } },
        { type: "highlight", attrs: { color: "yellow" } },
      ] }] },
      { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "Word pasted words." }] }] },
    ] },
  });
  const generated = editor.getJSON();
  assert.equal(validateRichTextDocument(generated).valid, false);
  assert.ok(generated.content[0].content[0].marks.some((mark) => mark.type === "strike"));
  assert.equal(generated.content[0].content[0].marks.find((mark) => mark.type === "textStyle").attrs.color, "rgb(31, 73, 125)");
  assert.equal(generated.content[1].type, "blockquote");
  generated.content[0].attrs.marginLeft = "720";

  const change = prepareRichTextChange(generated);
  assert.equal(change.valid, true, JSON.stringify(change.errors));
  assert.equal(change.text, `${arabic}\nWord pasted words.`);
  assert.equal(richTextDocumentToPlainText(change.document), change.text);
  assert.equal(change.document.content[0].attrs.direction, "rtl");
  assert.equal(change.document.content[0].attrs.textAlign, "justify");
  assert.equal(change.document.content[0].attrs.marginLeft, undefined);
  assert.deepEqual(change.document.content[0].content[0].marks, [
    { type: "textStyle", attrs: { color: "#1F497D", fontSize: "19px" } },
    { type: "highlight", attrs: { color: "#FFFF00" } },
  ]);
  editor.destroy();
});

test("pasted Word style normalization retains English and Kannada translation text", () => {
  for (const text of ["Allah, forgive me!", "ಅಲ್ಲಾಹ್, ನನಗೆ ಕ್ಷಮಿಸು!"]) {
    const changed = prepareRichTextChange({ type: "doc", content: [{
      type: "paragraph", attrs: { direction: "ltr", textAlign: "center", msoTextIndent: "24pt" },
      content: [{ type: "text", text, marks: [
        { type: "strike" },
        { type: "textStyle", attrs: { color: "rgb(0, 51, 153)", fontSize: "11pt", fontFamily: "Arial" } },
      ] }],
    }] });
    assert.equal(changed.valid, true, text);
    assert.equal(changed.text, text);
    assert.equal(validateRichTextDocument(changed.document).valid, true);
  }
});

test("editor schema excludes unsupported default StarterKit paste marks and block nodes", () => {
  const editor = createRichEditor(plainTextToRichTextDocument("Keep this Arabic: لَا إِلٰهَ إِلَّا اللّٰهُ"));
  assert.equal(editor.schema.marks.strike, undefined);
  assert.equal(editor.schema.marks.code, undefined);
  assert.equal(editor.schema.nodes.blockquote, undefined);
  assert.equal(editor.schema.nodes.codeBlock, undefined);
  assert.equal(editor.schema.nodes.horizontalRule, undefined);
  editor.destroy();
});

test("Arabic, English and Kannada emphasis commands serialize equivalent formatting marks", () => {
  for (const text of ["دعاء", "Prayer", "ಪ್ರಾರ್ಥನೆ"]) {
    const editor = new Editor({ element: null, extensions: createRichTextEditorExtensions(), content: plainTextToRichTextDocument(text) });
    editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
    editor.commands.toggleBold();
    editor.commands.toggleItalic();
    editor.commands.toggleUnderline();
    const document = editor.getJSON();
    const marks = document.content[0].content[0].marks.map((mark) => mark.type).sort();
    assert.deepEqual(marks, ["bold", "italic", "underline"]);
    assert.equal(richTextDocumentToPlainText(document), text);
    editor.destroy();
  }
});

test("shared editor exposes required controls and the renderer never inserts stored HTML", async () => {
  const editor = await readFile(new URL("../src/components/rich-text/RichTextEditor.jsx", import.meta.url), "utf8");
  const renderer = await readFile(new URL("../src/components/rich-text/RichTextContent.jsx", import.meta.url), "utf8");
  const devotionalEditor = await readFile(new URL("../src/components/devotionals/DevotionalEditor.jsx", import.meta.url), "utf8");
  const moulidEditor = await readFile(new URL("../src/components/devotionals/MoulidStructuredEditor.jsx", import.meta.url), "utf8");
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const reader = await readFile(new URL("../src/components/ArabicReader.jsx", import.meta.url), "utf8");
  for (const token of ["<Bold", "<Italic", "<Underline", "<Heading2", "<Heading3", "<List", "<ListOrdered", "Font size", "Text colour", "Highlight colour", "Align left", "Align center", "Align right", "Justify", "Set ${currentDirection", "Undo", "Redo", "Clear formatting"]) assert.ok(editor.includes(token), token);
  assert.match(editor, /Colour spectrum/);
  assert.match(editor, /HEX/);
  assert.match(editor, /reset to default/);
  assert.match(editor, /event\.key === "Escape"/);
  assert.match(editor, /event\.type === "pointerdown"/);
  assert.match(editor, /lastEmittedDocument/);
  assert.match(editor, /const change = prepareRichTextChange\(nextDocument\)/);
  assert.match(editor, /normalizeRichTextDocument\(document\)/);
  assert.match(editor, /if \(!change\.valid\)[\s\S]*?return;/);
  assert.match(editor, /role="alert"/);
  assert.match(editor, /Existing content was kept/);
  assert.match(editor, /Unsupported formatting was removed; text was preserved/);
  assert.match(editor, /onPick=\{\(color\) => editor\.chain\(\)\.setColor/);
  assert.doesNotMatch(editor, /onPick=\{\(color\) => editor\.chain\(\)\.focus\(\)\.setColor/);
  assert.match(editor, /#013783/);
  assert.match(devotionalEditor, /RichTextEditor label="Arabic content"/);
  assert.match(moulidEditor, /richTextRight/);
  assert.match(moulidEditor, /richTextLeft/);
  assert.match(editor, /immediatelyRender:\s*false/);
  assert.doesNotMatch(renderer, /dangerouslySetInnerHTML|innerHTML/);
  assert.match(renderer, /validateRichTextDocument\(document\)/);
  assert.doesNotMatch(renderer, /ignoreInline/);
  assert.match(renderer, /if \(attrs\.color\) style\.color = attrs\.color/);
  assert.match(renderer, /if \(attrs\.fontSize\) style\.fontSize = richTextFontSizeToEm\(attrs\.fontSize\)/);
  assert.match(reader, /isMoulidReader \|\| \(isFullPageDevotionalCategory\(entry\.categoryId\) && !hasStructuredBlocks\)/);
  assert.doesNotMatch(reader, /ignoreInline/);
  assert.match(reader, /style=\{shortArabicPassage \? \{ fontWeight: 600 \} : undefined\}/);
  assert.match(reader, /adaptiveDevotionalFontSize\(fontSize, entry\.textArabic\)/);
  assert.match(reader, /pane\.scrollTop = Math\.max\(0, \(pane\.scrollHeight - pane\.clientHeight\) \* ratio\)/);
  assert.match(reader, /getDevotionalCounterProgress\(progressById, entry\.contentId\)/);
  assert.match(reader, /incrementDevotionalCounter\(progressById, entry\.contentId, dateKey\)/);
  assert.match(reader, /aria-expanded=\{activePanel === item\.id\}/);
  assert.match(reader, /aria-controls=\{activePanel === item\.id \? `devotional-\$\{item\.id === "recitations"/);
  assert.match(reader, /id="devotional-recitation-panel" aria-label=/);
  assert.match(reader, /Personal target \(optional\).*?<input type="text" inputMode="numeric"/s);
  assert.match(reader, /aria-pressed=\{progress\.hapticsEnabled\} onClick=\{\(\) => void updateState\(\{ devotionalProgressById: setDevotionalCounterHaptics/);
  assert.match(reader, /Close recitations panel/);
  assert.match(reader, /setFocusMode\(\(active\) => !active\)/);
  assert.match(reader, /setRemindersOpen\(true\)/);
  assert.match(reader, /const target = isFullPageReader \? readingContentRef\.current : window/);
  assert.match(reader, /ref=\{isFullPageReader \? readingContentRef : undefined\}/);
  assert.match(styles, /\.app-container:has\(\.al-fullpage-reader\) \.app-bottom-nav \{ display: none; \}/);
  assert.match(reader, /pb-\[var\(--mobile-safe-bottom\)\]/);
  assert.match(styles, /--reader-navigation-height: calc\(53px \+ var\(--mobile-safe-bottom\)\)/);
  assert.match(styles, /\.app-container:has\(\.al-fullpage-reader\) \.app-with-bottom-nav > :first-child:not\(\.app-bottom-nav\) \{[\s\S]*?padding: 0;/);
  assert.match(styles, /Markazi Text/);
  assert.match(styles, /font-weight: 400 700/);
  assert.match(styles, /font-synthesis: weight style/);
  assert.match(styles, /text-underline-offset: 0\.16em/);
});
