import { createHash } from "node:crypto";
import athkar from "../../data/devotional/open-azkar/1_athkar.json" with { type: "json" };
import quranicDuas from "../../data/devotional/open-azkar/2_quraan_ad3yah.json" with { type: "json" };
import sunnahDuas from "../../data/devotional/open-azkar/3_sunnah_ad3yah.json" with { type: "json" };
import ruqyahEntries from "../../data/devotional/open-azkar/4_ruqiya.json" with { type: "json" };
import namesOfAllah from "../../data/devotional/open-azkar/6_allah_names.json" with { type: "json" };
import { openAzkarTopicId } from "./devotionalTopics.js";

const sourceCommit = "e88933583a2348c4d60e766de682a1d30193f785";
const idHash = (value) => createHash("sha256").update(value).digest("hex").slice(0, 12);

export function readOpenAzkarDataset() {
  const groups = athkar;
  const quran = quranicDuas;
  const sunnah = sunnahDuas;
  const ruqyah = ruqyahEntries;
  const names = namesOfAllah;
  const entries = [];
  for (const [sourceTopic, group] of Object.entries(groups)) {
    for (const item of group) entries.push({ file: "1_athkar.json", categoryId: "adkar", topicId: openAzkarTopicId("adkar", sourceTopic), sourceTopic, sourceId: item.id, textArabic: item.text, repetitionCount: item.counter, sourceReference: null, review: ["scholar_review_required", "category_mapping_review", "missing_reference"] });
  }
  for (const [file, categoryTopic, values] of [["2_quraan_ad3yah.json", "quranic-dua", quran], ["3_sunnah_ad3yah.json", "sunnah-dua", sunnah], ["4_ruqiya.json", "ruqyah", ruqyah]]) {
    for (const item of values) entries.push({ file, categoryId: "dua", topicId: categoryTopic, sourceTopic: categoryTopic, sourceId: item.id, textArabic: item.text, repetitionCount: null, sourceReference: typeof item.info === "string" && item.info.trim() ? item.info : null, review: ["scholar_review_required", "category_mapping_review", ...((typeof item.info === "string" && item.info.trim()) ? [] : ["missing_reference"])] });
  }
  const sourceTopics = [...new Set(entries.map((entry) => `${entry.categoryId}\n${entry.sourceTopic}`))];
  const seen = new Set();
  const duplicateIds = [];
  for (const entry of entries) { if (seen.has(entry.sourceId)) duplicateIds.push(entry.sourceId); seen.add(entry.sourceId); }
  return {
    sourceCommit,
    entries,
    topics: sourceTopics.map((value) => { const [categoryId, sourceTopic] = value.split("\n"); return { categoryId, sourceTopic, topicId: openAzkarTopicId(categoryId, sourceTopic) }; }),
    audit: {
      files: { adhkarGroups: Object.keys(groups).length, adhkarEntries: Object.values(groups).reduce((n, group) => n + group.length, 0), quranicDuas: quran.length, sunnahDuas: sunnah.length, ruqyah: ruqyah.length, namesOfAllah: names.length },
      candidates: entries.length,
      duplicateSourceIds: duplicateIds,
      missingReferences: entries.filter((entry) => !entry.sourceReference).length,
      missingRepetitionCounts: entries.filter((entry) => entry.repetitionCount === null).length,
      invalidRepetitionCounts: entries.filter((entry) => entry.repetitionCount !== null && (!Number.isInteger(entry.repetitionCount) || entry.repetitionCount < 1)).length,
      sourceTopicCount: sourceTopics.length,
      excludedNamesOfAllah: names.length,
      allArabicNonEmpty: entries.every((entry) => typeof entry.textArabic === "string" && entry.textArabic.trim()),
      sourceIdsUnique: duplicateIds.length === 0,
      sourceIdsValid: entries.every((entry) => typeof entry.sourceId === "string" && /^[\p{L}0-9#._-]+$/u.test(entry.sourceId)),
    },
    idHash,
  };
}
