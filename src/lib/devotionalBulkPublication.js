import { createHash } from "node:crypto";
import { adminDB } from "./firebaseAdmin.js";
import { DEVOTIONAL_COLLECTION, DevotionalDatabaseError } from "./devotionalDatabase.js";
import { DEVOTIONAL_STATUS } from "./devotionalValidation.js";
import { DEVOTIONAL_OPERATION_BATCH_SIZE } from "./devotionalImportCheckpoints.js";
import { generateDevotionalPublicationRelease, publishDevotionalRevision } from "./devotionalPublication.js";

export const DEVOTIONAL_BULK_PUBLICATION_JOB_COLLECTION = "devotional_bulk_publication_jobs";

function database(value) { return value || adminDB; }

function excludedSource(entry) {
  const metadata = entry?.sourceMetadata || {};
  const work = metadata.sourceWork || {};
  const source = `${metadata.source || ""} ${work.sourceType || ""} ${work.recordType || ""}`.toLowerCase();
  return metadata.withheld === true || work.withheld === true
    || metadata.sourceAcquisitionQueue === true || work.sourceAcquisitionQueue === true
    || /acquisition.queue|source.queue/.test(source)
    || (/structured-devotional/.test(source) && work.importEligibility !== "draft-only");
}

export async function readDevotionalBulkPublicationPreview(dbValue) {
  const db = database(dbValue);
  const snapshot = await db.collection(DEVOTIONAL_COLLECTION).get();
  const eligible = [];
  let excludedDrafts = 0;
  for (const doc of snapshot.docs) {
    const entry = doc.data();
    if (entry.status !== DEVOTIONAL_STATUS.DRAFT) continue;
    if (excludedSource(entry)) { excludedDrafts += 1; continue; }
    eligible.push({ contentId: doc.id, contentRevision: entry.contentRevision, categoryId: entry.categoryId, displayOrder: entry.displayOrder });
  }
  eligible.sort((a, b) => a.categoryId.localeCompare(b.categoryId)
    || (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || a.contentId.localeCompare(b.contentId));
  const digest = createHash("sha256").update(JSON.stringify(eligible), "utf8").digest("hex");
  const jobsSnapshot = await db.collection(DEVOTIONAL_BULK_PUBLICATION_JOB_COLLECTION).get();
  const resumableJob = jobsSnapshot.docs.map((doc) => ({ jobId: doc.id, ...doc.data() }))
    .filter((job) => ["publishing", "ready_for_release"].includes(job.state))
    .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0))[0];
  return { mode: "read-only-preview", totalEligible: eligible.length, excludedDrafts, digest, ...(resumableJob ? { resumableJob: summarize(resumableJob) } : {}) };
}

function summarize(job) {
  return {
    jobId: job.jobId,
    state: job.state,
    totalEligible: job.totalEligible,
    published: job.published || 0,
    skipped: job.skipped || 0,
    failed: job.failed || 0,
    cursor: job.cursor || 0,
    release: job.release || null,
    failures: job.failures || [],
    done: job.state === "complete",
  };
}

async function processBatch(db, jobRef, job, actor) {
  const start = job.cursor || 0;
  const batch = job.entries.slice(start, start + DEVOTIONAL_OPERATION_BATCH_SIZE);
  let published = job.published || 0;
  let skipped = job.skipped || 0;
  let failed = job.failed || 0;
  const failures = [...(job.failures || [])];
  for (const planned of batch) {
    try {
      const currentSnapshot = await db.collection(DEVOTIONAL_COLLECTION).doc(planned.contentId).get();
      if (!currentSnapshot.exists) { skipped += 1; continue; }
      const current = currentSnapshot.data();
      if (current.status === DEVOTIONAL_STATUS.PUBLISHED && current.contentRevision === planned.contentRevision && current.publishedRevision === planned.contentRevision) {
        published += 1;
        continue;
      }
      if (current.status !== DEVOTIONAL_STATUS.DRAFT || current.contentRevision !== planned.contentRevision || excludedSource(current)) {
        skipped += 1;
        continue;
      }
      await publishDevotionalRevision(db, planned.contentId, { actor, expectedContentRevision: planned.contentRevision });
      published += 1;
    } catch (error) {
      failed += 1;
      failures.push({ contentId: planned.contentId, code: error?.code || "PUBLICATION_FAILED", message: error?.message || "Entry publication failed." });
    }
  }
  const cursor = start + batch.length;
  await jobRef.update({
    cursor,
    published,
    skipped,
    failed,
    failures,
    state: cursor >= job.entries.length ? "ready_for_release" : "publishing",
    updatedAt: new Date(),
  });
  return { ...job, cursor, published, skipped, failed, failures, state: cursor >= job.entries.length ? "ready_for_release" : "publishing" };
}

