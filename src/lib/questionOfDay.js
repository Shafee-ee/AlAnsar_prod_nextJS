import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import {
  eligibleQuestion,
  istDateKey,
  localizedQuestion,
  normalizeDateKey,
  isValidDateKey,
  selectQuestionOfDay,
  QUESTION_OF_DAY_ROLLING_DAYS,
} from "@/lib/questionOfDayCore";
import { isPublicQna, isReleased } from "@/lib/releasedQna";

export const QUESTION_OF_DAY_COLLECTION = "question_of_day";
export const QUESTION_OF_DAY_CONFIG = `${QUESTION_OF_DAY_COLLECTION}/config`;
export {
  eligibleQuestion,
  istDateKey,
  localizedQuestion,
  normalizeDateKey,
  QUESTION_OF_DAY_ROLLING_DAYS,
} from "@/lib/questionOfDayCore";

const DAY_MS = 24 * 60 * 60 * 1000;
function dateNumber(dateKey) {
  return Date.parse(`${dateKey}T00:00:00Z`);
}

function recentIdsForDate(history, dateKey) {
  const current = dateNumber(dateKey);
  return (Array.isArray(history) ? history : [])
    .filter(
      (entry) =>
        isValidDateKey(entry?.date) &&
        Math.abs(current - dateNumber(entry.date)) <=
          (QUESTION_OF_DAY_ROLLING_DAYS - 1) * DAY_MS,
    )
    .map((entry) => entry.id)
    .filter((id) => typeof id === "string");
}

function trimmedHistory(history, dateKey, id) {
  const current = dateNumber(dateKey);
  const rows = (Array.isArray(history) ? history : [])
    .filter(
      (entry) =>
        isValidDateKey(entry?.date) &&
        current - dateNumber(entry.date) <
          QUESTION_OF_DAY_ROLLING_DAYS * DAY_MS,
    )
    .filter((entry) => entry.date !== dateKey)
    .concat({ date: dateKey, id });
  return rows.slice(-QUESTION_OF_DAY_ROLLING_DAYS);
}

function publicEntry(dateKey, selection, data) {
  return {
    date: dateKey,
    id: selection.id,
    mode: selection.mode || "automatic",
    questionEn: data.question_en || "",
    questionKn: data.question_kn || data.question_en || "",
  };
}

async function readCandidates(transaction) {
  const snapshot = await transaction.get(
    adminDB
      .collection("qna_items")
      .select(
        "status",
        "visibility",
        "isPublished",
        "deletedAt",
        "question_en",
        "question_kn",
        "answer_en",
        "answer_kn",
        "createdAt",
      ),
  );
  const candidates = snapshot.docs.map((doc) => ({ id: doc.id, data: doc.data() }))
    .filter(({ data }) => eligibleQuestion(data) && isPublicQna(data));
  const submissionIds = [...new Set(candidates.map(({ data }) => data.submissionId).filter(Boolean))];
  const sources = new Map();
  for (const submissionId of submissionIds) {
    const source = await transaction.get(adminDB.collection("qna_submissions").doc(submissionId));
    sources.set(submissionId, source.exists ? source.data() : null);
  }
  return candidates.filter(({ id, data }) => isReleased(id, data, data.submissionId ? sources.get(data.submissionId) : undefined));
}

export async function getQuestionOfDay({
  dateKey = istDateKey(),
  forceRefresh = false,
} = {}) {
  const targetDate = normalizeDateKey(dateKey);
  const dayRef = adminDB.collection(QUESTION_OF_DAY_COLLECTION).doc(targetDate);
  const configRef = adminDB.doc(QUESTION_OF_DAY_CONFIG);

  return adminDB.runTransaction(async (transaction) => {
    const day = await transaction.get(dayRef);
    if (day.exists && !forceRefresh) {
      const selection = day.data();
      const question = await transaction.get(
        adminDB.collection("qna_items").doc(selection.id),
      );
      if (question.exists && eligibleQuestion(question.data()))
        return publicEntry(targetDate, selection, question.data());
    }

    const config = await transaction.get(configRef);
    const candidates = await readCandidates(transaction);
    const recentIds = recentIdsForDate(config.data()?.history, targetDate);
    const selected = selectQuestionOfDay(candidates, targetDate, recentIds);
    if (!selected) return null;
    const selection = {
      id: selected.id,
      mode: "automatic",
      selectedAt: FieldValue.serverTimestamp(),
    };
    transaction.set(dayRef, selection);
    transaction.set(
      configRef,
      {
        history: trimmedHistory(
          config.data()?.history,
          targetDate,
          selected.id,
        ),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return publicEntry(targetDate, selection, selected.data);
  });
}

export async function setQuestionOfDay({ dateKey, mode, qnaId, actorUid }) {
  const targetDate = normalizeDateKey(dateKey);
  const dayRef = adminDB.collection(QUESTION_OF_DAY_COLLECTION).doc(targetDate);
  const configRef = adminDB.doc(QUESTION_OF_DAY_CONFIG);
  return adminDB.runTransaction(async (transaction) => {
    const config = await transaction.get(configRef);
    if (mode === "automatic") {
      transaction.delete(dayRef);
      transaction.set(
        configRef,
        {
          history: (config.data()?.history || []).filter(
            (entry) => entry.date !== targetDate,
          ),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      return { date: targetDate, mode: "automatic" };
    }
    if (mode !== "manual" || typeof qnaId !== "string" || !qnaId)
      throw new Error("A published Q&A selection is required.");
    const question = await transaction.get(
      adminDB.collection("qna_items").doc(qnaId),
    );
    if (!question.exists || !eligibleQuestion(question.data()))
      throw new Error("Choose an eligible published Q&A entry.");
    const selection = {
      id: qnaId,
      mode: "manual",
      selectedAt: FieldValue.serverTimestamp(),
      updatedBy: actorUid,
    };
    transaction.set(dayRef, selection);
    transaction.set(
      configRef,
      {
        history: trimmedHistory(config.data()?.history, targetDate, qnaId),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return publicEntry(targetDate, selection, question.data());
  });
}

export function serializeQuestionOfDay(data, language = "en") {
  if (!data) return null;
  const localized = localizedQuestion(
    {
      question_en: data.questionEn,
      answer_en: "x",
      question_kn: data.questionKn,
      answer_kn: "x",
    },
    language,
  );
  return {
    ...data,
    language: localized?.language || language,
    question: language === "kn" ? data.questionKn : data.questionEn,
  };
}
