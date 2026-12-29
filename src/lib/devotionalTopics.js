import { createHash } from "node:crypto";
import { isKnownDevotionalCategoryId, canonicalDevotionalCategoryId } from "./devotionalCategories.js";

export const DEVOTIONAL_TOPIC_COLLECTION = "devotional_topics";

export const BASE_DEVOTIONAL_TOPICS = Object.freeze([
  ["adkar", "morning-adkar", "Morning Adkar", "ಬೆಳಗಿನ ಅದ್ಕಾರ್"],
  ["adkar", "evening-adkar", "Evening Adkar", "ಸಂಜೆಯ ಅದ್ಕಾರ್"],
  ["adkar", "after-salah", "Adkar after Salah", "ನಮಾಝಿನ ನಂತರದ ಅದ್ಕಾರ್"],
  ["dua", "travelling", "Travelling", "ಪ್ರಯಾಣ"],
  ["dua", "eating", "Eating", "ಊಟ"],
  ["dua", "toilet", "Toilet", "ಶೌಚಾಲಯ"],
  ["dua", "sleeping", "Sleeping", "ನಿದ್ರೆ"],
  ["dua", "quranic", "Quranic duas", "ಕುರ್‌ಆನಿನ ದುಆಗಳು"],
  ["swalath", "general-swalath", "General Swalath", "ಸಾಮಾನ್ಯ ಸ್ವಲಾತ್"],
  ["prayer", "general-prayer", "General Prayer", "ಸಾಮಾನ್ಯ ಪ್ರಾರ್ಥನೆ"],
  ["moulid", "general-moulid", "General Moulid", "ಸಾಮಾನ್ಯ ಮೌಲಿದ್"],
  ["qasida-baith", "general-qasida-baith", "General Qasida / Baith", "ಸಾಮಾನ್ಯ ಖಸೀದ / ಬೈತ್"],
  ["rathib-mala", "general-rathib-mala", "General Rathib / Mala", "ಸಾಮಾನ್ಯ ರಾತಿಬ್ / ಮಾಲ"],
  ["jalsa", "general-jalsa", "General Jalsa", "ಸಾಮಾನ್ಯ ಜಲ್ಸಾ"],
  ["hajj-umrah", "general-hajj-umrah", "General Hajj / Umrah", "ಸಾಮಾನ್ಯ ಹಜ್ಜ್ / ಉಮ್ರಾ"],
  ["ramadan", "general-ramadan", "General Ramadan", "ಸಾಮಾನ್ಯ ರಮದಾನ್"],
].map(([categoryId, topicId, labelEn, labelKn], index) => Object.freeze({ categoryId, topicId, labelEn, labelKn, displayOrder: index + 1 })));

export function openAzkarTopicId(categoryId, sourceTopic) {
  const digest = createHash("sha256").update(`${categoryId}\n${sourceTopic}`, "utf8").digest("hex").slice(0, 16);
  return `openazkar_${digest}`;
}

export function topicLabel(topic, language) {
  return language === "kn" ? topic.labelKn : topic.labelEn;
}

export async function readActiveDevotionalTopicMetadata(db) {
  const snapshot = await db.collection(DEVOTIONAL_TOPIC_COLLECTION).get();
  return snapshot.docs.map((doc) => ({ topicId: doc.id, ...doc.data() }))
    .filter((topic) => topic.active !== false)
    .map(({ topicId, categoryId, labelEn, labelKn, displayOrder }) => ({
      topicId,
      categoryId: canonicalDevotionalCategoryId(categoryId),
      labelEn,
      labelKn: categoryId === "dua" && topicId === "quranic" ? "ಕುರ್‌ಆನಿನ ದುಆಗಳು" : labelKn,
      displayOrder,
      active: true,
    }))
    .sort((left, right) => left.categoryId.localeCompare(right.categoryId) || left.displayOrder - right.displayOrder || left.topicId.localeCompare(right.topicId));
}

export function validateTopic(input) {
  if (!input || !isKnownDevotionalCategoryId(input.categoryId)
    || typeof input.topicId !== "string" || !/^[a-z0-9][a-z0-9_-]{0,80}$/.test(input.topicId)
    || typeof input.labelEn !== "string" || !input.labelEn.trim()
    || typeof input.labelKn !== "string" || !input.labelKn.trim()
    || !Number.isInteger(input.displayOrder) || input.displayOrder < 1) return false;
  return true;
}

function topicNameKey(value) {
  return typeof value === "string" ? value.trim().normalize("NFKC").toLocaleLowerCase("en-US") : "";
}

export function hasDuplicateTopicName(topics, candidate, excludedTopicId = null) {
  return duplicateTopicNameHeadings(topics, candidate, excludedTopicId).length > 0;
}

export function duplicateTopicNameHeadings(topics, candidate, excludedTopicId = null) {
  const english = topicNameKey(candidate?.labelEn);
  const kannada = topicNameKey(candidate?.labelKn);
  const matches = topics.filter((topic) => topic.topicId !== excludedTopicId
    && topic.active !== false
    && canonicalDevotionalCategoryId(topic.categoryId) === canonicalDevotionalCategoryId(candidate?.categoryId));
  return [
    ...(english && matches.some((topic) => topicNameKey(topic.labelEn) === english) ? ["English"] : []),
    ...(kannada && matches.some((topic) => topicNameKey(topic.labelKn) === kannada) ? ["Kannada"] : []),
  ];
}
