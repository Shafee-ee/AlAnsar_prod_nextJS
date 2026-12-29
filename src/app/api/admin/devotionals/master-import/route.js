import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { createDevotionalDraft, DEVOTIONAL_AUDIT_COLLECTION, DEVOTIONAL_COLLECTION, DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION } from "@/lib/devotionalDatabase";
import { DEVOTIONAL_TOPIC_COLLECTION } from "@/lib/devotionalTopics";
import { MASTER_DEVOTIONAL_IMPORT_SOURCE, auditMasterDevotionalDataset, masterDatasetDigest, masterExternalSourceId, masterTopicId, readMasterDevotionalDataset } from "@/lib/masterDevotionalDataset";
import { MASTER_CLEANUP_BACKUP_COLLECTION, MASTER_IMPORT_BATCH_LIMIT, readMasterDryRun } from "@/lib/masterDevotionalImport";
import { isUnmodifiedOpenAzkarTopic } from "@/lib/openAzkarTopicCleanup";
import { cleanupBackupManifest, cleanupProgress, DEVOTIONAL_OPERATION_BATCH_SIZE, MASTER_IMPORT_JOB_COLLECTION, nextCleanupStage } from "@/lib/devotionalImportCheckpoints";
import { ROLE } from "@/lib/roles";
import { canonicalDevotionalCategoryId } from "@/lib/devotionalCategories";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { auditStructuredSupplement, readStructuredSupplement, structuredSupplementDigest, structuredSupplementExternalSourceId, structuredSupplementTopicId, STRUCTURED_SUPPLEMENT_SOURCE, mapStructuredWork } from "@/lib/structuredDevotionalSupplement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async () => {
  const report = await readMasterDryRun(adminDB);
  const supplement = readStructuredSupplement();
  const supplementAudit = auditStructuredSupplement(supplement);
  const [entries, topics, registries] = await Promise.all([
    adminDB.collection(DEVOTIONAL_COLLECTION).get(),
    adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).get(),
    Promise.all(supplement.structuredWorkCandidates.map((work) => adminDB.collection(DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION).doc(structuredSupplementExternalSourceId(work.recordId)).get())),
  ]);
  const topicDocs = new Map(topics.docs.map((doc) => [doc.id, doc.data()]));
  const topicConflicts = supplement.topics.flatMap((topic) => {
    const topicId = structuredSupplementTopicId(topic.categoryKey, topic.topicKey);
    const current = topicDocs.get(topicId);
    return current && (canonicalDevotionalCategoryId(current.categoryId) !== canonicalDevotionalCategoryId(topic.categoryKey) || current.labelEn !== topic.labelEn || current.labelKn !== topic.labelKn) ? [topicId] : [];
  });
  return Response.json({ mode: "read-only-dry-run", firebaseWrites: 0, translationsRequested: 0, ...report, structuredSupplement: {
    valid: supplementAudit.valid,
    errors: supplementAudit.errors,
    sourceDigest: supplementAudit.digest,
    eligibleWorks: supplementAudit.workCount,
    structuredRows: supplementAudit.rowCount,
    topics: supplementAudit.topicCount,
    withheldExcluded: supplementAudit.withheldCount,
    acquisitionQueueExcluded: supplementAudit.acquisitionQueueExcluded,
    existingDevotionalEntriesPreserved: entries.size,
    existingDevotionalTopicsPreserved: topics.size,
    alreadyImported: registries.filter((snapshot) => snapshot.exists).length,
    topicConflicts,
    works: supplementAudit.mappedWorks.map(({ mapped, ...summary }) => summary),
  } }, { headers: { "Cache-Control": "private, no-store" } });
});

