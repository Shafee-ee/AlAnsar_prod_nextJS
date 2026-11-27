import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { generateEmbedding } from "@/lib/vertexEmbedding";
import { sendEmailToUser, sendQuestionStatusEmail, sendUstaadInviteEmail } from "@/lib/email";
import { getAuth } from "firebase-admin/auth";
import { createHash, randomUUID } from "node:crypto";
import { resolveUserRole } from "@/lib/authorization";
import { getWorkflowAdminRecipients } from "@/lib/workflowNotifications";

const adminRoles = [ROLE.ADMIN, ROLE.SUPERADMIN];
const elevated = (identity) => identity.roles.some((role) => adminRoles.includes(role));
const superadmin = (identity) => identity.roles.includes(ROLE.SUPERADMIN);

function stableDocumentId(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

async function notify(uid, type, title, questionId, body = "", eventId = `${type}:${questionId}`) {
  if (!uid) return;
  const id = stableDocumentId(`${eventId}:${uid}`);
  await adminDB.collection("notifications").doc(id).create({ recipientUid: uid, type, title, body,
    questionId, read: false, createdAt: FieldValue.serverTimestamp() }).catch((error) => {
      if (error.code !== 6 && error.code !== "already-exists") throw error;
    });
}

async function history(ref, identity, event, details = {}, eventId = randomUUID()) {
  await ref.collection("history").doc(stableDocumentId(eventId)).create({ event, actorUid: identity.uid,
    actorRole: identity.roles[0], details, eventId, createdAt: FieldValue.serverTimestamp() }).catch((error) => {
      if (error.code !== 6 && error.code !== "already-exists") throw error;
    });
}

async function recordAudit(identity, event, targetUid, details = {}) {
  await adminDB.collection("workflow_audit").add({ actorUid: identity.uid, actorRole: identity.roles[0], event, targetUid, details, createdAt: FieldValue.serverTimestamp() });
}

async function updateAccountWithAudit(identity, targetUid, changes, event, details = {}) {
  const accountRef = adminDB.collection("users").doc(targetUid);
  const auditRef = adminDB.collection("workflow_audit").doc();
  await adminDB.runTransaction(async (transaction) => {
    const account = await transaction.get(accountRef);
    if (!account.exists || account.data().role === ROLE.SUPERADMIN) throw new Error("Account not manageable");
    transaction.update(accountRef, { ...changes, updatedAt: FieldValue.serverTimestamp() });
    transaction.set(auditRef, { actorUid: identity.uid, actorRole: identity.roles[0], event, targetUid, details, createdAt: FieldValue.serverTimestamp() });
  });
}

export async function GET(request) {
  try {
    const identity = await authorizeRequest(request);
    const role = identity.roles[0];
    const params = new URL(request.url).searchParams;
    if (params.get("audit") === "true") {
      if (!superadmin(identity)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
      const pageSize = Math.min(50, Math.max(1, Number.parseInt(params.get("pageSize") || "25", 10) || 25));
      const query = adminDB.collection("workflow_audit").orderBy("createdAt", "desc");
      const [entries, count] = await Promise.all([query.offset((page - 1) * pageSize).limit(pageSize).get(), query.count().get()]);
      const totalCount = count.data().count;
      return NextResponse.json({ audit: entries.docs.map((d) => ({ id: d.id, ...d.data() })), pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) } });
    }
    if (params.get("history")) {
      const ref = adminDB.collection("qna_submissions").doc(params.get("history"));
      const question = await ref.get();
      if (!question.exists) return NextResponse.json({ error: "Question not found" }, { status: 404 });
      if (!elevated(identity) && question.data().assigneeUid !== identity.uid && question.data().userId !== identity.uid) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
      const pageSize = Math.min(50, Math.max(1, Number.parseInt(params.get("pageSize") || "25", 10) || 25));
      const query = ref.collection("history").orderBy("createdAt", "desc");
      const [entries, count] = await Promise.all([query.offset((page - 1) * pageSize).limit(pageSize).get(), query.count().get()]);
      const totalCount = count.data().count;
      return NextResponse.json({ history: entries.docs.map((d) => ({ id: d.id, ...d.data() })), pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) } });
    }
    if (params.get("notifications") === "true") {
      const snap = await adminDB.collection("notifications").where("recipientUid", "==", identity.uid).orderBy("createdAt", "desc").limit(100).get();
      const recipientQuery = adminDB.collection("notifications").where("recipientUid", "==", identity.uid);
      const [total, read] = await Promise.all([recipientQuery.count().get(), recipientQuery.where("read", "==", true).count().get()]);
      return NextResponse.json({ notifications: snap.docs.map((d) => ({ id: d.id, ...d.data(), read: d.data().read === true })).sort((a,b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)), unreadCount: total.data().count - read.data().count });
    }
    if (params.get("questionId")) {
      const question = await adminDB.collection("qna_submissions").doc(params.get("questionId")).get();
      if (!question.exists) return NextResponse.json({ error: "Question not found" }, { status: 404 });
      const data = question.data();
      if (!elevated(identity) && !(role === ROLE.USTAAD && data.assigneeUid === identity.uid) && !(role === ROLE.USER && data.userId === identity.uid)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const result = { id: question.id, ...data };
      if (role === ROLE.USTAAD) { delete result.email; delete result.phone; }
      return NextResponse.json({ question: result });
    }
    const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
    const pageSize = Math.min(50, Math.max(1, Number.parseInt(params.get("pageSize") || "25", 10) || 25));
    const statusParam = params.get("status");
    const statuses = statusParam ? statusParam.split(",").filter((value) => ["pending_review", "rejected", "approved", "assigned", "answer_submitted", "revision_requested", "published"].includes(value)) : [];
    let query = adminDB.collection("qna_submissions");
    if (!elevated(identity) && role === ROLE.USTAAD) query = query.where("assigneeUid", "==", identity.uid);
    else if (!elevated(identity)) query = query.where("userId", "==", identity.uid);
    const scopedQuery = query;
    if (statuses.length === 1) query = query.where("status", "==", statuses[0]);
    else if (statuses.length > 1) query = query.where("status", "in", statuses);
    const answerStatus = params.get("answerStatus");
    if (["draft", "submitted", "revision_requested", "rejected", "published"].includes(answerStatus)) query = query.where("answer_status", "==", answerStatus);
    const [snap, count, questionsCount, awaitingCount] = await Promise.all([
      query.orderBy("createdAt", "desc").offset((page - 1) * pageSize).limit(pageSize).get(),
      query.count().get(),
      scopedQuery.count().get(),
      scopedQuery.where("status", "==", role === ROLE.USER ? "pending_review" : "answer_submitted").count().get(),
    ]);
    const totalCount = count.data().count;
    const questions = snap.docs.map((d) => {
      const data = { id: d.id, ...d.data() };
      if (role === ROLE.USTAAD) { delete data.email; delete data.phone; }
      return data;
    });
    let accounts = [];
    if (elevated(identity)) {
      const eligibleRoles = superadmin(identity) ? ["user", "ustaad", "admin", "superadmin"] : ["ustaad"];
      const users = await adminDB.collection("users").where("role", "in", eligibleRoles).get();
      accounts = users.docs.map((d) => ({ uid: d.id, ...d.data() }));
      if (superadmin(identity) && identity.profile?.status === "active") {
        const self = accounts.find((account) => account.uid === identity.uid);
        if (self) self.role = ROLE.SUPERADMIN;
        else accounts.push({ uid: identity.uid, ...identity.profile, role: ROLE.SUPERADMIN });
      }
    }
    const workloads = {};
    if (elevated(identity)) {
      await Promise.all(accounts.filter((account) => account.role === ROLE.USTAAD).map(async (account) => {
        const count = await adminDB.collection("qna_submissions").where("assigneeUid", "==", account.uid).where("status", "in", ["assigned", "answer_submitted", "revision_requested", "rejected"]).count().get();
        workloads[account.uid] = count.data().count;
      }));
    }
    return NextResponse.json({ questions, accounts, workloads, summary: { questions: questionsCount.data().count, awaitingReview: awaitingCount.data().count }, pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) } });
  } catch (error) { return authorizationErrorResponse(error); }
}

