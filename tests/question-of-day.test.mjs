import assert from "node:assert/strict";
import test from "node:test";
import {
  eligibleQuestion,
  istDateKey,
  selectQuestionOfDay,
} from "../src/lib/questionOfDayCore.js";
import {
  QUESTION_OF_DAY_INITIAL_STATE,
  questionOfDayFailure,
  questionOfDaySuccess,
} from "../src/lib/questionOfDayClientState.js";
import { readFile } from "node:fs/promises";

const qna = (id, overrides = {}) => ({
  id,
  data: {
    status: "published",
    visibility: "public",
    question_en: `Question ${id}`,
    question_kn: `ಪ್ರಶ್ನೆ ${id}`,
    answer_en: `Answer ${id}`,
    answer_kn: `ಉತ್ತರ ${id}`,
    ...overrides,
  },
});

test("Question of the Day uses the IST civil date", () => {
  assert.equal(istDateKey(new Date("2026-12-16T18:31:00Z")), "2026-12-17");
  assert.equal(istDateKey(new Date("2026-12-17T18:29:00Z")), "2026-12-17");
});

test("Question of the Day excludes unpublished and incomplete entries", () => {
  assert.equal(eligibleQuestion(qna("published").data), true);
  assert.equal(eligibleQuestion(qna("legacy", { status: undefined }).data), true);
  assert.equal(eligibleQuestion(qna("active", { status: "active" }).data), true);
  assert.equal(eligibleQuestion(qna("draft", { status: "draft" }).data), false);
  assert.equal(eligibleQuestion(qna("missing", { answer_en: "" }).data), true);
  assert.equal(
    eligibleQuestion(qna("private", { visibility: "private" }).data),
    false,
  );
});

test("empty selection and request failures map to explicit client states", () => {
  assert.deepEqual(QUESTION_OF_DAY_INITIAL_STATE, { status: "loading", question: null });
  assert.deepEqual(questionOfDaySuccess({ available: false, question: null }), { status: "unavailable", question: null });
  assert.deepEqual(questionOfDaySuccess({ question: { id: "q1", question: "A question" } }), { status: "available", question: { id: "q1", question: "A question" } });
  assert.deepEqual(questionOfDayFailure(), { status: "error", question: null });
});

test("Question of the Day uses one valid configuration document path", async () => {
  const source = await readFile(new URL("../src/lib/questionOfDay.js", import.meta.url), "utf8");
  assert.match(source, /QUESTION_OF_DAY_CONFIG\s*=\s*`\$\{QUESTION_OF_DAY_COLLECTION\}\/config`/);
});

test("selection is deterministic and avoids recent entries when alternatives exist", () => {
  const candidates = [qna("one"), qna("two"), qna("three")];
  const first = selectQuestionOfDay(candidates, "2026-12-17", []);
  assert.equal(selectQuestionOfDay(candidates, "2026-12-17", []).id, first.id);
  assert.notEqual(
    selectQuestionOfDay(candidates, "2026-12-17", [first.id]).id,
    first.id,
  );
  assert.ok(selectQuestionOfDay([first], "2026-12-17", [first.id]));
});
