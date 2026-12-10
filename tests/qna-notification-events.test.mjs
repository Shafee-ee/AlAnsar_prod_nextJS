import assert from "node:assert/strict";
import { test } from "node:test";
import { qnaNotification } from "../src/lib/qnaNotificationEvents.js";
import { notificationAudience } from "../src/lib/notificationRecipients.js";
import { notificationDestination, notificationMessage } from "../src/lib/notificationMessage.js";
import { QNA_NOTIFICATION_EVENTS } from "../src/lib/notificationEvents.js";
import { escapeHtml } from "../src/lib/email.js";

const questionId = "aw_stage44_question";

test("Q&A event contracts use safe audiences, destinations and bilingual content", () => {
  const cases = [
    ["qna.review", { kind: "roles", roles: ["admin", "superadmin"] }, "question_submitted", "/app/staff/qa/aw_stage44_question"],
    ["qna.assignment", { kind: "assignment", uid: "ustaad_stage44" }, "reassigned", "/app/staff/assignments/aw_stage44_question"],
    ["qna.owner-update", { kind: "owner", uid: "user_stage44" }, "rejected", "/app/submitted/aw_stage44_question"],
    ["qna.answer-published", { kind: "owner", uid: "user_stage44" }, "answer_published", "/app/submitted/aw_stage44_question"],
  ];
  for (const [type, audience, variant, destination] of cases) {
    const event = qnaNotification({ id: `stage44-${variant}`, type, questionId, audience, variant, expectedStatus: "answer_submitted" });
    assert.deepEqual(notificationAudience(event), audience);
    const message = notificationMessage(event);
    assert.equal(message.destination, destination);
    assert.ok(message.content.en.title && message.content.en.body);
    assert.ok(message.content.kn.title && message.content.kn.body);
    assert.doesNotMatch(JSON.stringify(event), /answer_en|answer_kn|question_original|internal|email|phone/);
  }
  assert.equal(notificationDestination({ kind: "owner-question", id: "https://evil.invalid" }), null);
});

test("Q&A event subjects remain stable and retry-safe", () => {
  const first = qnaNotification({ id: "stage44-dedup", type: "qna.review", questionId, audience: { kind: "roles", roles: ["admin"] }, variant: "answer_submitted", recordedAt: 123 });
  const retry = qnaNotification({ id: "stage44-dedup", type: "qna.review", questionId, audience: { kind: "roles", roles: ["admin"] }, variant: "answer_submitted", recordedAt: 123 });
  assert.deepEqual(retry, first);
  assert.equal(first.payload.expectedStatus, undefined);
  assert.deepEqual(first.channels, ["in-app", "fcm"]);
});

test("Q&A processor allowlist and email projection stay private", () => {
  assert.deepEqual(QNA_NOTIFICATION_EVENTS, ["qna.review", "qna.assignment", "qna.owner-update", "qna.answer-published"]);
  assert.equal(escapeHtml(`<script>alert("x")</script>`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
});