export async function runDevotionalBulkPublicationStep(dbValue, { digest, jobId, actor }) {
  const db = database(dbValue);
  if (!actor?.uid || !actor?.role) throw new DevotionalDatabaseError("An authorized devotional editor is required", 403, "ACTOR_REQUIRED");
  let jobRef;
  let job;
  if (!jobId) {
    if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)) throw new DevotionalDatabaseError("A valid preview digest is required", 400, "INVALID_PREVIEW_DIGEST");
    const preview = await readDevotionalBulkPublicationPreview(db);
    if (preview.digest !== digest) throw new DevotionalDatabaseError("The draft library changed after preview. Refresh the preview before confirming.", 409, "BULK_PREVIEW_STALE");
    const snapshot = await db.collection(DEVOTIONAL_COLLECTION).get();
    const entries = snapshot.docs.filter((doc) => doc.data().status === DEVOTIONAL_STATUS.DRAFT && !excludedSource(doc.data()))
      .map((doc) => ({ contentId: doc.id, contentRevision: doc.data().contentRevision, categoryId: doc.data().categoryId, displayOrder: doc.data().displayOrder }))
      .sort((a, b) => a.categoryId.localeCompare(b.categoryId) || (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || a.contentId.localeCompare(b.contentId));
    jobId = `bulk-publish-${digest.slice(0, 48)}`;
    jobRef = db.collection(DEVOTIONAL_BULK_PUBLICATION_JOB_COLLECTION).doc(jobId);
    const candidate = { jobId, digest, entries, totalEligible: entries.length, state: entries.length ? "publishing" : "ready_for_release", cursor: 0, published: 0, skipped: 0, failed: 0, failures: [], createdBy: actor.uid, createdAt: new Date() };
    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(jobRef);
      if (existing.exists) { job = existing.data(); return; }
      transaction.create(jobRef, candidate);
      job = candidate;
    });
  } else {
    if (typeof jobId !== "string" || !/^bulk-publish-[a-f0-9]{48}$/.test(jobId)) throw new DevotionalDatabaseError("Invalid bulk publication job ID", 400, "INVALID_BULK_JOB_ID");
    jobRef = db.collection(DEVOTIONAL_BULK_PUBLICATION_JOB_COLLECTION).doc(jobId);
    const snapshot = await jobRef.get();
    if (!snapshot.exists) throw new DevotionalDatabaseError("Bulk publication job not found", 404, "BULK_JOB_NOT_FOUND");
    job = snapshot.data();
  }

  if (job.state === "complete" || job.state === "release_failed") return summarize(job);
  if (job.state === "publishing") job = await processBatch(db, jobRef, job, actor);
  if (job.state === "ready_for_release") {
    if (job.totalEligible === 0) {
      await jobRef.update({ state: "complete", updatedAt: new Date() });
      return summarize({ ...job, state: "complete" });
    }
    const release = await generateDevotionalPublicationRelease(db, {
      actor,
      operationId: `bulk-publication-${job.digest.slice(0, 40)}`,
    });
    const state = release.state === "active" || release.state === "superseded" ? "complete" : "release_failed";
    const updated = { ...job, release: { state: release.state, releaseId: release.releaseId, failureCode: release.failureCode || null }, state };
    await jobRef.update({ release: updated.release, state, updatedAt: new Date() });
    return summarize(updated);
  }
  return summarize(job);
}
