import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "./firebaseAdmin.js";
import { ROLE } from "./roles.js";
import {
  DEVOTIONAL_AUDIT_COLLECTION,
  DEVOTIONAL_COLLECTION,
  DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION,
  DevotionalDatabaseError,
} from "./devotionalDatabase.js";
import { DEVOTIONAL_RELEASE_COLLECTION } from "./devotionalPublication.js";
import { permanentDeletionEligibility } from "./devotionalDeletionEligibility.js";

const CONTENT_ID = /^dv_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function assertAdmin(actor) {
  if (![ROLE.ADMIN, ROLE.SUPERADMIN].includes(actor?.role) || typeof actor.uid !== "string" || !actor.uid) {
    throw new DevotionalDatabaseError("Admin access is required", 403, "ADMIN_REQUIRED");
  }
}

export async function permanentlyDeleteDevotionalEntry(dbValue, contentId, actor) {
  assertAdmin(actor);
  if (typeof contentId !== "string" || !CONTENT_ID.test(contentId)) {
    throw new DevotionalDatabaseError("Invalid devotional content ID", 400, "INVALID_CONTENT_ID");
  }
  const db = dbValue || adminDB;
  const entryRef = db.collection(DEVOTIONAL_COLLECTION).doc(contentId);
  const result = await db.runTransaction(async (transaction) => {
    const entrySnapshot = await transaction.get(entryRef);
    if (!entrySnapshot.exists) return { deleted: false, code: "NOT_FOUND", message: "Devotional entry not found." };
    const releaseQuery = db.collection(DEVOTIONAL_RELEASE_COLLECTION);
    const sourceQuery = db.collection(DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION).where("contentId", "==", contentId);
    const auditQuery = db.collection(DEVOTIONAL_AUDIT_COLLECTION).where("targetContentId", "==", contentId);
    const [releaseSnapshot, sourceSnapshot, auditSnapshot, revisionSnapshot] = await Promise.all([
      transaction.get(releaseQuery), transaction.get(sourceQuery), transaction.get(auditQuery),
      transaction.get(entryRef.collection("revisions")),
    ]);
    const releases = releaseSnapshot.docs;
    const releaseItemSnapshots = await Promise.all(releases.map((release) => transaction.get(release.ref.collection("items").doc(contentId))));
    const releaseItems = releaseItemSnapshots.filter((snapshot) => snapshot.exists);
    const eligibility = permanentDeletionEligibility({
      entry: entrySnapshot.data(),
      releases: [],
      releaseItems,
      audits: auditSnapshot.docs.map((snapshot) => snapshot.data()),
    });
    if (!eligibility.eligible) return { deleted: false, ...eligibility };
    if (revisionSnapshot.size + sourceSnapshot.size + 2 > 500) {
      return { deleted: false, code: "CHILD_RECORD_LIMIT", message: "This entry has too many owned records for a safe atomic deletion." };
    }
    revisionSnapshot.docs.forEach((revision) => transaction.delete(revision.ref));
    sourceSnapshot.docs.forEach((source) => {
      if (source.data().contentId === contentId) transaction.delete(source.ref);
    });
    transaction.delete(entryRef);
    transaction.create(db.collection(DEVOTIONAL_AUDIT_COLLECTION).doc(), {
      actorUid: actor.uid,
      actorRole: actor.role,
      event: "devotional_permanently_deleted",
      targetContentId: contentId,
      revisionId: entrySnapshot.data().contentRevision ?? null,
      details: { removedRevisionCount: revisionSnapshot.size, removedSourceRecordCount: sourceSnapshot.size },
      createdAt: FieldValue.serverTimestamp(),
    });
    return { deleted: true, contentId };
  });
  if (!result.deleted && result.code) throw new DevotionalDatabaseError(result.message, result.code === "NOT_FOUND" ? 404 : 409, result.code);
  return result;
}
