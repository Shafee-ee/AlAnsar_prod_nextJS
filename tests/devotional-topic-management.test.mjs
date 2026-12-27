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

  assert.match(desktop, /setForm\(\{ \.\.\.topic, displayOrder: String\(topic\.displayOrder\) \}\)/);
  assert.match(desktop, /Category<select disabled=\{topics\.some/);
  assert.match(desktop, /name="Topic ID"|Topic ID/);
  assert.match(desktop, /type="number" min="1"/);
  assert.match(mobile, /setTopicForm\(\{ \.\.\.item, displayOrder: String\(item\.displayOrder\) \}\)/);
  assert.match(mobile, /disabled=\{Boolean\(topicForm\.topicRevision\)\}/);
  assert.match(mobile, /var\(--mobile-surface\)/);
  assert.match(mobile, /duplicateTopic:.*ಈ ವರ್ಗ/);
  assert.match(createRoute, /hasDuplicateTopicName/);
  assert.match(updateRoute, /hasDuplicateTopicName/);
  assert.match(updateRoute, /publishDevotionalTopicChange/);
});
