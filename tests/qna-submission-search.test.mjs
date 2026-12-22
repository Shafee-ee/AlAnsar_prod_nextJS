import assert from "node:assert/strict";
import test from "node:test";
import { hasQnaSubmissionInsufficiencyConfirmation, qnaSubmissionMatches } from "../src/lib/qnaSubmissionSearch.js";

const question = (id, answer = undefined) => ({ id, question: `Question ${id}`, ...(answer ? { answer } : {}) });

test("normalizes suggestions-only results", () => {
  assert.deepEqual(qnaSubmissionMatches({ suggestions: [question("a", "Answer A")] }), [question("a", "Answer A")]);
});

test("normalizes bestMatch-only and related-only results", () => {
  assert.deepEqual(qnaSubmissionMatches({ bestMatch: question("b", "Answer B") }), [question("b", "Answer B")]);
  assert.deepEqual(qnaSubmissionMatches({ related: [question("c")] }), [question("c")]);
});

test("combines and deduplicates result shapes in relevance order", () => {
  const a = question("a", "Answer A");
  const b = question("b", "Answer B");
  const c = question("c");
  assert.deepEqual(qnaSubmissionMatches({ suggestions: [a, b], bestMatch: a, related: [b, c] }), [a, b, c]);
});

test("no-match and malformed search results have no matches", () => {
  assert.deepEqual(qnaSubmissionMatches({ success: true, noMatch: true }), []);
  assert.deepEqual(qnaSubmissionMatches({ success: false, suggestions: [question("a")] }), []);
  assert.deepEqual(qnaSubmissionMatches(null), []);
});

test("submission contract requires an explicit true insufficiency confirmation", () => {
  assert.equal(hasQnaSubmissionInsufficiencyConfirmation({ answersInsufficient: true }), true);
  assert.equal(hasQnaSubmissionInsufficiencyConfirmation({}), false);
  assert.equal(hasQnaSubmissionInsufficiencyConfirmation({ answersInsufficient: false }), false);
  assert.equal(hasQnaSubmissionInsufficiencyConfirmation({ answersInsufficient: "true" }), false);
});
