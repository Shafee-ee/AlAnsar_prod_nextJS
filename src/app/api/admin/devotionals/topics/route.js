import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { DEVOTIONAL_TOPIC_COLLECTION, duplicateTopicNameHeadings, validateTopic } from "@/lib/devotionalTopics";
import { DevotionalDatabaseError } from "@/lib/devotionalDatabase";
import {
  DEVOTIONAL_CATALOG_COLLECTION,
  DEVOTIONAL_CATALOG_CURRENT_ID,
  DEVOTIONAL_RELEASE_COLLECTION,
  publishDevotionalTopicChange,
} from "@/lib/devotionalPublication";
import { ROLE } from "@/lib/roles";
import { DEVOTIONAL_CATEGORY_IDS, canonicalDevotionalCategoryId } from "@/lib/devotionalCategories";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";

export const GET = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request) => {
  const categoryId = new URL(request.url).searchParams.get("categoryId");
  const [snapshot, currentSnapshot] = await Promise.all([
    adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).get(),
    adminDB.collection(DEVOTIONAL_CATALOG_COLLECTION).doc(DEVOTIONAL_CATALOG_CURRENT_ID).get(),
  ]);
  let releaseTopics = null;
  if (currentSnapshot.exists && currentSnapshot.data()?.releaseId) {
    const releaseSnapshot = await adminDB.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(currentSnapshot.data().releaseId).get();
    if (releaseSnapshot.exists && Array.isArray(releaseSnapshot.data()?.topicMetadata)) {
      releaseTopics = new Map(releaseSnapshot.data().topicMetadata.map((topic) => [topic.topicId, topic]));
    }
  }
  const topics = snapshot.docs.map((doc) => {
    const data = doc.data();
    return { topicId: doc.id, ...data, categoryId: canonicalDevotionalCategoryId(data.categoryId), ...(data.categoryId === "dua" && doc.id === "quranic" ? { labelKn: "ಕುರ್‌ಆನಿನ ದುಆಗಳು" } : {}) };
  })
    .map((topic) => {
      const released = releaseTopics?.get(topic.topicId);
      const revisionPending = releaseTopics === null
        && (topic.topicRevision ?? 1) !== (topic.publishedTopicRevision ?? 0);
      const releasePending = released && (topic.active === false
        || canonicalDevotionalCategoryId(released.categoryId) !== canonicalDevotionalCategoryId(topic.categoryId)
        || released.labelEn !== topic.labelEn
        || released.labelKn !== topic.labelKn
        || released.displayOrder !== topic.displayOrder);
      return { ...topic, pendingPublication: Boolean(revisionPending || releasePending) };
    })
    .filter((topic) => !categoryId || canonicalDevotionalCategoryId(topic.categoryId) === canonicalDevotionalCategoryId(categoryId))
    .filter((topic) => topic.active !== false || topic.pendingPublication)
    .sort((a, b) => a.categoryId.localeCompare(b.categoryId) || a.displayOrder - b.displayOrder || a.topicId.localeCompare(b.topicId));
  return Response.json({ topics }, { headers: { "Cache-Control": "private, no-store" } });
});

export const POST = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  if (typeof body.operationId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(body.operationId)) return Response.json({ error: { code: "INVALID_OPERATION_ID", message: "A publication operation ID is required." } }, { status: 400 });
  if (!DEVOTIONAL_CATEGORY_IDS.includes(body.categoryId)) return Response.json({ error: { code: "INVALID_CATEGORY", message: "Choose an active devotional category." } }, { status: 400 });
  if (!validateTopic(body)) return Response.json({ error: { code: "INVALID_TOPIC", message: "Provide a category, topic ID, English and Kannada labels, and a positive display order." } }, { status: 400 });
  const ref = adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(body.topicId);
  await adminDB.runTransaction(async (transaction) => {
    const existing = await transaction.get(ref);
    if (existing.exists) throw new DevotionalDatabaseError("That topic ID already exists.", 409, "TOPIC_EXISTS");
    const categoryTopics = await transaction.get(adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).where("categoryId", "==", body.categoryId));
    const headings = duplicateTopicNameHeadings(categoryTopics.docs.map((doc) => ({ topicId: doc.id, ...doc.data() })), body);
    if (headings.length) {
      const heading = headings.join(" and ");
      throw new DevotionalDatabaseError(`${heading} topic heading${headings.length > 1 ? "s are" : " is"} already used in this category.`, 409, "TOPIC_DUPLICATE_NAME", { headings });
    }
    transaction.create(ref, { topicId: body.topicId, categoryId: body.categoryId, labelEn: body.labelEn.trim(), labelKn: body.labelKn.trim(), displayOrder: body.displayOrder, topicRevision: 1, active: true, createdBy: actor.uid, updatedBy: actor.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  });
  try {
    const publication = await publishDevotionalTopicChange(undefined, body.topicId, { actor, topicRevision: 1, operationId: body.operationId });
    return Response.json({ topicId: body.topicId, topicRevision: 1, publication }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return Response.json({ error: { code: error?.code || "TOPIC_PUBLICATION_FAILED", message: "The topic was saved but its library update did not activate. Retry publishing the saved topic.", details: { retryable: true, topicRevision: 1 } } }, { status: error?.status || 409, headers: { "Cache-Control": "private, no-store" } });
  }
});