async function ensureMasterTopic(topic, actor) {
  const ref = adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topic.topicId);
  return adminDB.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (snapshot.exists) {
      const current = snapshot.data();
      if (current.categoryId !== topic.categoryId || (current.source !== MASTER_DEVOTIONAL_IMPORT_SOURCE && (current.labelEn !== topic.labelEn || current.labelKn !== topic.labelKn))) {
        const error = new Error(`Topic ${topic.topicId} exists with different category or bilingual labels; it was preserved.`);
        error.code = "MASTER_TOPIC_CONFLICT";
        throw error;
      }
      return false;
    }
    transaction.create(ref, {
      ...topic,
      source: MASTER_DEVOTIONAL_IMPORT_SOURCE,
      sourceTopicOriginal: topic.topicKey,
      active: true,
      createdBy: actor.uid,
      updatedBy: actor.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  });
}

function cleanupSourceRef(descriptor) {
  if (descriptor.kind === "registry") return adminDB.collection(DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION).doc(descriptor.id);
  if (descriptor.kind === "entry") return adminDB.collection(DEVOTIONAL_COLLECTION).doc(descriptor.id);
  if (descriptor.kind === "revision") return adminDB.collection(DEVOTIONAL_COLLECTION).doc(descriptor.id).collection("revisions").doc(descriptor.revisionId);
  if (descriptor.kind === "audit") return adminDB.collection(DEVOTIONAL_AUDIT_COLLECTION).doc(descriptor.id);
  return adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(descriptor.id);
}

function cleanupStepResponse(backupId, checkpoint, plan) {
  const progress = cleanupProgress(checkpoint, plan);
  const done = checkpoint.state === "cleanup_complete";
  return Response.json({ state: checkpoint.state, backupId, progress, done, nextStep: !done, message: done ? "Cleanup complete." : `Cleanup ${progress.stage}: ${progress.backedUpRecords}/${progress.totalBackupRecords} backup records; ${progress.deletedEntryGroups}/${progress.totalEntryGroups} entries; ${progress.deletedTopics}/${progress.totalTopics} topics; ${progress.deletedAudits}/${progress.totalAudits} audit records.` }, { headers: { "Cache-Control": "private, no-store" } });
}

