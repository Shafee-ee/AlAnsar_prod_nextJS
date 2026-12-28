import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { DEVOTIONAL_COLLECTION, DevotionalDatabaseError } from "@/lib/devotionalDatabase";
import { DEVOTIONAL_TOPIC_COLLECTION, duplicateTopicNameHeadings, validateTopic } from "@/lib/devotionalTopics";
import { publishDevotionalTopicChange } from "@/lib/devotionalPublication";
import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";

export const PATCH = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor, params }) => {
  const body = await readJson(request);
  const { topicId } = await params;
  const ref = adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topicId);
  const snapshot = await ref.get();
  if (!snapshot.exists) return Response.json({ error: { code: "TOPIC_NOT_FOUND", message: "Topic not found." } }, { status: 404 });
  const next = { ...snapshot.data(), ...body, topicId };
  const previousRevision = snapshot.data().topicRevision ?? 1;
  if (!Number.isSafeInteger(body.expectedTopicRevision) || body.expectedTopicRevision !== previousRevision) return Response.json({ error: { code: "TOPIC_REVISION_STALE", message: "This topic changed in another session. Reload it before saving.", details: { expectedTopicRevision: body.expectedTopicRevision, actualTopicRevision: previousRevision } } }, { status: 409 });
  if (typeof body.operationId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(body.operationId)) return Response.json({ error: { code: "INVALID_OPERATION_ID", message: "A publication operation ID is required." } }, { status: 400 });
  if (next.categoryId !== snapshot.data().categoryId) return Response.json({ error: { code: "TOPIC_CATEGORY_MOVE_UNSUPPORTED", message: "Move assigned entries to the new category before changing a topic category." } }, { status: 409 });
  if (!validateTopic(next)) return Response.json({ error: { code: "INVALID_TOPIC", message: "Topic fields are invalid." } }, { status: 400 });
  const topicRevision = previousRevision + 1;
  await adminDB.runTransaction(async (transaction) => {
    const current = await transaction.get(ref);
    const actualRevision = current.exists ? current.data().topicRevision ?? 1 : null;
    if (actualRevision !== previousRevision) throw new DevotionalDatabaseError("This topic changed in another session. Reload it before saving.", 409, "TOPIC_REVISION_STALE");
    const categoryTopics = await transaction.get(adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).where("categoryId", "==", next.categoryId));
    const headings = duplicateTopicNameHeadings(categoryTopics.docs.map((doc) => ({ topicId: doc.id, ...doc.data() })), next, topicId);
    if (headings.length) {
      const heading = headings.join(" and ");
      throw new DevotionalDatabaseError(`${heading} topic heading${headings.length > 1 ? "s are" : " is"} already used in this category.`, 409, "TOPIC_DUPLICATE_NAME", { headings });
    }
    transaction.update(ref, { categoryId: next.categoryId, labelEn: next.labelEn.trim(), labelKn: next.labelKn.trim(), displayOrder: next.displayOrder, topicRevision, updatedBy: actor.uid, updatedAt: FieldValue.serverTimestamp() });
  });
  try {
    const publication = await publishDevotionalTopicChange(undefined, topicId, { actor, topicRevision, operationId: body.operationId });
    return Response.json({ topic: { ...next, topicRevision }, publication }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return Response.json({ error: { code: error?.code || "TOPIC_PUBLICATION_FAILED", message: "The topic was saved but its library update did not activate. Retry publishing the saved topic.", details: { retryable: true, topicRevision } } }, { status: error?.status || 409, headers: { "Cache-Control": "private, no-store" } });
  }
});

export const DELETE = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor, params }) => {
  const body = await readJson(request);
  const { topicId } = await params;
  const ref = adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topicId);
  const topicSnapshot = await ref.get();
  if (!topicSnapshot.exists) return Response.json({ error: { code: "TOPIC_NOT_FOUND", message: "Topic not found." } }, { status: 404 });
  const entries = await adminDB.collection(DEVOTIONAL_COLLECTION).where("topicId", "==", topicId).get();
  if (entries.size && body.confirmEntries !== true) return Response.json({ error: { code: "TOPIC_HAS_ENTRIES", message: `This topic contains ${entries.size} entries. Confirm to remove the topic from the published library. Entries keep their source topic ID and editorial history.` } }, { status: 409 });
  const previousRevision = topicSnapshot.data().topicRevision ?? 1;
  const topicRevision = previousRevision + 1;
  const operationId = body.operationId;
  if (typeof operationId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(operationId)) return Response.json({ error: { code: "INVALID_OPERATION_ID", message: "A publication operation ID is required." } }, { status: 400 });
  await adminDB.runTransaction(async (transaction) => {
    const current = await transaction.get(ref);
    if (!current.exists || (current.data().topicRevision ?? 1) !== previousRevision) throw new DevotionalDatabaseError("This topic changed in another session. Reload it before deleting.", 409, "TOPIC_REVISION_STALE");
    transaction.update(ref, { active: false, topicRevision, updatedBy: actor.uid, updatedAt: FieldValue.serverTimestamp() });
  });
  try {
    const publication = await publishDevotionalTopicChange(undefined, topicId, { actor, topicRevision, operationId });
    return Response.json({ deleted: true, topicRevision, publication }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return Response.json({ error: { code: error?.code || "TOPIC_PUBLICATION_FAILED", message: "The topic was hidden from editing but its library update did not activate. Retry publishing the saved change.", details: { retryable: true, topicRevision } } }, { status: error?.status || 409, headers: { "Cache-Control": "private, no-store" } });
  }
});
