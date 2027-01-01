import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  devotionalEntryMatchesSearch,
  getDevotionalCategoryReturnState,
  getDevotionalTopicEntries,
  isDevotionalTopicGroupExpanded,
  groupDevotionalEntriesByTopic,
  searchDevotionalTopicGroups,
  sortDevotionalTopicEntries,
  toggleDevotionalTopicExpansion,
} from "../src/lib/devotionalListing.js";

const topics = [
  { categoryId: "ramadan", topicId: "fasting", labelEn: "Fasting", labelKn: "ಉಪವಾಸ", displayOrder: 2, active: true },
  { categoryId: "ramadan", topicId: "night", labelEn: "Night prayer", labelKn: "ರಾತ್ರಿ ಪ್ರಾರ್ಥನೆ", displayOrder: 1, active: true },
  { categoryId: "dua", topicId: "travel", labelEn: "Travel", labelKn: "ಪ್ರಯಾಣ", displayOrder: 1, active: true },
];

const entries = [
  { contentId: "unrelated", categoryId: "ramadan", topicId: "fasting", displayOrder: 1, headingEn: "Fasting dua" },
  { contentId: "r3", categoryId: "ramadan", topicId: "fasting", displayOrder: 4, headingEn: "Ramalan-03" },
  { contentId: "r1", categoryId: "ramadan", topicId: "fasting", displayOrder: 2, headingEn: "Ramalan-01" },
  { contentId: "night-1", categoryId: "ramadan", topicId: "night", displayOrder: 1, headingEn: "Night prayer" },
  { contentId: "r2", categoryId: "ramadan", topicId: "fasting", displayOrder: 3, headingEn: "Ramalan-02" },
  { contentId: "uncat", categoryId: "ramadan", topicId: null, displayOrder: 5, headingEn: "General remembrance" },
  { contentId: "travel", categoryId: "dua", topicId: "travel", displayOrder: 1, headingEn: "Travel dua" },
];

test("topic grouping follows topic order, keeps uncategorized entries and renders each entry once", () => {
  const groups = groupDevotionalEntriesByTopic(entries.filter((entry) => entry.categoryId === "ramadan"), topics, "ramadan");
  assert.deepEqual(groups.map((group) => group.topic?.topicId || "uncategorized"), ["night", "fasting", "uncategorized"]);
  assert.deepEqual(groups.flatMap((group) => group.entries.map((entry) => entry.contentId)).sort(), ["night-1", "r1", "r2", "r3", "unrelated", "uncat"].sort());
  assert.equal(groups.flatMap((group) => group.entries).length, 6);
});

test("numbered Ramadan series sorts naturally and remains consecutive within its topic", () => {
  const sorted = sortDevotionalTopicEntries(entries.filter((entry) => entry.topicId === "fasting"));
  const ids = sorted.map((entry) => entry.contentId);
  assert.deepEqual(ids.slice(ids.indexOf("r1"), ids.indexOf("r1") + 3), ["r1", "r2", "r3"]);
  const navigation = getDevotionalTopicEntries(entries, entries.find((entry) => entry.contentId === "r1"));
  assert.equal(navigation[navigation.findIndex((entry) => entry.contentId === "r1") + 1].contentId, "r2");
  assert.deepEqual(navigation.map((entry) => entry.contentId), ids);
});

test("explicit order remains canonical for unnumbered entries; uncategorized navigation is isolated", () => {
  const unnumbered = sortDevotionalTopicEntries([
    { contentId: "last", displayOrder: 9, headingEn: "Later" },
    { contentId: "first", displayOrder: 2, headingEn: "Earlier" },
  ]);
  assert.deepEqual(unnumbered.map((entry) => entry.contentId), ["first", "last"]);
  const uncategorized = getDevotionalTopicEntries(entries, entries.find((entry) => entry.contentId === "uncat"));
  assert.deepEqual(uncategorized.map((entry) => entry.contentId), ["uncat"]);
});

test("search matches entry content and can match topic headings in the listing", () => {
  assert.equal(devotionalEntryMatchesSearch(entries[0], "fasting"), true);
  assert.equal(devotionalEntryMatchesSearch(entries[0], "not present"), false);
  assert.ok(topics.some((topic) => `${topic.labelEn} ${topic.labelKn}`.toLowerCase().includes("ಉಪವಾಸ")));
  const groups = groupDevotionalEntriesByTopic(entries.filter((entry) => entry.categoryId === "ramadan"), topics, "ramadan");
  const matching = searchDevotionalTopicGroups(groups, "ಉಪವಾಸ");
  assert.equal(matching.length, 1);
  assert.equal(matching[0].topic.topicId, "fasting");
  assert.equal(matching[0].topicMatches, true);
  assert.equal(matching[0].visibleEntries.length, 4);
  assert.equal(getDevotionalTopicEntries(entries, entries.find((entry) => entry.contentId === "r1")).some((entry) => entry.contentId === "travel"), false);
});

