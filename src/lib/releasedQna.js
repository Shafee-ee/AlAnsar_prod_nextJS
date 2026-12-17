import { adminDB } from "@/lib/firebaseAdmin";
import { hasPublicContentVisibility } from "./contentVisibility.js";
import { isContentId } from "./contentIdentifiers.js";
import { isAccountWorkflowSubmission } from "./qnaWorkflow.js";

export function isPublicQna(data) {
  return hasPublicContentVisibility(data) && [null, undefined, "active", "published"].includes(data.status);
}

export function isReleased(id, data, source) {
  if (!source) return !id.startsWith("wq_");
  if (id.startsWith("wq_") || isAccountWorkflowSubmission(source)) {
    return source.status === "published" && source.promoted_qna_id === id;
  }
  return true;
}

export async function readReleasedQna(id, { read = (ref) => ref.get(), submission } = {}) {
  if (!isContentId(id)) return null;
  const data = (await read(adminDB.collection("qna_items").doc(id))).data();
  if (!isPublicQna(data)) return null;
  if (submission && data.submissionId !== submission.id) return null;
  if (!data.submissionId) return id.startsWith("wq_") ? null : data;
  if (!isContentId(data.submissionId)) return null;

  const source = submission?.data ?? (await read(adminDB.collection("qna_submissions").doc(data.submissionId))).data();
  return isReleased(id, data, source) ? data : null;
}

// Ranking can use cached data. Re-read candidate documents and their release
// state before returning any content, preserving the caller's ranking.
export async function readRankedReleasedQna(candidates, limit) {
  const results = [];
  const items = adminDB.collection("qna_items");
  const submissions = adminDB.collection("qna_submissions");
  const valid = candidates.filter(({ id }) => isContentId(id));
  const batchSize = Math.max(10, Math.min(limit, 50));
  for (let start = 0; start < valid.length && results.length < limit; start += batchSize) {
    const batch = valid.slice(start, start + batchSize);
    const documents = await adminDB.getAll(...batch.map(({ id }) => items.doc(id)));
    const rows = new Map(documents.map((doc) => [doc.id, doc.data()]));
    const submissionIds = [...new Set([...rows.values()].filter(isPublicQna).map((row) => row.submissionId).filter(isContentId))];
    const sources = submissionIds.length
      ? await adminDB.getAll(...submissionIds.map((id) => submissions.doc(id)), {
        fieldMask: ["status", "promoted_qna_id", "workflowVersion", "assigneeUid", "userId", "answer_status"],
      })
      : [];
    const byId = new Map(sources.map((doc) => [doc.id, doc.data()]));
    for (const candidate of batch) {
      const data = rows.get(candidate.id);
      if (!isPublicQna(data) || (data.submissionId && !isContentId(data.submissionId))) continue;
      if (isReleased(candidate.id, data, byId.get(data.submissionId))) results.push({ candidate, data });
    }
  }
  return results.slice(0, limit);
}

export function localizedQna(data, lang) {
  const alternative = lang === "kn" ? "en" : "kn";
  for (const language of [lang, alternative]) {
    const question = data?.[`question_${language}`];
    const answer = data?.[`answer_${language}`];
    if (typeof question === "string" && question.trim() && typeof answer === "string" && answer.trim()) {
      return { question, answer, language };
    }
  }
  return null;
}
