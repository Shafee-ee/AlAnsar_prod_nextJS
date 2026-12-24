export const DEVOTIONAL_OPERATION_BATCH_SIZE = 20;
export const MASTER_IMPORT_JOB_COLLECTION = "devotional_master_import_jobs";

export function cleanupBackupManifest(plan) {
  return [
    ...plan.registryIds.map((id) => ({ key: `registry_${id}`, kind: "registry", collection: "devotional_external_source_records", id })),
    ...plan.entries.flatMap((entry) => [
      { key: `entry_${entry.contentId}`, kind: "entry", collection: "devotionals", id: entry.contentId },
      ...entry.revisionIds.map((revisionId) => ({ key: `revision_${entry.contentId}_${revisionId}`, kind: "revision", collection: "devotionals", id: entry.contentId, revisionId })),
    ]),
    ...plan.auditIds.map((id) => ({ key: `audit_${id}`, kind: "audit", collection: "devotional_audit", id })),
    ...plan.topicIds.map((id) => ({ key: `topic_${id}`, kind: "topic", collection: "devotional_topics", id })),
  ];
}

export function cleanupProgress(checkpoint, plan) {
  const manifestCount = cleanupBackupManifest(plan).length;
  return {
    state: checkpoint.state,
    stage: checkpoint.state === "backing_up" ? "backup" : checkpoint.cleanupStage || checkpoint.state,
    backedUpRecords: Math.min(checkpoint.backupCursor ?? checkpoint.backedUpRecordCount ?? 0, manifestCount),
    totalBackupRecords: manifestCount,
    deletedEntryGroups: checkpoint.deletedEntryGroups || 0,
    totalEntryGroups: plan.entries.length,
    deletedTopics: checkpoint.deletedTopics || 0,
    totalTopics: plan.topicIds.length,
    deletedAudits: checkpoint.deletedAudits || 0,
    totalAudits: plan.auditIds.length,
    complete: checkpoint.state === "cleanup_complete",
  };
}

export function nextCleanupStage(checkpoint, plan) {
  if (checkpoint.state === "backing_up") return "backup";
  if ((checkpoint.entryCursor || 0) < plan.entries.length) return "entries";
  if ((checkpoint.topicCursor || 0) < plan.topicIds.length) return "topics";
  if ((checkpoint.auditCursor || 0) < plan.auditIds.length) return "audits";
  return "complete";
}
