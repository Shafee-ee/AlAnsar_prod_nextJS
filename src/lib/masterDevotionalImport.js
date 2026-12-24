import { createHash } from "node:crypto";
import { DEVOTIONAL_STATUS } from "./devotionalValidation.js";
import { DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION } from "./devotionalDatabase.js";
import { DEVOTIONAL_TOPIC_COLLECTION } from "./devotionalTopics.js";
import { classifyOpenAzkarTopicCleanup } from "./openAzkarTopicCleanup.js";
import { cleanupProgress, MASTER_IMPORT_JOB_COLLECTION } from "./devotionalImportCheckpoints.js";
import { auditMasterDevotionalDataset, masterDatasetDigest, masterExternalSourceId, masterTopicId, readMasterDevotionalDataset, MASTER_DEVOTIONAL_IMPORT_SOURCE } from "./masterDevotionalDataset.js";

export const MASTER_IMPORT_BATCH_LIMIT = 20;
export const MASTER_CLEANUP_BACKUP_COLLECTION = "devotional_source_cleanup_backups";

export function stableCleanupDigest(plan) {
  return createHash("sha256").update(JSON.stringify(plan), "utf8").digest("hex");
}

export async function readMasterDryRun(db) {
  const dataset = readMasterDevotionalDataset();
  const audit = auditMasterDevotionalDataset(dataset);
  const [registrySnapshot, topicSnapshot, entrySnapshot, auditSnapshot, cleanupBackups, importJobs] = await Promise.all([
    db.collection(DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION).where("source", "==", "open-azkar").get(),
    db.collection(DEVOTIONAL_TOPIC_COLLECTION).get(),
    db.collection("devotionals").get(),
    db.collection("devotional_audit").get(),
    db.collection(MASTER_CLEANUP_BACKUP_COLLECTION).where("source", "==", "open-azkar-cleanup").get(),
    db.collection(MASTER_IMPORT_JOB_COLLECTION).where("source", "==", MASTER_DEVOTIONAL_IMPORT_SOURCE).get(),
  ]);
  const registries = registrySnapshot.docs.map((doc) => ({ externalSourceId: doc.id, ...doc.data() }));
  const registryResults = await Promise.all(registries.map(async (registry) => {
    if (!registry.contentId) return { registry, reason: "missing-content-id", entry: null, revisions: [] };
    const entryRef = db.collection("devotionals").doc(registry.contentId);
    const entrySnapshot = await entryRef.get();
    if (!entrySnapshot.exists) return { registry, reason: "entry-missing", entry: null, revisions: [] };
    const entry = { contentId: entrySnapshot.id, ...entrySnapshot.data() };
    const revisionsSnapshot = await entryRef.collection("revisions").get();
    const revisions = revisionsSnapshot.docs.map((doc) => ({ revisionId: doc.id, ...doc.data() }));
    const importedRevision = revisions.find((revision) => revision.revisionId === registry.importedRevision);
    const unmodified = entry.status === DEVOTIONAL_STATUS.DRAFT
      && registry.deleted !== true
      && entry.contentRevision === registry.importedRevision
      && typeof entry.sourceFingerprint === "string"
      && entry.sourceMetadata?.source === "open-azkar"
      && importedRevision?.contentId === entry.contentId
      && importedRevision?.revisionId === registry.importedRevision
      && importedRevision?.sourceMetadata?.source === "open-azkar"
      && entry.sourceFingerprint === importedRevision?.sourceFingerprint;
    return { registry, entry, revisions, reason: unmodified ? null : entry.status === DEVOTIONAL_STATUS.PUBLISHED ? "published" : entry.contentRevision !== registry.importedRevision ? "modified" : "not-verified-as-unmodified" };
  }));
  const eligible = registryResults.filter((result) => !result.reason);
  const eligibleIds = new Set(eligible.map(({ entry }) => entry.contentId));
  const targetedAudits = auditSnapshot.docs.filter((doc) => eligibleIds.has(doc.data().targetContentId)).map((doc) => doc.id).sort();
  const entryDocs = entrySnapshot.docs.map((doc) => ({ contentId: doc.id, ...doc.data() }));
  const topicDocs = topicSnapshot.docs.map((doc) => ({ topicId: doc.id, ...doc.data() }));
  const topicCleanup = classifyOpenAzkarTopicCleanup(topicDocs, entryDocs, eligibleIds);
  const unusedImportedTopics = topicCleanup.eligible.filter((topic) => topic.active !== false);

  const masterRegistrySnapshot = await db.collection(DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION).where("source", "==", MASTER_DEVOTIONAL_IMPORT_SOURCE).get();
  const existingMasterIds = new Set(masterRegistrySnapshot.docs.map((doc) => doc.id));
  const existingMasterContentIds = new Set(masterRegistrySnapshot.docs.map((doc) => doc.data().contentId).filter(Boolean));
  const retainedText = new Map();
  for (const entry of entryDocs) {
    if (eligibleIds.has(entry.contentId) || existingMasterContentIds.has(entry.contentId) || typeof entry.textArabic !== "string") continue;
    const textDigest = createHash("sha256").update(entry.textArabic, "utf8").digest("hex");
    if (!retainedText.has(textDigest)) retainedText.set(textDigest, []);
    retainedText.get(textDigest).push(entry);
  }
  const existingContentDuplicates = dataset.entries.flatMap((record) => {
    const textDigest = createHash("sha256").update(record.textArabic, "utf8").digest("hex");
    return (retainedText.get(textDigest) || []).map((entry) => ({ recordId: record.recordId, contentId: entry.contentId, status: entry.status, categoryId: entry.categoryId }));
  });
  const topicConflicts = dataset.topics.flatMap((topic) => {
    const topicId = masterTopicId(topic.categoryKey, topic.topicKey);
    const existing = topicDocs.find((item) => item.topicId === topicId);
    return existing && (existing.categoryId !== topic.categoryKey || (existing.source !== MASTER_DEVOTIONAL_IMPORT_SOURCE && (existing.labelEn !== topic.labelEn || existing.labelKn !== topic.labelKn)))
      ? [{ topicId, categoryId: existing.categoryId, labelEn: existing.labelEn, labelKn: existing.labelKn }]
      : [];
  });
  const cleanupPlan = {
    registryIds: eligible.map(({ registry }) => registry.externalSourceId).sort(),
    entries: eligible.map(({ entry, registry, revisions }) => ({ contentId: entry.contentId, registryIds: [registry.externalSourceId], expectedImportedRevision: registry.importedRevision, expectedFingerprint: entry.sourceFingerprint, revisionIds: revisions.map((revision) => revision.revisionId).sort() })).sort((a, b) => a.contentId.localeCompare(b.contentId)),
    auditIds: targetedAudits,
    topicIds: unusedImportedTopics.map((topic) => topic.topicId).sort(),
  };
  const cleanupCheckpointRows = cleanupBackups.docs.map((doc) => ({ backupId: doc.id, ...doc.data() }))
    .sort((left, right) => (right.createdAt?.toMillis?.() || 0) - (left.createdAt?.toMillis?.() || 0));
  const latestCleanupCheckpoint = cleanupCheckpointRows[0] || null;
  const resumableCleanup = cleanupCheckpointRows.find((backup) => ["backing_up", "backup_complete", "cleanup_in_progress"].includes(backup.state)) || null;
  const latestImportJob = importJobs.docs.map((doc) => ({ jobId: doc.id, ...doc.data() }))
    .sort((left, right) => (right.updatedAt?.toMillis?.() || 0) - (left.updatedAt?.toMillis?.() || 0))[0] || null;
  return {
    dataset: { ...audit, alreadyImported: dataset.entries.filter((record) => existingMasterIds.has(masterExternalSourceId(record.recordId))).length, existingContentDuplicateCount: existingContentDuplicates.length, existingContentDuplicates, topicConflicts },
    openAzkarCleanup: {
      recordsFound: registries.length,
      eligibleUnpublishedUnmodified: eligible.length,
      blocked: registryResults.length - eligible.length,
      blockedReasons: registryResults.filter((result) => result.reason).reduce((counts, result) => ({ ...counts, [result.reason]: (counts[result.reason] || 0) + 1 }), {}),
      revisionCount: cleanupPlan.entries.reduce((count, entry) => count + entry.revisionIds.length, 0),
      importedTopicsFound: topicCleanup.openAzkarTopics.length,
      importedTopicsUnusedAndEligible: unusedImportedTopics.length,
      topicCleanupBlockedReasons: topicCleanup.blockedReasons,
      backupRequired: true,
      planDigest: stableCleanupDigest(cleanupPlan),
      plan: cleanupPlan,
      resumePlanDigest: resumableCleanup?.planDigest ?? null,
      resumeCounts: resumableCleanup ? { entries: resumableCleanup.plan?.entries?.length ?? 0, registries: resumableCleanup.plan?.registryIds?.length ?? 0, topics: resumableCleanup.plan?.topicIds?.length ?? 0, backupRecordCount: resumableCleanup.backedUpRecordCount ?? resumableCleanup.backupCursor ?? 0, progress: cleanupProgress(resumableCleanup, resumableCleanup.plan) } : null,
      checkpoint: latestCleanupCheckpoint ? { backupId: latestCleanupCheckpoint.backupId, state: latestCleanupCheckpoint.state, planDigest: latestCleanupCheckpoint.planDigest, failureCode: latestCleanupCheckpoint.failureCode ?? null, progress: latestCleanupCheckpoint.plan ? cleanupProgress(latestCleanupCheckpoint, latestCleanupCheckpoint.plan) : null } : null,
    },
    masterImportCheckpoint: latestImportJob ? { jobId: latestImportJob.jobId, state: latestImportJob.state, nextOffset: latestImportJob.nextOffset ?? 0, datasetTotal: audit.entryCount, updatedAt: latestImportJob.updatedAt ?? null } : null,
    notes: [
      "This report is read-only. No entry, topic, revision or registry writes were made.",
      "Cleanup eligibility requires draft status, exact imported revision, and matching Open Azkar source metadata/fingerprint.",
      "Records with missing, published, modified or unverifiable state are preserved.",
      "The three structured work candidates are excluded from the 321-entry import.",
      "Master import uses the file's English/Kannada headings and makes no translation API requests.",
    ],
    sourceDigest: masterDatasetDigest(dataset),
  };
}
