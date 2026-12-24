import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { createDevotionalDraft, DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION } from "@/lib/devotionalDatabase";
import { DEVOTIONAL_TOPIC_COLLECTION } from "@/lib/devotionalTopics";
import { MASTER_DEVOTIONAL_IMPORT_SOURCE, auditMasterDevotionalDataset, masterDatasetDigest, masterExternalSourceId, masterTopicId, readMasterDevotionalDataset } from "@/lib/masterDevotionalDataset";
import { MASTER_CLEANUP_BACKUP_COLLECTION, MASTER_IMPORT_BATCH_LIMIT, readMasterDryRun } from "@/lib/masterDevotionalImport";
import { isUnmodifiedOpenAzkarTopic } from "@/lib/openAzkarTopicCleanup";
import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async () => {
  const report = await readMasterDryRun(adminDB);
  return Response.json({ mode: "read-only-dry-run", firebaseWrites: 0, translationsRequested: 0, ...report }, { headers: { "Cache-Control": "private, no-store" } });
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

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  if (body.action === "cleanup-open-azkar") {
    if (actor.role !== ROLE.SUPERADMIN) return Response.json({ error: { code: "SUPERADMIN_REQUIRED", message: "A superadmin must approve source cleanup." } }, { status: 403 });
    if (typeof body.planDigest !== "string" || !/^[a-f0-9]{64}$/.test(body.planDigest)) return Response.json({ error: { code: "DRY_RUN_APPROVAL_REQUIRED", message: "Prepare and approve the current cleanup dry-run first." } }, { status: 409 });
    const backupId = `openazkar_${body.planDigest}`;
    const backupRef = adminDB.collection(MASTER_CLEANUP_BACKUP_COLLECTION).doc(backupId);
    let backup = await backupRef.get();
    if (backup.exists && backup.data().state === "cleanup_complete") return Response.json({ state: "cleanup_complete", backupId, backedUpRecordCount: backup.data().backedUpRecordCount, entriesRemoved: backup.data().entriesRemoved, registriesRemoved: backup.data().registriesRemoved, topicsRemoved: backup.data().topicsRemoved }, { headers: { "Cache-Control": "private, no-store" } });
    let plan;
    if (backup.exists && backup.data().state === "backup_complete") {
      plan = backup.data().plan;
    } else {
      const report = await readMasterDryRun(adminDB);
      if (report.openAzkarCleanup.planDigest !== body.planDigest) return Response.json({ error: { code: "CLEANUP_DRY_RUN_STALE", message: "Open Azkar records changed after the report. Prepare a new dry-run before cleanup." } }, { status: 409 });
      plan = report.openAzkarCleanup.plan;
      await backupRef.set({ backupId, source: "open-azkar-cleanup", planDigest: body.planDigest, plan, state: "backing_up", createdBy: actor.uid, createdAt: FieldValue.serverTimestamp() }, { merge: true });
      const backupRows = [];
      for (const registryId of plan.registryIds) {
        const snapshot = await adminDB.collection(DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION).doc(registryId).get();
        if (snapshot.exists) backupRows.push({ key: `registry_${registryId}`, kind: "registry", value: snapshot.data() });
      }
      for (const selected of plan.entries) {
        const ref = adminDB.collection("devotionals").doc(selected.contentId);
        const entrySnapshot = await ref.get();
        if (entrySnapshot.exists) backupRows.push({ key: `entry_${selected.contentId}`, kind: "entry", value: entrySnapshot.data() });
        for (const revisionId of selected.revisionIds) {
          const revisionSnapshot = await ref.collection("revisions").doc(revisionId).get();
          if (revisionSnapshot.exists) backupRows.push({ key: `revision_${selected.contentId}_${revisionId}`, kind: "revision", value: revisionSnapshot.data() });
        }
      }
      for (const auditId of plan.auditIds) {
        const snapshot = await adminDB.collection("devotional_audit").doc(auditId).get();
        if (snapshot.exists) backupRows.push({ key: `audit_${auditId}`, kind: "audit", value: snapshot.data() });
      }
      for (const topicId of plan.topicIds) {
        const snapshot = await adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topicId).get();
        if (snapshot.exists) backupRows.push({ key: `topic_${topicId}`, kind: "topic", value: snapshot.data() });
      }
      for (let offset = 0; offset < backupRows.length; offset += 400) {
        const batch = adminDB.batch();
        for (const row of backupRows.slice(offset, offset + 400)) batch.set(backupRef.collection("records").doc(row.key), { kind: row.kind, value: row.value });
        await batch.commit();
      }
      await backupRef.update({ state: "backup_complete", backedUpRecordCount: backupRows.length, backedUpAt: FieldValue.serverTimestamp() });
    }

    for (const selected of plan.entries) {
      const entryRef = adminDB.collection("devotionals").doc(selected.contentId);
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
    let topicsRemoved = 0;
    for (const topicId of plan.topicIds) {
      const topicRef = adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topicId);
      const removed = await adminDB.runTransaction(async (transaction) => {
        const topicSnapshot = await transaction.get(topicRef);
        const remainingReferences = await transaction.get(adminDB.collection("devotionals").where("topicId", "==", topicId).limit(1));
        if (!topicSnapshot.exists || !isUnmodifiedOpenAzkarTopic({ topicId: topicSnapshot.id, ...topicSnapshot.data() }) || !remainingReferences.empty) return false;
        transaction.delete(topicRef);
        return true;
      });
      if (removed) topicsRemoved += 1;
    }
    const deleteRefs = plan.auditIds.map((id) => adminDB.collection("devotional_audit").doc(id));
    for (let offset = 0; offset < deleteRefs.length; offset += 400) {
      const deleteBatch = adminDB.batch();
      deleteRefs.slice(offset, offset + 400).forEach((ref) => deleteBatch.delete(ref));
      await deleteBatch.commit();
    }
    const completedBackupSnapshot = await backupRef.get();
    await backupRef.update({ state: "cleanup_complete", backedUpRecordCount: completedBackupSnapshot.data().backedUpRecordCount ?? backupRows.length, entriesRemoved: plan.entries.length, registriesRemoved: plan.registryIds.length, topicsRemoved, completedAt: FieldValue.serverTimestamp() });
    const completedBackup = await backupRef.get();
    return Response.json({ state: "cleanup_complete", backupId, backedUpRecordCount: completedBackup.data().backedUpRecordCount, entriesRemoved: plan.entries.length, registriesRemoved: plan.registryIds.length, topicsRemoved: completedBackup.data().topicsRemoved }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const dataset = readMasterDevotionalDataset();
  const audit = auditMasterDevotionalDataset(dataset);
  const digest = masterDatasetDigest(dataset);
  if (!audit.valid) return Response.json({ error: { code: "MASTER_DATASET_INVALID", message: "The master dataset does not pass schema validation.", details: { errors: audit.errors } } }, { status: 422 });
  if (body.approvedDatasetDigest !== digest) return Response.json({ error: { code: "DRY_RUN_APPROVAL_REQUIRED", message: "Prepare and explicitly approve the current read-only dry-run before importing drafts." } }, { status: 409 });
  const preflight = await readMasterDryRun(adminDB);
  if (preflight.openAzkarCleanup.eligibleUnpublishedUnmodified > 0 || preflight.openAzkarCleanup.importedTopicsUnusedAndEligible > 0) return Response.json({ error: { code: "OPEN_AZKAR_CLEANUP_REQUIRED", message: "Review and approve the eligible Open Azkar cleanup before importing the replacement dataset." } }, { status: 409 });
  if (preflight.dataset.topicConflicts.length || preflight.dataset.existingContentDuplicateCount) return Response.json({ error: { code: "MASTER_IMPORT_CONFLICT", message: "The read-only report found topic or existing-content conflicts. Review them before importing; no records in this request were written.", details: { topicConflicts: preflight.dataset.topicConflicts, existingContentDuplicates: preflight.dataset.existingContentDuplicates } } }, { status: 409 });
  const offset = body.offset ?? 0;
  const limit = body.limit ?? MASTER_IMPORT_BATCH_LIMIT;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= dataset.entries.length || !Number.isInteger(limit) || limit < 1 || limit > MASTER_IMPORT_BATCH_LIMIT) {
    return Response.json({ error: { code: "INVALID_IMPORT_RANGE", message: `Import batches must contain 1 to ${MASTER_IMPORT_BATCH_LIMIT} records and start within the dataset.` } }, { status: 400 });
  }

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

  const nextOffset = offset + records.length < dataset.entries.length ? offset + records.length : null;
  return Response.json({
    source: MASTER_DEVOTIONAL_IMPORT_SOURCE,
    sourceDigest: digest,
    offset,
    batchCount: records.length,
    imported,
    skipped,
    topicsCreated,
    failedCount: failures.length,
    failedRecords: failures,
    nextOffset: failures.length ? offset : nextOffset,
    progress: { datasetTotal: dataset.entries.length, offsetEnd: offset + records.length },
    status: failures.length ? "partial" : nextOffset === null ? "drafts_saved" : "batch_saved",
    translationsRequested: 0,
    published: 0,
  });
});
