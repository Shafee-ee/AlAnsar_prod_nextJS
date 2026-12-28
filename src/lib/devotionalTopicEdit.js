export function topicEditTarget(topic) {
  if (typeof topic?.topicId !== "string" || !topic.topicId) return null;
  return {
    topicId: topic.topicId,
    expectedTopicRevision: Number.isSafeInteger(topic.topicRevision) ? topic.topicRevision : 1,
  };
}
