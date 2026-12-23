import { adminDB } from "@/lib/firebaseAdmin";
import { getAuth } from "firebase-admin/auth";
import { ROLE } from "./roles.js";
import { isAccountWorkflowSubmission, splitStaffQuestions, STAFF_QUEUE_COUNTS } from "./qnaWorkflow.js";


export function workflowVersion(doc) {
  return `${doc.updateTime.seconds}:${doc.updateTime.nanoseconds}`;
}

function displayName(value) {
  return typeof value === "string" && !value.includes("@") ? value.trim() : "";
}

export function staffQuestion(doc, detail = false) {
  const q = doc.data();
  const question = q.question_original_exact || q.question_original || "";
  return {
    id: doc.id, question: detail ? question : Array.from(question).slice(0, 280).join(""),
    createdAt: q.createdAt, status: q.status, answer_status: q.answer_status,
    accountWorkflow: isAccountWorkflowSubmission(q),
    assigneeUid: q.assigneeUid, assigneeName: displayName(q.assigneeName),
    ...(detail && {
      version: workflowVersion(doc),
      emailOnPublish: Boolean(q.email && (q.deliveryPreference || (q.isAnonymous ? "none" : "email")) === "email"),
      correctedEn: q.question_corrected_en ?? q.question_en ?? "",
      correctedKn: q.question_corrected_kn ?? q.question_kn ?? "",
      answerEn: q.answer_en || "", answerKn: q.answer_kn || "",
      answerLanguage: q.answer_language, publishedId: q.promoted_qna_id,
      reviewComment: q.revisionComment, rejectionReason: q.rejectionReason,
    }),
  };
}

export async function staffQueueCounts(query) {
  const ordered = query.orderBy("createdAt", "desc");
  const [counts, rejectedSnapshot] = await Promise.all([
    Promise.all(STAFF_QUEUE_COUNTS.map((status) => ordered.where("status", "==", status).count().get())),
    query.where("status", "==", "rejected").get(),
  ]);
  const rejectedCount = splitStaffQuestions(rejectedSnapshot.docs.map((doc) => doc.data())).rejected.length;
  return { ...Object.fromEntries(STAFF_QUEUE_COUNTS.map((status, index) => [status, counts[index].data().count])), rejected: rejectedCount };
}

export async function staffAssignees(identity) {
  const users = await adminDB.collection("users").where("role", "==", ROLE.USTAAD).get();
  const active = users.docs.filter((doc) => {
    const data = doc.data();
    return data.status === "active" && !data.pendingSessionRevocation && !data.accountDeletionPending;
  });
  if (identity.roles.includes(ROLE.SUPERADMIN)) {
    active.push(await adminDB.collection("users").doc(identity.uid).get());
  }
  const eligible = [];
  for (let offset = 0; offset < active.length; offset += 100) {
    const batch = active.slice(offset, offset + 100);
    const { users: authUsers } = await getAuth().getUsers(batch.map(({ id }) => ({ uid: id })));
    const enabled = new Set(authUsers.filter((user) => !user.disabled).map((user) => user.uid));
    for (const doc of batch) {
      if (enabled.has(doc.id)) {
        eligible.push({ uid: doc.id, name: displayName(doc.data()?.displayName || doc.data()?.name) });
      }
    }
  }
  return eligible.sort((a, b) => a.name.localeCompare(b.name) || a.uid.localeCompare(b.uid));
}
