import { createHash } from "node:crypto";
import dataset from "../../AlAnsar_Master_Devotionals_v1.json" with { type: "json" };
import { DEVOTIONAL_CATEGORY_IDS } from "./devotionalCategories.js";
import { validateDevotionalEntry } from "./devotionalValidation.js";

export const MASTER_DEVOTIONAL_DATASET_VERSION = "master-v1";
export const MASTER_DEVOTIONAL_IMPORT_SOURCE = "master-devotionals-v1";

export function masterTopicId(categoryId, topicKey) {
  return `masterv1_${categoryId}_${topicKey}`;
}

export function masterExternalSourceId(recordId) {
  return `masterv1_${createHash("sha256").update(`${MASTER_DEVOTIONAL_DATASET_VERSION}:${recordId}`).digest("hex")}`;
}

export function readMasterDevotionalDataset() {
  return dataset;
}

export function masterDatasetDigest(value = dataset) {
  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");
}

export function auditMasterDevotionalDataset(value = dataset) {
  const errors = [];
  const entries = Array.isArray(value?.entries) ? value.entries : [];
  const topics = Array.isArray(value?.topics) ? value.topics : [];
  const topicByKey = new Map(topics.map((topic) => [`${topic.categoryKey}:${topic.topicKey}`, topic]));
  const seenRecordIds = new Set();
  const seenTopicIds = new Set();
  const entryCountsByCategory = Object.fromEntries(DEVOTIONAL_CATEGORY_IDS.map((id) => [id, 0]));
  const entryCountsByTopic = {};
  const exactArabic = new Map();

  if (value?.schemaVersion !== "alansar-curation-v1") errors.push("Unsupported dataset schemaVersion");
  if (entries.length !== 321) errors.push(`Expected 321 regular entries; found ${entries.length}`);
  if (topics.length !== 24) errors.push(`Expected 24 topics; found ${topics.length}`);

  entries.forEach((record, index) => {
    const label = `entries[${index}]`;
    if (typeof record.recordId !== "string" || !/^[a-z0-9][a-z0-9-]{1,100}$/i.test(record.recordId)) errors.push(`${label}.recordId is invalid`);
    else if (seenRecordIds.has(record.recordId)) errors.push(`${label}.recordId duplicates ${record.recordId}`);
    else seenRecordIds.add(record.recordId);
    if (!DEVOTIONAL_CATEGORY_IDS.includes(record.categoryKey)) errors.push(`${label}.categoryKey is not an existing category ID`);
    else entryCountsByCategory[record.categoryKey] += 1;
    const topic = topicByKey.get(`${record.categoryKey}:${record.topicKey}`);
    if (!topic) errors.push(`${label} references an unmapped category/topic`);
    else if (topic.labelEn !== record.topicLabelEn || topic.labelKn !== record.topicLabelKn) errors.push(`${label} topic labels differ from the topic catalog`);
    const key = `${record.categoryKey}:${record.topicKey}`;
    entryCountsByTopic[key] = (entryCountsByTopic[key] || 0) + 1;
    if (typeof record.headingEn !== "string" || !record.headingEn.trim()) errors.push(`${label}.headingEn is empty`);
    if (typeof record.headingKn !== "string" || !record.headingKn.trim()) errors.push(`${label}.headingKn is empty`);
    if (typeof record.textArabic !== "string" || !record.textArabic.trim()) errors.push(`${label}.textArabic is empty`);
    if (record.sourceReference != null && typeof record.sourceReference !== "string") errors.push(`${label}.sourceReference must be text or null`);
    if (record.status !== "draft" || record.reviewStatus !== "unreviewed") errors.push(`${label} must remain an unreviewed draft`);
    const normalized = {
      categoryId: record.categoryKey,
      topicId: masterTopicId(record.categoryKey, record.topicKey),
      topicLabelEn: record.topicLabelEn,
      topicLabelKn: record.topicLabelKn,
      headingEn: record.headingEn,
      headingKn: record.headingKn,
      textArabic: record.textArabic,
      sourceReference: record.sourceReference ?? null,
      displayOrder: record.displayOrder,
      status: "draft",
    };
    const validation = validateDevotionalEntry(normalized);
    if (!validation.valid) errors.push(...validation.errors.map((error) => `${label}: ${error}`));
    const textKey = createHash("sha256").update(record.textArabic || "", "utf8").digest("hex");
    exactArabic.set(textKey, (exactArabic.get(textKey) || 0) + 1);
  });

  topics.forEach((topic, index) => {
    const label = `topics[${index}]`;
    if (!DEVOTIONAL_CATEGORY_IDS.includes(topic.categoryKey)) errors.push(`${label}.categoryKey is invalid`);
    if (typeof topic.topicKey !== "string" || !/^[a-z0-9][a-z0-9-]{0,80}$/i.test(topic.topicKey)) errors.push(`${label}.topicKey is invalid`);
    if (typeof topic.labelEn !== "string" || !topic.labelEn.trim() || typeof topic.labelKn !== "string" || !topic.labelKn.trim()) errors.push(`${label} needs English and Kannada labels`);
    const id = masterTopicId(topic.categoryKey, topic.topicKey);
    if (seenTopicIds.has(id)) errors.push(`${label} duplicates topic ${id}`);
    seenTopicIds.add(id);
    if (!entryCountsByTopic[`${topic.categoryKey}:${topic.topicKey}`]) errors.push(`${label} would create an empty public topic`);
  });

  return {
    valid: errors.length === 0,
    errors,
    schemaVersion: value?.schemaVersion ?? null,
    entryCount: entries.length,
    topicCount: topics.length,
    structuredWorksKeptSeparate: Array.isArray(value?.structuredWorkCandidates) ? value.structuredWorkCandidates.length : 0,
    entryCountsByCategory,
    entryCountsByTopic,
    uniqueRecordIds: seenRecordIds.size,
    duplicateRecordIds: entries.length - seenRecordIds.size,
    duplicateArabicTextGroups: [...exactArabic.values()].filter((count) => count > 1).length,
    entriesWithSourceReference: entries.filter((record) => typeof record.sourceReference === "string" && record.sourceReference.trim()).length,
    entriesMissingSourceReference: entries.filter((record) => typeof record.sourceReference !== "string" || !record.sourceReference.trim()).length,
    untranslatedOrUnreviewed: entries.filter((record) => record.reviewStatus === "unreviewed").length,
    digest: masterDatasetDigest(value),
  };
}
