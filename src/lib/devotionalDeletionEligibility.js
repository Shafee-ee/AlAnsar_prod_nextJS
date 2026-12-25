const PUBLISHED_AUDIT_EVENTS = new Set(["devotional_published", "devotional_unpublished"]);

export function permanentDeletionEligibility({ entry, releases = [], releaseItems = [], audits = [] }) {
  if (!entry) return { eligible: false, code: "NOT_FOUND", message: "Devotional entry not found." };
  if (!["draft", "archived"].includes(entry.status)) {
    return { eligible: false, code: "STATUS_NOT_ELIGIBLE", message: "Only never-published drafts and archived entries can be permanently deleted." };
  }
  if (entry.publishedRevision || entry.publishedAt || entry.publishedBy || entry.unpublishedAt || entry.unpublishedBy) {
    return { eligible: false, code: "PUBLICATION_HISTORY", message: "Entries with publication history cannot be permanently deleted." };
  }
  if (releases.length || releaseItems.length) {
    return { eligible: false, code: "RELEASE_REFERENCE", message: "Entries referenced by a current or historical release cannot be permanently deleted." };
  }
  if (audits.some((audit) => PUBLISHED_AUDIT_EVENTS.has(audit.event))) {
    return { eligible: false, code: "PUBLICATION_HISTORY", message: "Entries with publication history cannot be permanently deleted." };
  }
  return { eligible: true };
}
