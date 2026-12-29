import test from "node:test";
import assert from "node:assert/strict";
import { parseMoulidPaste, parseMoulidText, serializeMoulidBlocks, validateMoulidBlocks } from "../src/lib/devotionalStructure.js";

test("manual Moulid paste restores prose paragraphs and grouped paired Baith rows", () => {
  const blocks = parseMoulidPaste({ text: "بسم الله الرحمن الرحيم\nالحمد لله رب العالمين\n\nيمين أول\tيسار أول\nيمين ثان\tيسار ثان\n\nدعاء الختام" });
  assert.deepEqual(blocks, [
    { type: "prose", text: "بسم الله الرحمن الرحيم\nالحمد لله رب العالمين" },
    { type: "baith", rows: [
      { right: "يمين أول", left: "يسار أول", chorus: false },
      { right: "يمين ثان", left: "يسار ثان", chorus: false },
    ] },
    { type: "prose", text: "دعاء الختام" },
  ]);
});

test("Moulid parser keeps prose and detects paired tab-separated verses", () => {
  const blocks = parseMoulidText("مقدمة النص\n\nبيت أول\tبيت ثانٍ\nبيت ثالث\tبيت رابع");
  assert.deepEqual(blocks, [
    { type: "prose", text: "مقدمة النص" },
    { type: "baith", rows: [
      { right: "بيت أول", left: "بيت ثانٍ", chorus: false },
      { right: "بيت ثالث", left: "بيت رابع", chorus: false },
    ] },
  ]);
  assert.equal(serializeMoulidBlocks(blocks), "مقدمة النص\n\nبيت أول\tبيت ثانٍ\nبيت ثالث\tبيت رابع");
});

test("Moulid parser recognizes clearly separated pipe verse pairs", () => {
  assert.deepEqual(parseMoulidText("يمين | يسار\nيمين 2 | يسار 2")[0].rows.map(({ right, left }) => [right, left]), [["يمين", "يسار"], ["يمين 2", "يسار 2"]]);
});

test("structured Moulid blocks validate and reject malformed rows", () => {
  assert.equal(validateMoulidBlocks([{ type: "baith", rows: [{ left: "أ", right: "ب", chorus: true }] }]).valid, true);
  assert.equal(validateMoulidBlocks([{ type: "baith", rows: [{ left: "أ", right: "", chorus: "yes" }] }]).valid, false);
});

test("rich formatting companions validate while prose and paired verse text stay canonical", () => {
  const richText = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "پڑھیں", marks: [{ type: "bold" }] }] }] };
  const richVerse = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "يمين" }] }] };
  const blocks = [
    { type: "prose", text: "پڑھیں", richText },
    { type: "baith", rows: [{ left: "يمين", right: "يسار", richTextLeft: richVerse, chorus: false }] },
  ];
  assert.equal(validateMoulidBlocks(blocks).valid, true);
  assert.equal(validateMoulidBlocks([{ ...blocks[0], richText: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "different" }] }] } }]).valid, false);
  assert.equal(serializeMoulidBlocks(blocks), "پڑھیں\n\nيسار\tيمين");
});

test("serialized Baith rows preserve right-first reading order and stored left/right values", () => {
  const blocks = [{ type: "baith", rows: [{ right: "right half", left: "left half", chorus: true }] }];
  assert.equal(serializeMoulidBlocks(blocks), "right half\tleft half");
  assert.deepEqual(blocks[0].rows[0], { right: "right half", left: "left half", chorus: true });
});

test("Baith halves keep independent pastel backgrounds with a legacy-safe default", () => {
  const blocks = [{ type: "baith", rows: [{ right: "يمين", left: "يسار", chorus: true, backgroundColorRight: "#E0F2FE", backgroundColorLeft: "#DCFCE7" }] }];
  assert.equal(validateMoulidBlocks(blocks).valid, true);
  assert.equal(validateMoulidBlocks([{ type: "baith", rows: [{ right: "يمين", left: "يسار", backgroundColorRight: "red" }] }]).valid, false);
  assert.equal(validateMoulidBlocks([{ type: "baith", rows: [{ right: "يمين", left: "يسار" }] }]).valid, true);
});
