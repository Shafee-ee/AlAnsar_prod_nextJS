import { Filter } from "firebase-admin/firestore";
import { USTAAD_QUEUES, canEditAssignedAnswer, needsAnswerRevision } from "./qnaWorkflow.js";
import { workflowVersion } from "./staffWorkflow.js";

export function ustaadAssignment(doc, detail = false) {
  const q = doc.data();
  const question = q.question_original_exact || q.question_original || "";
  return {
    id: doc.id, question: detail ? question : Array.from(question).slice(0, 280).join(""),
    assignedAt: q.assignedAt, status: q.status, answer_status: q.answer_status,
    hasRevision: needsAnswerRevision(q) || (q.status === "assigned" && Boolean(q.revisionComment)),
    ...(detail && {
      version: workflowVersion(doc),
      correctedEn: q.question_corrected_en ?? q.question_en ?? q.question_corrected ?? q.question_original ?? question,
      correctedKn: q.question_corrected_kn ?? q.question_kn ?? q.question_corrected ?? q.question_original ?? question,
      answerEn: q.answer_en || "", answerKn: q.answer_kn || "", answerLanguage: q.answer_language,
      instruction: canEditAssignedAnswer(q) ? q.revisionComment : undefined,
      publishedId: q.promoted_qna_id,
    }),
  };
}

function assignmentQueries(query) {
  const assigned = query.where("status", "==", "assigned");
  return {
    awaiting: assigned,
    drafts: assigned.where("answer_status", "==", "draft"),
    revisions: query.where(Filter.or(
      Filter.where("status", "==", "revision_requested"),
      Filter.and(Filter.where("status", "==", "rejected"), Filter.where("answer_status", "==", "rejected")),
    )),
    review: query.where("status", "==", "answer_submitted"),
    completed: query.where("status", "==", "published"),
  };
}

export async function ustaadCounts(query) {
  const queries = assignmentQueries(query.orderBy("createdAt", "desc"));
  const snapshots = await Promise.all(USTAAD_QUEUES.map((bucket) => queries[bucket].count().get()));
  const counts = Object.fromEntries(USTAAD_QUEUES.map((bucket, index) => [bucket, snapshots[index].data().count]));
  counts.awaiting = Math.max(0, counts.awaiting - counts.drafts);
  return counts;
}

async function awaitingPage(ordered, offset, pageSize) {
  // Legacy records may have a null or missing answer_status. Firestore's
  // inequality filter would omit them, so skip drafts while paging this queue.
  const docs = [];
  let query = ordered;
  const batchSize = 50;
  while (docs.length < pageSize) {
    const batch = await query.limit(batchSize).get();
    for (const doc of batch.docs) {
      if (doc.data().answer_status === "draft") continue;
      if (offset > 0) offset -= 1;
      else docs.push(doc);
      if (docs.length === pageSize) return docs;
    }
    if (batch.size < batchSize) break;
    query = ordered.startAfter(batch.docs.at(-1));
  }
  return docs;
}

export async function listUstaadAssignments(query, bucket, page, pageSize) {
  const byDate = query.orderBy("createdAt", "desc");
  const ordered = (assignmentQueries(byDate)[bucket] ?? byDate).select(
    "createdAt", "assignedAt", "question_original_exact", "question_original", "status", "answer_status", "revisionComment",
  );
  const offset = (page - 1) * pageSize;
  const [docs, counts, allCount] = await Promise.all([
    bucket === "awaiting" ? awaitingPage(ordered, offset, pageSize)
      : ordered.offset(offset).limit(pageSize).get().then((snap) => snap.docs),
    ustaadCounts(query),
    bucket ? null : byDate.count().get(),
  ]);
  const totalCount = bucket ? counts[bucket] : allCount.data().count;
  return { assignments: docs.map((doc) => ustaadAssignment(doc)), counts,
    pagination: { page, totalCount, totalPages: Math.ceil(totalCount / pageSize) } };
}