test("fresh category state starts collapsed and topic toggles are independent by category", () => {
  const groups = groupDevotionalEntriesByTopic(entries.filter((entry) => entry.categoryId === "ramadan"), topics, "ramadan");
  const initialState = getDevotionalCategoryReturnState({
    selectedCategoryId: "ramadan",
    expandedTopicSectionsByCategory: { ramadan: ["ramadan:fasting"], dua: ["dua:travel"] },
  }, "ramadan");
  assert.equal(initialState.isReaderReturn, false);
  assert.deepEqual(initialState.expandedTopicKeys, []);
  assert.equal(isDevotionalTopicGroupExpanded(groups[0], {}), false);

  const expanded = toggleDevotionalTopicExpansion({ dua: ["dua:travel"] }, "ramadan", groups.map((group) => group.key), "ramadan:night");
  assert.deepEqual(expanded.ramadan, ["ramadan:night"]);
  assert.deepEqual(expanded.dua, ["dua:travel"]);
  assert.equal(isDevotionalTopicGroupExpanded(groups[0], expanded), true);
  assert.equal(isDevotionalTopicGroupExpanded(groups[1], expanded), false);
});

test("reader return restores that category's expansion, search and scroll without borrowing another category", () => {
  const restored = getDevotionalCategoryReturnState({
    devotionalReaderReturn: { categoryId: "ramadan", contentId: "r2" },
    selectedCategoryId: "ramadan",
    libraryReturnByCategory: {
      ramadan: { categorySearch: "Ramalan", libraryScrollY: 420 },
      dua: { categorySearch: "travel", libraryScrollY: 90 },
    },
    expandedTopicSectionsByCategory: { ramadan: ["ramadan:fasting"], dua: ["dua:travel"] },
    lastViewedEntryByCategory: { ramadan: "r2", dua: "travel" },
  }, "ramadan");
  assert.equal(restored.isReaderReturn, true);
  assert.equal(restored.categorySearch, "Ramalan");
  assert.equal(restored.libraryScrollY, 420);
  assert.equal(restored.lastViewedEntryId, "r2");
  assert.deepEqual(restored.expandedTopicKeys, ["ramadan:fasting"]);
});

test("search temporarily expands matching and last-viewed topics, then restores saved expansion when cleared", () => {
  const groups = groupDevotionalEntriesByTopic(entries.filter((entry) => entry.categoryId === "ramadan"), topics, "ramadan");
  const beforeSearch = { ramadan: ["ramadan:night"] };
  const results = searchDevotionalTopicGroups(groups, "Fasting dua", "r3");
  const fasting = results.find((group) => group.key === "ramadan:fasting");
  assert.equal(fasting.returnEntryMatch, true);
  assert.equal(isDevotionalTopicGroupExpanded(fasting, beforeSearch), true);
  assert.deepEqual(fasting.visibleEntries.map((entry) => entry.contentId).sort(), ["r3", "unrelated"]);

  const cleared = searchDevotionalTopicGroups(groups, "");
  assert.equal(isDevotionalTopicGroupExpanded(cleared.find((group) => group.key === "ramadan:fasting"), beforeSearch), false);
  assert.equal(isDevotionalTopicGroupExpanded(cleared.find((group) => group.key === "ramadan:night"), beforeSearch), true);
  assert.deepEqual(beforeSearch.ramadan, ["ramadan:night"]);
});

test("both category routes use collapsed defaults, return restoration and temporary search expansion", async () => {
  const [librarySource, dedicatedSource, readerSource] = await Promise.all([
    readFile(new URL("../src/app/app/features/devotionals/DevotionalLibrary.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/app/library/category/[categoryId]/page.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/app/library/[contentId]/page.jsx", import.meta.url), "utf8"),
  ]);
  for (const source of [librarySource, dedicatedSource]) {
    assert.match(source, /getDevotionalCategoryReturnState\(state,\s*(?:state\.selectedCategoryId|categoryId)\)/);
    assert.match(source, /isDevotionalTopicGroupExpanded\(group,\s*(?:state\.expandedTopicSectionsByCategory|expandedByCategory)/);
    assert.match(source, /toggleDevotionalTopicExpansion\(/);
    assert.match(source, /searchDevotionalTopicGroups\(/);
    assert.match(source, /scrollIntoView\(\{ block: "nearest", behavior: "auto" \}\)/);
  }
  assert.match(readerSource, /lastViewedEntryByCategory:.*target\.categoryId.*target\.contentId/s);
  assert.match(readerSource, /devotionalReaderReturn:\s*\{ categoryId: target\.categoryId, contentId: target\.contentId \}/);
  assert.doesNotMatch(readerSource, /expandedTopicSectionsByCategory/);
});
