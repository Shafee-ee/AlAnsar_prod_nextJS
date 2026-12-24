/**
 * Legacy Open Azkar topics were created with source/sourceTopicOriginal and
 * createdBy, but the importer did not write updatedBy or topicRevision.
 * Current editorial saves add both revision and updatedBy metadata. Requiring
 * an absent updatedBy to equal createdBy therefore made all legacy topics
 * look edited. Keep the provenance and no-retained-reference checks strict.
 */
export function isUnmodifiedOpenAzkarTopic(topic) {
  return topic?.source === "open-azkar"
    && topic.active !== false
    && typeof topic.topicId === "string"
    && topic.topicId.startsWith("openazkar_")
    && typeof topic.sourceTopicOriginal === "string"
    && topic.sourceTopicOriginal.trim().length > 0
    && typeof topic.createdBy === "string"
    && topic.createdBy.length > 0
    && (topic.updatedBy === undefined || topic.updatedBy === null)
    && topic.topicRevision === undefined;
}

export function classifyOpenAzkarTopicCleanup(topics, entries, removableEntryIds) {
  const removable = removableEntryIds instanceof Set ? removableEntryIds : new Set(removableEntryIds || []);
  const openAzkarTopics = topics.filter((topic) => topic?.source === "open-azkar");
  const eligible = [];
  const blockedReasons = {};

  for (const topic of openAzkarTopics) {
    let reason = null;
    if (!isUnmodifiedOpenAzkarTopic(topic)) {
      reason = topic.topicRevision !== undefined || topic.updatedBy !== undefined && topic.updatedBy !== null
        ? "edited-or-versioned"
        : "unverifiable-source-provenance";
    } else if (entries.some((entry) => entry.topicId === topic.topicId && !removable.has(entry.contentId))) {
      reason = "referenced-by-preserved-entry";
    }
    if (reason) blockedReasons[reason] = (blockedReasons[reason] || 0) + 1;
    else eligible.push(topic);
  }

  return { eligible, openAzkarTopics, blockedReasons };
}
