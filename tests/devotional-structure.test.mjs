import test from "node:test";
import assert from "node:assert/strict";
import { parseMoulidText, serializeMoulidBlocks, validateMoulidBlocks } from "../src/lib/devotionalStructure.js";

test("Moulid parser keeps prose and detects paired tab-separated verses", () => {
  const blocks = parseMoulidText("مقدمة النص\n\nبيت أول\tبيت ثانٍ\nبيت ثالث\tبيت رابع");
  assert.deepEqual(blocks, [
    { type: "prose", text: "مقدمة النص" },
    { type: "baith", rows: [
      { left: "بيت أول", right: "بيت ثانٍ", chorus: false },
      { left: "بيت ثالث", right: "بيت رابع", chorus: false },
    ] },
  ]);
  assert.equal(serializeMoulidBlocks(blocks), "مقدمة النص\n\nبيت أول\tبيت ثانٍ\nبيت ثالث\tبيت رابع");
});

test("Moulid parser recognizes clearly separated pipe verse pairs", () => {
  assert.deepEqual(parseMoulidText("يمين | يسار\nيمين 2 | يسار 2")[0].rows.map(({ left, right }) => [left, right]), [["يمين", "يسار"], ["يمين 2", "يسار 2"]]);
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
  assert.equal(serializeMoulidBlocks(blocks), "پڑھیں\n\nيمين\tيسار");
});
