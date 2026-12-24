import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { DEVOTIONAL_TOPIC_COLLECTION } from "@/lib/devotionalTopics";
import { readOpenAzkarDataset } from "@/lib/openAzkarDataset";
import { geminiTranslateBatch } from "@/lib/geminiTranslate";
import { createDevotionalDraft } from "@/lib/devotionalDatabase";
import { adminDB } from "@/lib/firebaseAdmin";
import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async () => {
  const { sourceCommit, audit } = readOpenAzkarDataset();
  return Response.json({ source: "ModatherAli/open-azkar", sourceCommit, mode: "dry-run", firebaseWrites: 0, translationsRequested: 0, audit, notes: ["All clear candidate entries are imported as drafts.", "Arabic text is stored without transformation.", "Missing references and classification questions remain flagged for scholar review.", "82 Names of Allah are excluded pending a scholar-approved category decision."] });
});

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  const offset = body.offset ?? 0;
  const limit = body.limit ?? 10;
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 10) return Response.json({ error: { code: "INVALID_IMPORT_RANGE", message: "Import batches may contain between 1 and 10 entries." } }, { status: 400 });
  const dataset = readOpenAzkarDataset();
  if (offset > dataset.entries.length) return Response.json({ error: { code: "INVALID_IMPORT_RANGE", message: "Import offset is outside this source snapshot." } }, { status: 400 });
  const records = dataset.entries.slice(offset, offset + limit);
  const topicMap = new Map(dataset.topics.map((topic) => [topic.topicId, topic]));
  const translationItems = [];
  const topicTranslationKeys = new Map();
  records.forEach((record, index) => {
    const topic = topicMap.get(record.topicId);
    const topicKey = `topic_${record.topicId}`;
    if (!topicTranslationKeys.has(topicKey)) {
      topicTranslationKeys.set(topicKey, topic);
      translationItems.push({ key: topicKey, text: topic.sourceTopic });
    }
    translationItems.push({ key: `entry_${index}`, text: record.textArabic.slice(0, 900) });
  });
  const [en, kn] = await Promise.all([geminiTranslateBatch(translationItems, "English"), geminiTranslateBatch(translationItems, "Kannada")]);
  const now = FieldValue.serverTimestamp();
  const writeTopics = new Map();
  for (const topic of topicTranslationKeys.values()) {
    writeTopics.set(topic.topicId, {
      topicId: topic.topicId,
      categoryId: topic.categoryId,
      labelEn: en[`topic_${topic.topicId}`],
      labelKn: kn[`topic_${topic.topicId}`],
      source: "open-azkar",
      sourceTopicArabic: topic.sourceTopic,
      createdBy: actor.uid,
      createdAt: now,
      updatedAt: now,
    });
  }
  const topicsWritten = [];
  for (const [topicId, topic] of writeTopics) {
    const ref = adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topicId);
    await adminDB.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      if (!existing.exists) { transaction.create(ref, { ...topic, active: true, displayOrder: 1 }); topicsWritten.push(topicId); }
    });
  }
  let imported = 0;
  let skipped = 0;
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    const storedTopic = (await adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(record.topicId).get()).data();
    const result = await createDevotionalDraft(adminDB, {
      categoryId: record.categoryId,
      topicId: record.topicId,
      topicLabelEn: storedTopic.labelEn,
      topicLabelKn: storedTopic.labelKn,
      headingEn: en[`entry_${index}`],
      headingKn: kn[`entry_${index}`],
      textArabic: record.textArabic,
      sourceReference: record.sourceReference,
      displayOrder: offset + index + 1,
    }, actor, {
      externalSourceId: `openazkar_${createHash("sha256").update(`${record.file}:${record.sourceId}`).digest("hex")}`,
      sourceMetadata: {
        source: "open-azkar",
        sourceCommit: dataset.sourceCommit,
        sourceFile: record.file,
        sourceRecordId: record.sourceId,
        sourceTopicOriginal: record.sourceTopic,
        repetitionCount: record.repetitionCount,
        referenceStatus: record.sourceReference ? "provided" : "missing",
        scholarReviewFlags: record.review,
        translationProvider: "Gemini",
        translationModel: "gemini-3.5-flash-lite",
      },
    });
    if (result.alreadyImported) skipped += 1; else imported += 1;
  }
  return Response.json({ sourceCommit: dataset.sourceCommit, offset, nextOffset: offset + records.length < dataset.entries.length ? offset + records.length : null, batchCount: records.length, imported, skipped, topicsCreated: topicsWritten.length, status: "drafts_saved" });
});
