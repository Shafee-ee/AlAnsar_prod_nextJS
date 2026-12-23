import assert from "node:assert/strict";
import test from "node:test";
import { isObsoleteStaffReviewNotice, isRejectedAnswer, isRejectedQuestion, splitStaffQuestions, STAFF_QUEUE_FILTER_STATUSES } from "../src/lib/qnaWorkflow.js";

test("rejected questions are separate from rejected answers awaiting revision", () => {
  const rejectedQuestion = { id: "question", status: "rejected", answer_status: null, rejectionReason: "Out of scope" };
  const rejectedAnswer = { id: "answer", status: "rejected", answer_status: "rejected", revisionComment: "Please revise" };
  const pending = { id: "pending", status: "pending_review" };
  assert.equal(isRejectedQuestion(rejectedQuestion), true);
  assert.equal(isRejectedAnswer(rejectedQuestion), false);
  assert.equal(isRejectedQuestion(rejectedAnswer), false);
  assert.equal(isRejectedAnswer(rejectedAnswer), true);
  assert.ok(STAFF_QUEUE_FILTER_STATUSES.includes("rejected"));
  assert.deepEqual(splitStaffQuestions([rejectedQuestion, rejectedAnswer, pending]), { active: [rejectedAnswer, pending], rejected: [rejectedQuestion] });
});

test("obsolete staff notices preserve owner closure and rejected answer revision notices", () => {
  const rejectedQuestion = { status: "rejected", answer_status: null };
  const rejectedAnswer = { status: "rejected", answer_status: "rejected" };
  assert.equal(isObsoleteStaffReviewNotice("qna.review", rejectedQuestion), true);
  assert.equal(isObsoleteStaffReviewNotice("question_pending", rejectedQuestion), true);
  assert.equal(isObsoleteStaffReviewNotice("qna.owner-update", rejectedQuestion), false);
  assert.equal(isObsoleteStaffReviewNotice("qna.review", rejectedAnswer), false);
});
