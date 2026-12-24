import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { DEVOTIONAL_TOPIC_COLLECTION } from "@/lib/devotionalTopics";
import { readOpenAzkarDataset } from "@/lib/openAzkarDataset";
import { geminiTranslateBatchWithRetry } from "@/lib/geminiTranslate";
import { createDevotionalDraft, DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION } from "@/lib/devotionalDatabase";
import { adminDB } from "@/lib/firebaseAdmin";
import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async () => {
  const { sourceCommit, audit } = readOpenAzkarDataset();
  return Response.json({ source: "ModatherAli/open-azkar", sourceCommit, mode: "dry-run", firebaseWrites: 0, translationsRequested: 0, audit, notes: ["All clear candidate entries are imported as drafts.", "Arabic text is stored without transformation.", "Missing references and classification questions remain flagged for scholar review.", "82 Names of Allah are excluded pending a scholar-approved category decision."] });
});

function externalSourceId(record) {
  return `openazkar_${createHash("sha256").update(`${record.file}:${record.sourceId}`).digest("hex")}`;
}

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  const offset = body.offset ?? 0;
  const limit = body.limit ?? 10;
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 10) return Response.json({ error: { code: "INVALID_IMPORT_RANGE", message: "Import batches may contain between 1 and 10 entries." } }, { status: 400 });
  const dataset = readOpenAzkarDataset();
  if (offset > dataset.entries.length) return Response.json({ error: { code: "INVALID_IMPORT_RANGE", message: "Import offset is outside this source snapshot." } }, { status: 400 });
  const records = dataset.entries.slice(offset, offset + limit);
  const topicMap = new Map(dataset.topics.map((topic) => [topic.topicId, topic]));
  const recordStates = await Promise.all(records.map(async (record, index) => {
    const sourceId = externalSourceId(record);
    const existing = await adminDB.collection(DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION).doc(sourceId).get();
    return { record, index, sourceId, alreadyImported: existing.exists };
  }));
  const skippedRecords = recordStates.filter((item) => item.alreadyImported);
  const eligibleRecords = recordStates.filter((item) => !item.alreadyImported);
  const topicDocs = new Map();
  const topicTranslationItems = new Map();
  for (const { record } of eligibleRecords) {
    if (topicDocs.has(record.topicId)) continue;
    const snapshot = await adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(record.topicId).get();
    const stored = snapshot.exists ? snapshot.data() : null;
    topicDocs.set(record.topicId, stored);
    const topic = topicMap.get(record.topicId);
    if (!stored?.labelEn || !stored?.labelKn) {
      topicTranslationItems.set(record.topicId, {
        key: `topic:${record.topicId}`,
        text: topic?.sourceTopic || record.sourceTopic,
        needEnglish: !stored?.labelEn,
        needKannada: !stored?.labelKn,
      });
    }
  }

  const entryTranslationItems = eligibleRecords.map(({ record, sourceId }) => ({
    key: `entry:${sourceId}`,
    text: record.textArabic.slice(0, 900),
  }));
  const translationItems = [...entryTranslationItems, ...[...topicTranslationItems.values()].map(({ key, text }) => ({ key, text }))];
  if (translationItems.length > 24) return Response.json({ error: { code: "IMPORT_TRANSLATION_BATCH_TOO_LARGE", message: "This source batch needs too many translations. Reduce the import batch size and retry." } }, { status: 400 });
  const englishItems = [...entryTranslationItems, ...[...topicTranslationItems.values()].filter((item) => item.needEnglish).map(({ key, text }) => ({ key, text }))];
  const kannadaItems = [...entryTranslationItems, ...[...topicTranslationItems.values()].filter((item) => item.needKannada).map(({ key, text }) => ({ key, text }))];
  const [english, kannada] = await Promise.all([
    geminiTranslateBatchWithRetry(englishItems, "English"),
    geminiTranslateBatchWithRetry(kannadaItems, "Kannada"),
  ]);

  const failures = [];
  const readyRecords = [];
  const translationFailure = (key, result) => result.missingKeys.includes(key);
  for (const state of eligibleRecords) {
    const entryKey = `entry:${state.sourceId}`;
    const missingLanguages = [];
    const reasons = [];
    if (translationFailure(entryKey, english)) {
      missingLanguages.push("English");
      reasons.push(english.failures[entryKey]);
    }
    if (translationFailure(entryKey, kannada)) {
      missingLanguages.push("Kannada");
      reasons.push(kannada.failures[entryKey]);
    }
    const topicKey = `topic:${state.record.topicId}`;
    const storedTopic = topicDocs.get(state.record.topicId);
    const topicEnglish = storedTopic?.labelEn || english.translations[topicKey];
    const topicKannada = storedTopic?.labelKn || kannada.translations[topicKey];
    if (!topicEnglish && !missingLanguages.includes("English")) {
      missingLanguages.push("English topic label");
      reasons.push(english.failures[topicKey] || "Topic label translation is missing.");
    }
    if (!topicKannada && !missingLanguages.includes("Kannada")) {
      missingLanguages.push("Kannada topic label");
      reasons.push(kannada.failures[topicKey] || "Topic label translation is missing.");
    }
    if (missingLanguages.length) {
      failures.push({ file: state.record.file, sourceId: state.record.sourceId, missing: missingLanguages, message: reasons.filter(Boolean).join(" ") || "One or more required English/Kannada headings were not returned." });
      continue;
    }
    readyRecords.push({ ...state, entryKey, topicEnglish, topicKannada });
  }

  const now = FieldValue.serverTimestamp();
  const writeTopics = new Map();
  for (const state of readyRecords) {
    const topic = topicMap.get(state.record.topicId);
    const storedTopic = topicDocs.get(state.record.topicId);
    if ((storedTopic?.labelEn && storedTopic?.labelKn) || writeTopics.has(topic.topicId)) continue;
    writeTopics.set(topic.topicId, {
      topicId: topic.topicId,
      categoryId: topic.categoryId,
      labelEn: state.topicEnglish,
      labelKn: state.topicKannada,
      source: "open-azkar",
      sourceTopicOriginal: topic.sourceTopic,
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
      else {
        const current = existing.data();
        const missingLabels = {};
        if (!(typeof current.labelEn === "string" && current.labelEn.trim()) && topic.labelEn) missingLabels.labelEn = topic.labelEn;
        if (!(typeof current.labelKn === "string" && current.labelKn.trim()) && topic.labelKn) missingLabels.labelKn = topic.labelKn;
        if (Object.keys(missingLabels).length) transaction.update(ref, { ...missingLabels, updatedAt: now });
      }
    });
  }
  let imported = 0;
  for (const state of readyRecords) {
    const { record } = state;
    try {
      const storedTopic = (await adminDB.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(record.topicId).get()).data();
      const result = await createDevotionalDraft(adminDB, {
        categoryId: record.categoryId,
        topicId: record.topicId,
        topicLabelEn: storedTopic?.labelEn || state.topicEnglish,
        topicLabelKn: storedTopic?.labelKn || state.topicKannada,
        headingEn: english.translations[state.entryKey],
        headingKn: kannada.translations[state.entryKey],
        textArabic: record.textArabic,
        sourceReference: record.sourceReference,
        displayOrder: offset + state.index + 1,
      }, actor, {
        externalSourceId: state.sourceId,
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
      if (result.alreadyImported) skippedRecords.push(state);
      else imported += 1;
    } catch (error) {
      failures.push({ file: record.file, sourceId: record.sourceId, missing: [], message: error?.message || "The draft could not be saved." });
    }
  }
  const nextOffset = offset + records.length < dataset.entries.length ? offset + records.length : null;
  const retryOffset = failures.length ? Math.min(...failures.map((failure) => {
    const index = records.findIndex((record) => record.sourceId === failure.sourceId && record.file === failure.file);
    return offset + (index < 0 ? 0 : index);
  })) : null;
  return Response.json({
    sourceCommit: dataset.sourceCommit,
    offset,
    nextOffset,
    retryOffset,
    batchCount: records.length,
    imported,
    skipped: skippedRecords.length,
    topicsCreated: topicsWritten.length,
    failedCount: failures.length,
    failedRecords: failures,
    progress: { completedInBatch: records.length - failures.length, totalInBatch: records.length, datasetTotal: dataset.entries.length },
    status: failures.length ? "partial" : "drafts_saved",
  });
});