async function runCleanupStep(backupRef, backupId, checkpoint) {
  const plan = checkpoint.plan;
  const manifest = cleanupBackupManifest(plan);
  if (checkpoint.state === "backing_up") {
    const start = checkpoint.backupCursor || 0;
    const descriptors = manifest.slice(start, start + DEVOTIONAL_OPERATION_BATCH_SIZE);
    if (descriptors.length) {
      const backupRefs = descriptors.map((descriptor) => backupRef.collection("records").doc(descriptor.key));
      const priorSnapshots = await adminDB.getAll(...backupRefs);
      const missing = descriptors.map((descriptor, index) => ({ descriptor, backupRef: backupRefs[index], prior: priorSnapshots[index] })).filter((item) => !item.prior.exists);
      const sourceSnapshots = missing.length ? await adminDB.getAll(...missing.map((item) => cleanupSourceRef(item.descriptor))) : [];
      if (sourceSnapshots.some((snapshot) => !snapshot.exists)) {
        await backupRef.update({ state: "needs_review", failureCode: "BACKUP_SOURCE_MISSING", failedAt: FieldValue.serverTimestamp() });
        return Response.json({ error: { code: "BACKUP_SOURCE_MISSING", message: "A planned source record disappeared before the backup completed. No deletion was started; review a fresh dry-run." } }, { status: 409 });
      }
      if (missing.length) {
        const batch = adminDB.batch();
        missing.forEach((item, index) => batch.create(item.backupRef, { kind: item.descriptor.kind, sourceKey: item.descriptor.key, value: sourceSnapshots[index].data() }));
        await batch.commit();
      }
      await backupRef.update({ backupCursor: start + descriptors.length, updatedAt: FieldValue.serverTimestamp() });
      const next = { ...checkpoint, backupCursor: start + descriptors.length };
      return cleanupStepResponse(backupId, next, plan);
    }
    const storedCountSnapshot = await backupRef.collection("records").count().get();
    const storedRecordCount = storedCountSnapshot.data().count;
    if (storedRecordCount !== manifest.length) {
      await backupRef.update({ state: "needs_review", failureCode: "BACKUP_INCOMPLETE", failedAt: FieldValue.serverTimestamp() });
      return Response.json({ error: { code: "BACKUP_INCOMPLETE", message: "The protected backup record count did not match its manifest. No deletion was started." } }, { status: 409 });
    }
    const currentReport = await readMasterDryRun(adminDB);
    if (currentReport.openAzkarCleanup.planDigest !== checkpoint.planDigest) {
      await backupRef.update({ state: "needs_review", failureCode: "CLEANUP_DRY_RUN_STALE", failedAt: FieldValue.serverTimestamp() });
      return Response.json({ error: { code: "CLEANUP_DRY_RUN_STALE", message: "Source records changed during backup. The complete backup is retained, but no deletion was started. Prepare a new dry-run." } }, { status: 409 });
    }
    const verified = { ...checkpoint, state: "backup_complete", backedUpRecordCount: storedRecordCount, backupVerifiedAt: FieldValue.serverTimestamp(), cleanupStage: "entries" };
    await backupRef.update({ state: verified.state, backedUpRecordCount: verified.backedUpRecordCount, backupVerifiedAt: verified.backupVerifiedAt, cleanupStage: verified.cleanupStage });
    return cleanupStepResponse(backupId, verified, plan);
  }

  if (checkpoint.state === "backup_complete") {
    const storedCountSnapshot = await backupRef.collection("records").count().get();
    if (storedCountSnapshot.data().count !== manifest.length || checkpoint.backedUpRecordCount !== manifest.length) {
      await backupRef.update({ state: "needs_review", failureCode: "BACKUP_INCOMPLETE", failedAt: FieldValue.serverTimestamp() });
      return Response.json({ error: { code: "BACKUP_INCOMPLETE", message: "The verified backup is incomplete. No deletion was started." } }, { status: 409 });
    }
    checkpoint = { ...checkpoint, state: "cleanup_in_progress", cleanupStage: "entries" };
    await backupRef.update({ state: checkpoint.state, cleanupStage: checkpoint.cleanupStage, entryCursor: checkpoint.entryCursor || 0, topicCursor: checkpoint.topicCursor || 0, auditCursor: checkpoint.auditCursor || 0 });
  }

  if (checkpoint.state !== "cleanup_in_progress") {
    return Response.json({ error: { code: "CLEANUP_CHECKPOINT_NOT_RESUMABLE", message: "This cleanup checkpoint needs review before it can continue." } }, { status: 409 });
  }
  if (checkpoint.backedUpRecordCount !== manifest.length) return Response.json({ error: { code: "BACKUP_INCOMPLETE", message: "Deletion is blocked until every planned source record is backed up." } }, { status: 409 });

  const stage = nextCleanupStage(checkpoint, plan);
  if (stage === "entries") {
    const start = checkpoint.entryCursor || 0;
    const selectedEntries = plan.entries.slice(start, start + DEVOTIONAL_OPERATION_BATCH_SIZE);
    for (const selected of selectedEntries) {
      const entryRef = adminDB.collection(DEVOTIONAL_COLLECTION).doc(selected.contentId);
      await adminDB.runTransaction(async (transaction) => {
        const [entrySnapshot, ...revisionSnapshots] = await Promise.all([
          transaction.get(entryRef),
          ...selected.revisionIds.map((revisionId) => transaction.get(entryRef.collection("revisions").doc(revisionId))),
        ]);
        const registryRefs = selected.registryIds.map((id) => adminDB.collection(DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION).doc(id));
        const currentRegistries = await Promise.all(registryRefs.map((ref) => transaction.get(ref)));
        if (!entrySnapshot.exists && currentRegistries.every((snapshot) => !snapshot.exists)) return;
        if (!entrySnapshot.exists || entrySnapshot.data().status !== "draft"
          || entrySnapshot.data().contentRevision !== selected.expectedImportedRevision
          || entrySnapshot.data().sourceFingerprint !== selected.expectedFingerprint
          || currentRegistries.some((snapshot) => !snapshot.exists || snapshot.data().source !== "open-azkar" || snapshot.data().deleted === true || snapshot.data().contentId !== selected.contentId || snapshot.data().importedRevision !== selected.expectedImportedRevision)) {
          const error = new Error(`Open Azkar entry ${selected.contentId} changed after backup; it and remaining data were preserved.`);
          error.code = "CLEANUP_ENTRY_CHANGED";
          throw error;
        }
        revisionSnapshots.forEach((snapshot) => { if (snapshot.exists) transaction.delete(snapshot.ref); });
        transaction.delete(entryRef);
        currentRegistries.forEach((snapshot) => transaction.delete(snapshot.ref));
      });
    }
    const cursor = start + selectedEntries.length;
    await backupRef.update({ entryCursor: cursor, deletedEntryGroups: cursor, cleanupStage: cursor >= plan.entries.length ? "topics" : "entries", updatedAt: FieldValue.serverTimestamp() });
    return cleanupStepResponse(backupId, { ...checkpoint, entryCursor: cursor, deletedEntryGroups: cursor, cleanupStage: cursor >= plan.entries.length ? "topics" : "entries" }, plan);
  }
  if (stage === "topics") {
    const start = checkpoint.topicCursor || 0;
    const topicIds = plan.topicIds.slice(start, start + DEVOTIONAL_OPERATION_BATCH_SIZE);
    let removed = checkpoint.deletedTopics || 0;
    for (const topicId of topicIds) {
      const topicRef = adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topicId);
      const deleted = await adminDB.runTransaction(async (transaction) => {
        const topicSnapshot = await transaction.get(topicRef);
        const refs = await transaction.get(adminDB.collection(DEVOTIONAL_COLLECTION).where("topicId", "==", topicId).limit(1));
        if (!topicSnapshot.exists || !isUnmodifiedOpenAzkarTopic({ topicId: topicSnapshot.id, ...topicSnapshot.data() }) || !refs.empty) return false;
        transaction.delete(topicRef);
        return true;
      });
      if (deleted) removed += 1;
    }
    const cursor = start + topicIds.length;
    await backupRef.update({ topicCursor: cursor, deletedTopics: removed, cleanupStage: cursor >= plan.topicIds.length ? "audits" : "topics", updatedAt: FieldValue.serverTimestamp() });
    return cleanupStepResponse(backupId, { ...checkpoint, topicCursor: cursor, deletedTopics: removed, cleanupStage: cursor >= plan.topicIds.length ? "audits" : "topics" }, plan);
  }
  if (stage === "audits") {
    const start = checkpoint.auditCursor || 0;
    const auditIds = plan.auditIds.slice(start, start + DEVOTIONAL_OPERATION_BATCH_SIZE);
    const batch = adminDB.batch();
    auditIds.forEach((id) => batch.delete(adminDB.collection(DEVOTIONAL_AUDIT_COLLECTION).doc(id)));
    if (auditIds.length) await batch.commit();
    const cursor = start + auditIds.length;
    if (cursor >= plan.auditIds.length) {
      await backupRef.update({ state: "cleanup_complete", auditCursor: cursor, deletedAudits: cursor, cleanupStage: "complete", entriesRemoved: plan.entries.length, registriesRemoved: plan.registryIds.length, topicsRemoved: checkpoint.deletedTopics || 0, completedAt: FieldValue.serverTimestamp() });
      return cleanupStepResponse(backupId, { ...checkpoint, state: "cleanup_complete", auditCursor: cursor, deletedAudits: cursor, cleanupStage: "complete" }, plan);
    }
    await backupRef.update({ auditCursor: cursor, deletedAudits: cursor, cleanupStage: "audits", updatedAt: FieldValue.serverTimestamp() });
    return cleanupStepResponse(backupId, { ...checkpoint, auditCursor: cursor, deletedAudits: cursor, cleanupStage: "audits" }, plan);
  }
  await backupRef.update({ state: "cleanup_complete", cleanupStage: "complete", entriesRemoved: plan.entries.length, registriesRemoved: plan.registryIds.length, topicsRemoved: checkpoint.deletedTopics || 0, completedAt: FieldValue.serverTimestamp() });
  return cleanupStepResponse(backupId, { ...checkpoint, state: "cleanup_complete", cleanupStage: "complete" }, plan);
}

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  if (body.action === "import-structured-supplement") {
    const dataset = readStructuredSupplement();
    const audit = auditStructuredSupplement(dataset);
    const digest = structuredSupplementDigest(dataset);
    if (!audit.valid) return Response.json({ error: { code: "STRUCTURED_SUPPLEMENT_INVALID", message: "The structured supplement does not pass schema validation.", details: { errors: audit.errors } } }, { status: 422 });
    if (body.approvedDatasetDigest !== digest) return Response.json({ error: { code: "DRY_RUN_APPROVAL_REQUIRED", message: "Prepare and explicitly approve the current read-only structured supplement dry-run first." } }, { status: 409 });
    const topicConflicts = [];
    for (const topic of dataset.topics) {
      const topicId = structuredSupplementTopicId(topic.categoryKey, topic.topicKey);
      const snapshot = await adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topicId).get();
      if (snapshot.exists && (canonicalDevotionalCategoryId(snapshot.data().categoryId) !== canonicalDevotionalCategoryId(topic.categoryKey) || snapshot.data().labelEn !== topic.labelEn || snapshot.data().labelKn !== topic.labelKn)) topicConflicts.push(topicId);
    }
    if (topicConflicts.length) return Response.json({ error: { code: "STRUCTURED_TOPIC_CONFLICT", message: "A supplement topic changed after the dry-run. No records in this request were written.", details: { topicIds: topicConflicts } } }, { status: 409 });
    let imported = 0; let skipped = 0; let topicsCreated = 0; const failures = [];
    for (const record of dataset.structuredWorkCandidates) {
      const topicId = structuredSupplementTopicId(record.categoryKey, record.topicKey);
      const topicRef = adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topicId);
      const topic = { topicId, topicKey: record.topicKey, categoryId: canonicalDevotionalCategoryId(record.categoryKey), labelEn: record.topicLabelEn, labelKn: record.topicLabelKn, displayOrder: dataset.topics.filter((item) => item.categoryKey === record.categoryKey).findIndex((item) => item.topicKey === record.topicKey) + 1 };
      try {
        const result = await createDevotionalDraft(adminDB, mapStructuredWork(record), actor, {
          externalSourceId: structuredSupplementExternalSourceId(record.recordId),
          sourceMetadata: { source: STRUCTURED_SUPPLEMENT_SOURCE, datasetVersion: dataset.schemaVersion, datasetDigest: digest, sourceRecordId: record.recordId, sourceProvider: record.sourceProvider, sourceRecordOriginalId: record.sourceRecordId, sourceUrl: record.sourceUrl, sourceReference: record.sourceReference, reviewStatus: record.reviewStatus, reviewFlags: record.reviewFlags, sourceWork: record },
        });
        const topicResult = await adminDB.runTransaction(async (transaction) => {
          const snapshot = await transaction.get(topicRef);
          if (snapshot.exists) return false;
          transaction.create(topicRef, { ...topic, source: STRUCTURED_SUPPLEMENT_SOURCE, active: true, createdBy: actor.uid, updatedBy: actor.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
          return true;
        });
        if (result.alreadyImported) skipped += 1; else imported += 1;
        if (topicResult) topicsCreated += 1;
      } catch (error) { failures.push({ recordId: record.recordId, message: error?.message || "Draft was not saved." }); }
    }
    return Response.json({ source: STRUCTURED_SUPPLEMENT_SOURCE, sourceDigest: digest, total: dataset.structuredWorkCandidates.length, imported, skipped, topicsCreated, failedCount: failures.length, failedRecords: failures, done: failures.length === 0, translationsRequested: 0, published: 0 });
  }
  if (body.action === "cleanup-open-azkar") {
    if (actor.role !== ROLE.SUPERADMIN) return Response.json({ error: { code: "SUPERADMIN_REQUIRED", message: "A superadmin must approve source cleanup." } }, { status: 403 });
    if (typeof body.planDigest !== "string" || !/^[a-f0-9]{64}$/.test(body.planDigest)) return Response.json({ error: { code: "DRY_RUN_APPROVAL_REQUIRED", message: "Prepare and approve the current cleanup dry-run first." } }, { status: 409 });
    const backupId = `openazkar_${body.planDigest}`;
    const backupRef = adminDB.collection(MASTER_CLEANUP_BACKUP_COLLECTION).doc(backupId);
    let checkpointSnapshot = await backupRef.get();
    if (!checkpointSnapshot.exists || checkpointSnapshot.data().state === "backing_up" && !checkpointSnapshot.data().plan) {
      const report = await readMasterDryRun(adminDB);
      if (report.openAzkarCleanup.planDigest !== body.planDigest) return Response.json({ error: { code: "CLEANUP_DRY_RUN_STALE", message: "Open Azkar records changed after the report. Prepare a new dry-run before cleanup." } }, { status: 409 });
      await backupRef.set({ backupId, source: "open-azkar-cleanup", planDigest: body.planDigest, plan: report.openAzkarCleanup.plan, state: "backing_up", backupCursor: 0, entryCursor: 0, topicCursor: 0, auditCursor: 0, createdBy: actor.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      checkpointSnapshot = await backupRef.get();
    }
    const checkpoint = checkpointSnapshot.data();
    if (checkpoint.planDigest !== body.planDigest) return Response.json({ error: { code: "CLEANUP_CHECKPOINT_MISMATCH", message: "The saved cleanup checkpoint does not match this dry-run digest." } }, { status: 409 });
    if (checkpoint.state === "cleanup_complete") return cleanupStepResponse(backupId, checkpoint, checkpoint.plan);
    try {
      return await runCleanupStep(backupRef, backupId, checkpoint);
    } catch (error) {
      if (error?.code === "CLEANUP_ENTRY_CHANGED") await backupRef.update({ state: "needs_review", failureCode: error.code, failureMessage: error.message, failedAt: FieldValue.serverTimestamp() });
      throw error;
    }
  }
  if (body.action !== "import-master") return Response.json({ error: { code: "INVALID_IMPORT_ACTION", message: "Use the master import action to resume or continue this draft import." } }, { status: 400 });
  const dataset = readMasterDevotionalDataset();
  const audit = auditMasterDevotionalDataset(dataset);
  const digest = masterDatasetDigest(dataset);
  if (!audit.valid) return Response.json({ error: { code: "MASTER_DATASET_INVALID", message: "The master dataset does not pass schema validation.", details: { errors: audit.errors } } }, { status: 422 });
  if (body.approvedDatasetDigest !== digest) return Response.json({ error: { code: "DRY_RUN_APPROVAL_REQUIRED", message: "Prepare and explicitly approve the current read-only dry-run before importing drafts." } }, { status: 409 });
  const importJobId = `masterv1_${digest}`;
  const importJobRef = adminDB.collection(MASTER_IMPORT_JOB_COLLECTION).doc(importJobId);
  let importJobSnapshot = await importJobRef.get();
  if (!importJobSnapshot.exists) {
    const preflight = await readMasterDryRun(adminDB);
    if (preflight.openAzkarCleanup.eligibleUnpublishedUnmodified > 0 || preflight.openAzkarCleanup.importedTopicsUnusedAndEligible > 0) return Response.json({ error: { code: "OPEN_AZKAR_CLEANUP_REQUIRED", message: "Review and approve the eligible Open Azkar cleanup before importing the replacement dataset." } }, { status: 409 });
    if (preflight.dataset.topicConflicts.length || preflight.dataset.existingContentDuplicateCount) return Response.json({ error: { code: "MASTER_IMPORT_CONFLICT", message: "The read-only report found topic or existing-content conflicts. Review them before importing; no records in this request were written.", details: { topicConflicts: preflight.dataset.topicConflicts, existingContentDuplicates: preflight.dataset.existingContentDuplicates } } }, { status: 409 });
    await adminDB.runTransaction(async (transaction) => {
      const current = await transaction.get(importJobRef);
      if (!current.exists) transaction.create(importJobRef, { jobId: importJobId, source: MASTER_DEVOTIONAL_IMPORT_SOURCE, datasetDigest: digest, state: "running", nextOffset: 0, imported: 0, skipped: 0, topicsCreated: 0, createdBy: actor.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    });
    importJobSnapshot = await importJobRef.get();
  }
  const importJob = importJobSnapshot.data();
  if (importJob.datasetDigest !== digest || importJob.source !== MASTER_DEVOTIONAL_IMPORT_SOURCE) return Response.json({ error: { code: "IMPORT_CHECKPOINT_MISMATCH", message: "The saved master import checkpoint does not match this dataset." } }, { status: 409 });
  if (importJob.state === "complete") return Response.json({ jobId: importJobId, state: "complete", done: true, nextStep: false, progress: { processed: dataset.entries.length, total: dataset.entries.length, imported: importJob.imported, skipped: importJob.skipped, topicsCreated: importJob.topicsCreated } });
  const offset = importJob.nextOffset || 0;
  const limit = MASTER_IMPORT_BATCH_LIMIT;

  const records = dataset.entries.slice(offset, offset + limit);
  const topicByKey = new Map(dataset.topics.map((topic) => [`${topic.categoryKey}:${topic.topicKey}`, topic]));
  const batchTopics = [...new Map(records.map((record) => {
    const source = topicByKey.get(`${record.categoryKey}:${record.topicKey}`);
    return [masterTopicId(record.categoryKey, record.topicKey), { topicId: masterTopicId(record.categoryKey, record.topicKey), categoryId: record.categoryKey, labelEn: source.labelEn, labelKn: source.labelKn }];
  })).values()];
  const topicConflicts = [];
  const topicLabelsById = new Map();
  for (const topic of batchTopics) {
    const snapshot = await adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topic.topicId).get();
    if (snapshot.exists) {
      const current = snapshot.data();
      if (current.categoryId !== topic.categoryId || (current.source !== MASTER_DEVOTIONAL_IMPORT_SOURCE && (current.labelEn !== topic.labelEn || current.labelKn !== topic.labelKn))) topicConflicts.push(topic.topicId);
      else topicLabelsById.set(topic.topicId, { labelEn: current.labelEn, labelKn: current.labelKn });
    }
  }
  if (topicConflicts.length) return Response.json({ error: { code: "MASTER_TOPIC_CONFLICT", message: "A master topic changed after the dry-run. No records in this batch were written.", details: { topicIds: topicConflicts } } }, { status: 409 });
  let imported = 0;
  let skipped = 0;
  let topicsCreated = 0;
  const failures = [];

  for (const record of records) {
    const externalSourceId = masterExternalSourceId(record.recordId);
    const registry = await adminDB.collection(DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION).doc(externalSourceId).get();
    const topicSource = topicByKey.get(`${record.categoryKey}:${record.topicKey}`);
    const topic = {
      topicId: masterTopicId(record.categoryKey, record.topicKey),
      topicKey: record.topicKey,
      categoryId: record.categoryKey,
      labelEn: topicLabelsById.get(masterTopicId(record.categoryKey, record.topicKey))?.labelEn || topicSource.labelEn,
      labelKn: topicLabelsById.get(masterTopicId(record.categoryKey, record.topicKey))?.labelKn || topicSource.labelKn,
      displayOrder: dataset.topics.filter((item) => item.categoryKey === record.categoryKey).findIndex((item) => item.topicKey === record.topicKey) + 1,
    };
    try {
      if (registry.exists && registry.data().deleted === true) {
        skipped += 1;
        continue;
      }
      const result = await createDevotionalDraft(adminDB, {
        categoryId: record.categoryKey,
        topicId: topic.topicId,
        topicLabelEn: topic.labelEn,
        topicLabelKn: topic.labelKn,
        headingEn: record.headingEn,
        headingKn: record.headingKn,
        textArabic: record.textArabic,
        sourceReference: record.sourceReference ?? null,
        displayOrder: record.displayOrder,
      }, actor, {
        externalSourceId,
        sourceMetadata: Object.fromEntries(Object.entries({
          source: MASTER_DEVOTIONAL_IMPORT_SOURCE,
          datasetVersion: dataset.schemaVersion,
          datasetDigest: digest,
          sourceRecordId: record.recordId,
          sourceProvider: record.sourceProvider,
          sourceUrl: record.sourceUrl,
          headingKnSourceUrl: record.headingKnSourceUrl,
          sourceGroups: record.sourceGroups,
          sourceVariants: record.sourceVariants,
          relatedPlacements: record.relatedPlacements,
          reviewStatus: "unreviewed",
          scholarReviewFlags: record.reviewFlags,
          translationProvider: null,
        }).filter(([, value]) => value !== undefined)),
      });
      const topicCreated = await ensureMasterTopic(topic, actor);
      if (result.alreadyImported) skipped += 1;
      else imported += 1;
      if (topicCreated) topicsCreated += 1;
    } catch (error) {
      failures.push({ recordId: record.recordId, message: error?.message || "Draft was not saved." });
    }
  }

  const proposedOffset = offset + records.length < dataset.entries.length ? offset + records.length : dataset.entries.length;
  const nextOffset = failures.length ? offset : proposedOffset;
  const state = failures.length ? "partial" : nextOffset >= dataset.entries.length ? "complete" : "running";
  await adminDB.runTransaction(async (transaction) => {
    const current = await transaction.get(importJobRef);
    if (!current.exists || current.data().nextOffset !== offset) return;
    transaction.update(importJobRef, {
      nextOffset,
      state,
      imported: (current.data().imported || 0) + imported,
      skipped: (current.data().skipped || 0) + skipped,
      topicsCreated: (current.data().topicsCreated || 0) + topicsCreated,
      failedRecordIds: failures.map((failure) => failure.recordId),
      updatedAt: FieldValue.serverTimestamp(),
      lastBatchStart: offset,
      lastBatchCount: records.length,
    });
  });
  const savedJob = (await importJobRef.get()).data();
  return Response.json({
    jobId: importJobId,
    source: MASTER_DEVOTIONAL_IMPORT_SOURCE,
    sourceDigest: digest,
    offset,
    batchCount: records.length,
    imported,
    skipped,
    topicsCreated,
    failedCount: failures.length,
    failedRecords: failures,
    nextOffset: savedJob.nextOffset,
    nextStep: savedJob.state === "running",
    done: savedJob.state === "complete",
    progress: { datasetTotal: dataset.entries.length, offsetEnd: offset + records.length, nextOffset: savedJob.nextOffset, imported: savedJob.imported || 0, skipped: savedJob.skipped || 0, topicsCreated: savedJob.topicsCreated || 0 },
    status: savedJob.state,
    translationsRequested: 0,
    published: 0,
  });
});
