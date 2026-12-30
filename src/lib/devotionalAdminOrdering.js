function timestamp(value) {
  if (value == null) return null;
  if (typeof value.toMillis === "function") {
    const result = value.toMillis();
    return Number.isFinite(result) ? result : null;
  }
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const result = Date.parse(value);
    return Number.isFinite(result) ? result : null;
  }
  const seconds = value._seconds ?? value.seconds;
  const nanos = value._nanoseconds ?? value.nanoseconds ?? 0;
  return Number.isFinite(seconds) ? seconds * 1000 + (Number.isFinite(nanos) ? nanos / 1e6 : 0) : null;
}

function activityTimestamp(entry) {
  if (entry.status === "published") return timestamp(entry.publishedAt) ?? timestamp(entry.updatedAt) ?? timestamp(entry.createdAt) ?? 0;
  if (entry.status === "archived") return timestamp(entry.archivedAt) ?? timestamp(entry.updatedAt) ?? timestamp(entry.createdAt) ?? 0;
  if (entry.status === "unpublished") return timestamp(entry.unpublishedAt) ?? timestamp(entry.updatedAt) ?? timestamp(entry.createdAt) ?? 0;
  return timestamp(entry.createdAt) ?? timestamp(entry.updatedAt) ?? 0;
}

export function sortDevotionalAdminEntries(entries) {
  return [...entries].sort((left, right) => {
    const timeOrder = activityTimestamp(right) - activityTimestamp(left);
    if (timeOrder) return timeOrder;
    return String(left.contentId || left.id || "").localeCompare(String(right.contentId || right.id || ""));
  });
}