export async function POST(request) {
  try {
    const identity = await authorizeRequest(request);
    const body = await request.json();
    if (body.action === "create-ustaad") {
      if (!elevated(identity)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const email = String(body.email || "").trim().toLowerCase();
      const displayName = String(body.displayName || "").trim();
      if (!/^\S+@\S+\.\S+$/.test(email) || !displayName) return NextResponse.json({ error: "Name and valid email are required" }, { status: 400 });
      const userRecord = await getAuth().createUser({ email, displayName, emailVerified: false, disabled: false });
      await adminDB.collection("users").doc(userRecord.uid).set({ displayName, email, phoneNumber: "", role: ROLE.USTAAD, status: "active", createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      const resetLink = await getAuth().generatePasswordResetLink(email);
      try { await sendUstaadInviteEmail({ email, displayName, resetLink }); }
      catch (error) { console.error("Ustaad invite email failed", error); }
      await recordAudit(identity, "ustaad_created", userRecord.uid, { email });
      return NextResponse.json({ success: true, uid: userRecord.uid });
    }
    if (body.action === "mark-read") {
      const ref = adminDB.collection("notifications").doc(body.notificationId);
      const snap = await ref.get();
      if (!snap.exists || snap.data().recipientUid !== identity.uid) return NextResponse.json({ error: "Not found" }, { status: 404 });
      await ref.update({ read: true, readAt: FieldValue.serverTimestamp() });
      return NextResponse.json({ success: true });
    }
    if (body.action === "mark-all-read") {
      const allNotices = await adminDB.collection("notifications").where("recipientUid", "==", identity.uid).get();
      const unread = allNotices.docs.filter((doc) => doc.data().read !== true);
      let marked = 0;
      for (let offset = 0; offset < unread.length; offset += 450) {
        const chunk = unread.slice(offset, offset + 450);
        const batch = adminDB.batch();
        chunk.forEach((doc) => batch.update(doc.ref, { read: true, readAt: FieldValue.serverTimestamp() }));
        await batch.commit();
        marked += chunk.length;
      }
      return NextResponse.json({ success: true, marked });
    }
    if (body.action === "account-role") {
      if (!superadmin(identity) || ![ROLE.ADMIN, ROLE.USTAAD, ROLE.USER].includes(body.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      if (body.uid === identity.uid) return NextResponse.json({ error: "You cannot change your own role" }, { status: 400 });
      if (body.status && !["active", "inactive"].includes(body.status)) return NextResponse.json({ error: "Invalid account status" }, { status: 400 });
      const targetProfile = await adminDB.collection("users").doc(body.uid).get();
      if (!targetProfile.exists) return NextResponse.json({ error: "Account not manageable" }, { status: 404 });
      const authUser = await getAuth().getUser(body.uid);
      const claims = authUser.customClaims || {};
      const configuredSuperadmins = (process.env.SUPERADMIN_UIDS || "").split(",").map((uid) => uid.trim()).filter(Boolean);
      const configuredAdmins = (process.env.ADMIN_UIDS || "").split(",").map((uid) => uid.trim()).filter(Boolean);
      if (targetProfile.data().role === ROLE.SUPERADMIN || claims.superadmin === true || claims.isSuperAdmin === true || configuredSuperadmins.includes(body.uid)) return NextResponse.json({ error: "Superadmin accounts cannot be managed here" }, { status: 404 });
      if (configuredAdmins.includes(body.uid)) return NextResponse.json({ error: "This role is controlled by the trusted admin UID allowlist" }, { status: 409 });
      if (body.role !== ROLE.ADMIN) {
        const nextClaims = { ...claims };
        delete nextClaims.admin;
        delete nextClaims.isAdmin;
        await getAuth().setCustomUserClaims(body.uid, nextClaims);
        await adminDB.collection("admins").doc(body.uid).delete().catch(() => {});
      }
      try { await updateAccountWithAudit(identity, body.uid, { role: body.role, ...(body.status ? { status: body.status } : {}) }, "account_role_changed", { role: body.role }); }
      catch (error) { return NextResponse.json({ error: error.message }, { status: 404 }); }
      return NextResponse.json({ success: true });
    }
    if (body.action === "account-status") {
      if (!elevated(identity) || !["active", "inactive"].includes(body.status) || body.uid === identity.uid) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const target = await adminDB.collection("users").doc(body.uid).get();
      const authUser = await getAuth().getUser(body.uid);
      const claims = authUser.customClaims || {};
      const configuredSuperadmins = (process.env.SUPERADMIN_UIDS || "").split(",").map((uid) => uid.trim()).filter(Boolean);
      const targetRole = target.exists ? await resolveUserRole(body.uid, { uid: body.uid, ...claims }, target.data()) : null;
      if (!target.exists || targetRole === ROLE.SUPERADMIN || claims.superadmin === true || claims.isSuperAdmin === true || configuredSuperadmins.includes(body.uid)) return NextResponse.json({ error: "Account not manageable" }, { status: 404 });
      if (!superadmin(identity) && targetRole !== ROLE.USTAAD) return NextResponse.json({ error: "Admins may manage Ustaad accounts only" }, { status: 403 });
      try { await updateAccountWithAudit(identity, body.uid, { status: body.status }, "account_status_changed", { status: body.status }); }
      catch (error) { return NextResponse.json({ error: error.message }, { status: 404 }); }
      return NextResponse.json({ success: true });
    }
    const ref = adminDB.collection("qna_submissions").doc(body.questionId);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Question not found" }, { status: 404 });
    const q = snap.data();
    const ownAssignment = q.assigneeUid === identity.uid;
    if (!elevated(identity) && !(identity.roles.includes(ROLE.USTAAD) && ownAssignment)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const operationId = String(body.operationId || randomUUID());
    const operationRef = ref.collection("history").doc(stableDocumentId(operationId));
    const priorOperation = await operationRef.get();
    if (priorOperation.exists) {
      const prior = priorOperation.data();
      if (prior.event === "approved") await notify(q.userId, "question_approved", "Your question was approved", ref.id, "Your question has been approved and is being prepared for an answer.", operationId);
      if (prior.event === "rejected") await notify(q.userId, "question_rejected", "Your question was not accepted", ref.id, prior.details?.reason || "", operationId);
      if (prior.event === "assigned" || prior.event === "reassigned") {
        if (prior.details?.previousAssignee && prior.details.previousAssignee !== prior.details.assigneeUid) await notify(prior.details.previousAssignee, "question_reassigned", "A question was reassigned", ref.id, "This question was reassigned to another contributor.", operationId);
        await notify(prior.details?.assigneeUid, "question_assigned", "A question was assigned to you", ref.id, "A question is ready for you to work on.", operationId);
      }
      if (prior.event === "answer_submitted") await Promise.all((await getWorkflowAdminRecipients()).map((uid) => notify(uid, "answer_submitted", "An answer is awaiting review", ref.id, "An answer is ready for review.", operationId)));
      if (prior.event === "revision_requested" || prior.event === "answer_rejected") await notify(q.assigneeUid, prior.event, prior.event === "revision_requested" ? "Please revise your answer" : "Your answer was rejected", ref.id, prior.details?.reason || "", operationId);
      if (prior.event === "published") await Promise.all([
        notify(q.userId, "answer_published", "Your question has been answered", ref.id, "Your question has been answered and published.", `published:${prior.details?.qnaId}:user`),
        notify(q.assigneeUid, "answer_published", "Your answer was published", ref.id, "Your answer was published.", `published:${prior.details?.qnaId}:assignee`),
      ]);
      if (prior.event === "superadmin_answer_submitted_for_direct_publish" && superadmin(identity) && ownAssignment) {
        return await publish(ref, q, q, identity, `${operationId}:publish`);
      }
      return NextResponse.json({ success: true, replayed: true, ...(prior.event === "published" ? { qnaId: prior.details?.qnaId } : {}) });
    }
    const update = async (data, event, details = {}) => {
      await adminDB.runTransaction(async (transaction) => {
        const [current, recorded] = await Promise.all([transaction.get(ref), transaction.get(operationRef)]);
        if (recorded.exists) return;
        if (!current.exists) throw new Error("Question not found");
        if (current.data().status !== q.status || current.data().assigneeUid !== q.assigneeUid) {
          const conflict = new Error("Question changed while this action was being processed. Refresh and try again.");
          conflict.code = "WORKFLOW_CONFLICT";
          throw conflict;
        }
        transaction.update(ref, data);
        transaction.create(operationRef, { event, actorUid: identity.uid, actorRole: identity.roles[0], details, eventId: operationId, createdAt: FieldValue.serverTimestamp() });
      });
    };

    if (body.action === "save-question") {
      if (!elevated(identity) || q.status !== "pending_review") return NextResponse.json({ error: "Only pending questions can be edited" }, { status: 409 });
      const correctedEn = String(body.questionCorrectedEn || "").trim();
      const correctedKn = String(body.questionCorrectedKn || "").trim();
      if (!correctedEn || !correctedKn) return NextResponse.json({ error: "Both corrected question versions are required" }, { status: 400 });
      await update({ question_corrected_en: correctedEn, question_corrected_kn: correctedKn, question_corrected: correctedEn, updatedAt: FieldValue.serverTimestamp() }, "question_corrections_saved");
      return NextResponse.json({ success: true, question: { id: ref.id, ...q, question_corrected_en: correctedEn, question_corrected_kn: correctedKn, question_corrected: correctedEn } });
    }

    if (body.action === "approve-question" || body.action === "reject-question") {
      if (!elevated(identity) || q.status !== "pending_review") return NextResponse.json({ error: "Question is not awaiting review" }, { status: 409 });
      if (body.action === "reject-question" && !String(body.reason || "").trim()) return NextResponse.json({ error: "A rejection reason is required" }, { status: 400 });
      const status = body.action === "approve-question" ? "approved" : "rejected";
      const reviewedAt = new Date();
      const moderationChanges = status === "approved" ? {
        question_corrected_en: String(body.questionCorrectedEn ?? q.question_corrected_en ?? q.question_en ?? q.question_original ?? "").trim(),
        question_corrected_kn: String(body.questionCorrectedKn ?? q.question_corrected_kn ?? q.question_kn ?? q.question_original ?? "").trim(),
      } : {};
      if (status === "approved" && (!moderationChanges.question_corrected_en || !moderationChanges.question_corrected_kn)) {
        return NextResponse.json({ error: "Both corrected question versions are required before approval" }, { status: 400 });
      }
      await update({ ...moderationChanges, status, rejectionReason: body.reason || null, reviewedAt }, status, { reason: body.reason || null });
      if (status === "approved") await notify(q.userId, "question_approved", "Your question was approved", ref.id, "Your question has been approved and is being prepared for an answer.", operationId);
      if (status === "rejected") await notify(q.userId, "question_rejected", "Your question was not accepted", ref.id, body.reason || "", operationId);
      if (!q.userId && q.email && q.deliveryPreference === "email") {
        try { await sendQuestionStatusEmail({ email: q.email, title: status === "approved" ? "Your question was approved" : "Your question was not accepted", message: status === "approved" ? "Your question has been approved and is being prepared for an answer." : body.reason || "Your question was not accepted." }); }
        catch (error) { console.error("Question status email failed", error); }
      }
      return NextResponse.json({ success: true });
    }
    if (body.action === "assign") {
      const rejectedAnswer = q.status === "rejected" && q.answer_status === "rejected";
      if (!elevated(identity) || (!["approved", "assigned", "revision_requested"].includes(q.status) && !rejectedAnswer)) return NextResponse.json({ error: "Only approved or assigned questions can be assigned" }, { status: 409 });
      const target = await adminDB.collection("users").doc(body.assigneeUid).get();
      const targetData = target.exists ? target.data() : null;
      let targetRole = null;
      if (targetData?.status === "active") {
        const authUser = await getAuth().getUser(body.assigneeUid);
        targetRole = await resolveUserRole(body.assigneeUid, { uid: body.assigneeUid, ...(authUser.customClaims || {}) }, targetData);
      }
      const eligible = targetData?.status === "active" && (targetRole === ROLE.USTAAD || (superadmin(identity) && body.assigneeUid === identity.uid && targetRole === ROLE.SUPERADMIN));
      if (!eligible) return NextResponse.json({ error: "Choose an active Ustaad or superadmin" }, { status: 400 });
      const previousAssignee = q.assigneeUid;
      if (["assigned", "revision_requested"].includes(q.status) && previousAssignee === body.assigneeUid) return NextResponse.json({ success: true, unchanged: true });
      await update({ status: "assigned", answer_status: rejectedAnswer ? null : q.answer_status || null, assigneeUid: body.assigneeUid, assigneeName: targetData.displayName || targetData.name || targetData.email || "Contributor", assignedAt: new Date() }, previousAssignee && previousAssignee !== body.assigneeUid ? "reassigned" : "assigned", { assigneeUid: body.assigneeUid, previousAssignee: previousAssignee || null });
      if (previousAssignee && previousAssignee !== body.assigneeUid) await notify(previousAssignee, "question_reassigned", "A question was reassigned", ref.id, "This question was reassigned to another contributor.", operationId);
      await notify(body.assigneeUid, "question_assigned", "A question was assigned to you", ref.id, "A question is ready for you to work on.", operationId);
      return NextResponse.json({ success: true });
    }
    if (body.action === "save-answer" || body.action === "submit-answer") {
      if (!ownAssignment || !(identity.roles.includes(ROLE.USTAAD) || superadmin(identity))) return NextResponse.json({ error: "Only the assigned Ustaad or superadmin can edit this answer" }, { status: 403 });
      const rejectedAnswer = q.status === "rejected" && q.answer_status === "rejected";
      if (!["assigned", "revision_requested"].includes(q.status) && !rejectedAnswer) return NextResponse.json({ error: "Question is not ready for an answer" }, { status: 409 });
      const correctedEn = String(body.questionCorrectedEn ?? q.question_corrected_en ?? q.question_en ?? q.question_corrected ?? "");
      const correctedKn = String(body.questionCorrectedKn ?? q.question_corrected_kn ?? q.question_kn ?? q.question_corrected ?? "");
      const answer = { question_corrected: correctedEn, question_corrected_en: correctedEn, question_corrected_kn: correctedKn, answer_en: String(body.answerEn || ""), answer_kn: String(body.answerKn || ""), answer_language: body.answerLanguage || "", updatedAt: FieldValue.serverTimestamp(), authorUid: identity.uid };
      if (body.action === "save-answer") {
        await update({ ...answer, status: "assigned", answer_status: "draft" }, "answer_draft_saved");
        return NextResponse.json({ success: true });
      }
      if (!answer.question_corrected_en.trim() || !answer.question_corrected_kn.trim() || !answer.answer_en.trim() || !answer.answer_kn.trim()) return NextResponse.json({ error: "Corrected English and Kannada questions and both answer versions are required" }, { status: 400 });
      const directPublish = superadmin(identity) && ownAssignment;
      const submittedAt = new Date();
      await update({ ...answer, status: directPublish ? "assigned" : "answer_submitted", answer_status: "submitted", submittedAt }, directPublish ? "superadmin_answer_submitted_for_direct_publish" : "answer_submitted");
      if (directPublish) return await publish(ref, { ...q, ...answer }, answer, identity, `${operationId}:publish`);
      await Promise.all((await getWorkflowAdminRecipients()).map((uid) => notify(uid, "answer_submitted", "An answer is awaiting review", ref.id, "An answer is ready for review.", operationId)));
      return NextResponse.json({ success: true });
    }
    if (body.action === "edit-submission") {
      if (!elevated(identity) || !["answer_submitted", "revision_requested"].includes(q.status)) return NextResponse.json({ error: "No submitted answer to edit" }, { status: 409 });
      await update({ question_corrected: String(body.questionCorrectedEn ?? q.question_corrected_en ?? ""), question_corrected_en: String(body.questionCorrectedEn ?? q.question_corrected_en ?? ""), question_corrected_kn: String(body.questionCorrectedKn ?? q.question_corrected_kn ?? ""), answer_en: String(body.answerEn || ""), answer_kn: String(body.answerKn || ""), adminEditedAt: FieldValue.serverTimestamp() }, "admin_edited_submission");
      return NextResponse.json({ success: true });
    }
    if (["request-revision", "reject-answer"].includes(body.action)) {
      if (!elevated(identity) || q.status !== "answer_submitted") return NextResponse.json({ error: "Answer is not awaiting review" }, { status: 409 });
      if (!String(body.reason || "").trim()) return NextResponse.json({ error: "Comments are required" }, { status: 400 });
      const revise = body.action === "request-revision";
      await update({ status: revise ? "revision_requested" : "rejected", answer_status: revise ? "revision_requested" : "rejected", revisionComment: body.reason, reviewedAt: new Date() }, revise ? "revision_requested" : "answer_rejected", { reason: body.reason });
      await notify(q.assigneeUid, revise ? "revision_requested" : "answer_rejected", revise ? "Please revise your answer" : "Your answer was rejected", ref.id, body.reason, operationId);
      return NextResponse.json({ success: true });
    }
    if (body.action === "publish") {
      if (!elevated(identity) || q.status !== "answer_submitted") return NextResponse.json({ error: "Answer is not awaiting review" }, { status: 409 });
      const latest = {
        question_corrected: body.questionCorrectedEn ?? q.question_corrected_en ?? q.question_corrected ?? "",
        question_corrected_en: body.questionCorrectedEn ?? q.question_corrected_en ?? q.question_en ?? "",
        question_corrected_kn: body.questionCorrectedKn ?? q.question_corrected_kn ?? q.question_kn ?? "",
        answer_en: body.answerEn ?? q.answer_en ?? "",
        answer_kn: body.answerKn ?? q.answer_kn ?? "",
        answer_language: q.answer_language || "",
      };
      if (![latest.question_corrected_en, latest.question_corrected_kn, latest.answer_en, latest.answer_kn].every((value) => String(value).trim())) return NextResponse.json({ error: "Both corrected question versions and both answer versions are required" }, { status: 400 });
      await history(ref, identity, "approved_for_publication", {}, `${operationId}:approval`);
      return await publish(ref, { ...q, ...latest }, latest, identity, operationId);
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) { if (error?.status) return authorizationErrorResponse(error); if (error?.code === "WORKFLOW_CONFLICT") return NextResponse.json({ error: error.message }, { status: 409 }); console.error("Workflow error", error); return NextResponse.json({ error: "Workflow action failed" }, { status: 500 }); }
}

async function publish(ref, q, answer, identity, eventId = `published:${q.promoted_qna_id || ref.id}`) {
  const questionEn = String(answer.question_corrected_en || "").trim();
  const questionKn = String(answer.question_corrected_kn || "").trim();
  const answerEn = String(answer.answer_en || "").trim();
  const answerKn = String(answer.answer_kn || "").trim();
  if (![questionEn, questionKn, answerEn, answerKn].every(Boolean)) throw new Error("Publication requires complete English and Kannada questions and answers");
  const ensurePublishedNotifications = () => Promise.all([
    notify(q.userId, "answer_published", "Your question has been answered", ref.id, "Your question has been answered and published.", `published:${q.promoted_qna_id || `wq_${ref.id}`}:user`),
    notify(q.assigneeUid, "answer_published", "Your answer was published", ref.id, "Your answer was published.", `published:${q.promoted_qna_id || `wq_${ref.id}`}:assignee`),
  ]);
  const qnaId = q.promoted_qna_id || `wq_${ref.id}`;
  const reservation = await adminDB.runTransaction(async (transaction) => {
    const submission = await transaction.get(ref);
    if (!submission.exists) throw new Error("Submission not found");
    const current = submission.data();
    if (current.status === "published" && current.promoted_qna_id) return { alreadyPublished: true, qnaId: current.promoted_qna_id };
    const resume = current.publish_state === "publishing" && current.publicationId === qnaId;
    const superadminOwnAssignment = identity.roles.includes(ROLE.SUPERADMIN) && current.assigneeUid === identity.uid && current.status === "assigned";
    if (!resume && current.status !== "answer_submitted" && !superadminOwnAssignment) throw new Error("Answer is no longer eligible for publication");
    transaction.update(ref, { ...answer, publish_state: "publishing", publicationId: qnaId, publicationStartedAt: current.publicationStartedAt || FieldValue.serverTimestamp() });
    return { alreadyPublished: false, qnaId };
  });
  if (reservation.alreadyPublished) {
    await ensurePublishedNotifications();
    return NextResponse.json({ success: true, qnaId: reservation.qnaId, alreadyPublished: true });
  }
  const embedding = await generateEmbedding(`${questionEn}\n${questionKn}\n${answerEn}\n${answerKn}`);
  if (!Array.isArray(embedding) || embedding.length !== 768) throw new Error("Embedding generation failed");
  const qnaRef = adminDB.collection("qna_items").doc(reservation.qnaId);
  const existingQna = await qnaRef.get();
  await qnaRef.set({ question_en: questionEn, question_kn: questionKn, answer_en: answerEn, answer_kn: answerKn,
    editor_note_en: "", editor_note_kn: "", imam_name: null, source_title: null, samputa: null, sanchike: null,
    original_question: q.question_original_exact || q.question_original, submissionId: ref.id,
    lang_original: answer.answer_language || "en",
    embedding, image_urls: [], keywords: [], user_notification_sent: false, user_notification_sent_at: null, user_notification_error: null,
    createdAt: existingQna.exists ? existingQna.data().createdAt : new Date().toISOString(), updatedAt: existingQna.exists ? new Date().toISOString() : null }, { merge: true });
  const finalized = await adminDB.runTransaction(async (transaction) => {
    const submission = await transaction.get(ref);
    const current = submission.data();
    if (current.status === "published" && current.promoted_qna_id) return { alreadyPublished: true, qnaId: current.promoted_qna_id };
    if (current.publicationId !== qnaRef.id) throw new Error("Publication reference changed during finalization");
    transaction.update(ref, { ...answer, status: "published", answer_status: "published", publish_state: "published", promoted_qna_id: qnaRef.id, publishedAt: FieldValue.serverTimestamp() });
    return { alreadyPublished: false, qnaId: qnaRef.id };
  });
  if (finalized.alreadyPublished) {
    await ensurePublishedNotifications();
    return NextResponse.json({ success: true, qnaId: finalized.qnaId, alreadyPublished: true });
  }
  await history(ref, identity, "published", { qnaId: qnaRef.id }, eventId);
  await ensurePublishedNotifications();
  if (q.email && (q.deliveryPreference || (q.isAnonymous ? "none" : "email")) === "email") {
    try {
      await sendEmailToUser({ email: q.email, question: questionEn, answer: answerEn });
      const delivery = { user_notification_sent: true, user_notification_sent_at: new Date(), user_notification_error: null };
      await Promise.all([qnaRef.update(delivery), ref.update(delivery)]);
    } catch (error) {
      console.error("Answer email failed", error);
      const delivery = { user_notification_sent: false, user_notification_error: error?.message || "Email delivery failed" };
      await Promise.all([qnaRef.update(delivery), ref.update(delivery)]);
    }
  }
  return NextResponse.json({ success: true, qnaId: qnaRef.id });
}
