export function topicsUsedByPublishedItems(topics, items) {
  const usedTopicIds = new Set(items.map((item) => item.topicId).filter((topicId) => typeof topicId === "string" && topicId));
  return topics.filter((topic) => usedTopicIds.has(topic.topicId));
}
