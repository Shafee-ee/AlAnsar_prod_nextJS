import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { hasDuplicateTopicName } from "../src/lib/devotionalTopics.js";

test("topic names are unique per category after whitespace and Unicode normalization", () => {
  const topics = [
    { topicId: "morning", categoryId: "adkar", labelEn: "Morning Adkar", labelKn: "ಬೆಳಗಿನ ಅದ್ಕಾರ್", active: true },
    { topicId: "hidden", categoryId: "adkar", labelEn: "Hidden name", labelKn: "ಮರೆಮಾಡಿದ ಹೆಸರು", active: false },
  ];
  assert.equal(hasDuplicateTopicName(topics, { categoryId: "adkar", labelEn: "  morning adkar  ", labelKn: "ಹೊಸ ಹೆಸರು" }), true);
  assert.equal(hasDuplicateTopicName(topics, { categoryId: "adkar", labelEn: "Different", labelKn: "ಬೆಳಗಿನ ಅದ್ಕಾರ್" }), true);
  assert.equal(hasDuplicateTopicName(topics, { categoryId: "dua", labelEn: "Morning Adkar", labelKn: "ಬೆಳಗಿನ ಅದ್ಕಾರ್" }), false);
  assert.equal(hasDuplicateTopicName(topics, { categoryId: "adkar", labelEn: "Hidden name", labelKn: "ಹೊಸ ಹೆಸರು" }), false);
  assert.equal(hasDuplicateTopicName(topics, { categoryId: "adkar", labelEn: "Morning Adkar", labelKn: "ಬೆಳಗಿನ ಅದ್ಕಾರ್" }, "morning"), false);
});

test("desktop and mobile topic managers keep stable IDs and publish edits through the topic workflow", async () => {
  const desktop = await readFile(new URL("../src/components/devotionals/DevotionalTopicManager.jsx", import.meta.url), "utf8");
  const mobile = await readFile(new URL("../src/app/app/features/devotionals/ManageDevotionalsScreen.jsx", import.meta.url), "utf8");
  const createRoute = await readFile(new URL("../src/app/api/admin/devotionals/topics/route.js", import.meta.url), "utf8");
  const updateRoute = await readFile(new URL("../src/app/api/admin/devotionals/topics/[topicId]/route.js", import.meta.url), "utf8");
  const publicationRetryRoute = await readFile(new URL("../src/app/api/admin/devotionals/topics/[topicId]/publication/route.js", import.meta.url), "utf8");
  const publicSync = await readFile(new URL("../src/app/app/features/devotionals/useDevotionalLibrary.js", import.meta.url), "utf8");

  assert.match(desktop, /setForm\(\{ \.\.\.topic \}\)/);
  assert.match(desktop, /Add topic/);
  assert.match(desktop, /English heading/);
  assert.match(desktop, /Kannada heading/);
  assert.doesNotMatch(desktop, /Topic ID|Topic order/);
  assert.match(mobile, /setTopicForm\(\{ \.\.\.item \}\)/);
  assert.match(mobile, /topicManagerOpen/);
  assert.doesNotMatch(mobile, /\{t\.topicId\}|\{t\.orderTopic\}/);
  assert.match(mobile, /var\(--mobile-surface\)/);
  assert.match(mobile, /duplicateTopic:.*ಈ ವರ್ಗ/);
  assert.match(createRoute, /hasDuplicateTopicName/);
  assert.match(updateRoute, /hasDuplicateTopicName/);
  assert.match(updateRoute, /publishDevotionalTopicChange/);
  assert.match(updateRoute, /topic was saved but its library update did not activate/);
  assert.match(publicationRetryRoute, /publishDevotionalTopicChange/);
  assert.match(desktop, /topic\.pendingPublication/);
  assert.match(mobile, /setPendingTopic\(nextTopics\.find\(\(item\) => item\.pendingPublication\) \|\| null\)/);
  assert.match(mobile, /Retry saved topic/);
  assert.match(mobile, /async function retryTopicPublication\(target = pendingTopic\)/);
  assert.match(mobile, /encodeURIComponent\(target\.topicId\)/);
  assert.match(publicSync, /fetch\("\/api\/devotionals\/manifest", \{ cache: "no-store" \}\)/);
  assert.match(publicSync, /currentSnapshot\?\.releaseId === manifest\.release\.releaseId/);
  assert.match(publicSync, /activateLocalDevotionalSnapshot\(next\)/);
});
