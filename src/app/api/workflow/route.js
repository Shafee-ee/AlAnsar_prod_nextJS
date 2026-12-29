import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { assertActiveSession, authorizeRequest, authorizationErrorResponse, AuthorizationError } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { generateEmbedding } from "@/lib/vertexEmbedding";
import { normalizeQnaRichUpdates } from "@/lib/qnaRichText";
import { sendEmailToUser, sendQuestionStatusEmail, sendUstaadInviteEmail } from "@/lib/email";
import { deliverQnaEmail } from "@/lib/qnaEmailDelivery";
import { getAuth } from "firebase-admin/auth";
import { createHash, randomUUID } from "node:crypto";
import { manageAccountAccess } from "@/lib/accountAccess";
import { NOTIFICATION_INBOX } from "@/lib/notificationEvents";
import { canReadInboxNotice, notificationInboxQuery } from "@/lib/notificationInbox";
import { readReleasedQna } from "@/lib/releasedQna";
import { canAssignQuestion, canEditAssignedAnswer, canEditSubmittedAnswer, isAccountWorkflowSubmission, isRejectedAnswer, isRejectedQuestion, splitStaffQuestions, USTAAD_QUEUES, WORKFLOW_STATUSES } from "@/lib/qnaWorkflow";
import { staffAssignees, staffQuestion, staffQueueCounts, workflowVersion } from "@/lib/staffWorkflow";
import { isContentId } from "@/lib/contentIdentifiers";
import { listUstaadAssignments, ustaadAssignment, ustaadCounts } from "@/lib/ustaadWorkflow";
import { createQnaNotification, qnaNotification } from "@/lib/qnaNotificationEvents";
import { reconcileObsoleteStaffReviewNotices } from "@/lib/notificationInboxActions";

const staffActions = new Set(["save-question", "approve-question", "reject-question", "assign",
  "return-to-review", "edit-submission", "request-revision", "reject-answer", "publish"]);
const answerActions = new Set(["save-answer", "submit-answer"]);
const adminRoles = [ROLE.ADMIN, ROLE.SUPERADMIN];
const elevated = (identity) => identity.roles.some((role) => adminRoles.includes(role));
const superadmin = (identity) => identity.roles.includes(ROLE.SUPERADMIN);

async function questionForRole(doc, role) {
  const data = doc.data();
  if (role === ROLE.USER) {
    const released = data.status === "published" && data.promoted_qna_id
      ? await readReleasedQna(data.promoted_qna_id, { submission: { id: doc.id, data } })
      : null;
    return {
      id: doc.id,
      question_original: data.question_original,
      question_original_exact: data.question_original_exact,
      status: data.status,
      createdAt: data.createdAt,
      name: data.name,
      ...(released && {
        question_corrected_en: released.question_en,
        question_corrected_kn: released.question_kn,
        answer_en: released.answer_en,
        answer_kn: released.answer_kn,
        promoted_qna_id: data.promoted_qna_id,
      }),
    };
  }
  const result = { ...data, id: doc.id, accountWorkflow: isAccountWorkflowSubmission(data), workflowRevision: workflowVersion(doc) };
  if (role === ROLE.USTAAD) {
    delete result.email;
    delete result.phone;
  }
  return result;
}

function stableDocumentId(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

function directSubmissionMatches(question, values) {
  return ["question_corrected_en", "question_corrected_kn", "answer_en", "answer_kn", "answer_language"]
    .every((field) => question?.[field] === values[field]);
}

function historyEntry(identity, event, details, eventId) {
  return { event, actorUid: identity.uid, actorRole: identity.roles[0], details, eventId,
    createdAt: FieldValue.serverTimestamp() };
}

function conflict() {
  const error = new Error("Question changed while this action was being processed. Refresh and try again.");
  error.code = "WORKFLOW_CONFLICT";
  return error;
}

async function recheckActor(transaction, identity) {
  const profile = (await transaction.get(adminDB.collection("users").doc(identity.uid))).data();
  assertActiveSession(profile, identity.authTime);
  if (profile?.role !== identity.roles[0]) throw new AuthorizationError("Forbidden", 403);
}

function requireOperationActor(prior, identity) {
  if (prior.actorUid !== identity.uid || prior.actorRole !== identity.roles[0]) {
    throw new AuthorizationError("Forbidden", 403);
  }
}

async function recordAudit(identity, event, targetUid, details = {}) {
  await adminDB.collection("workflow_audit").add({ actorUid: identity.uid, actorRole: identity.roles[0], event, targetUid, details, createdAt: FieldValue.serverTimestamp() });
}

export async function GET(request) {
  try {
    const identity = await authorizeRequest(request);
    const role = identity.roles[0];
    if (role !== ROLE.USER && !identity.emailVerified) throw new AuthorizationError("Verify your email before using privileged access.", 403, "email-unverified");
    const params = new URL(request.url).searchParams;
    const staffView = params.get("view") === "staff";
    const ustaadView = params.get("view") === "ustaad";
    if ((staffView && !elevated(identity)) || (ustaadView && role !== ROLE.USTAAD)) throw new AuthorizationError("Forbidden", 403);
    const assignments = ustaadView ? adminDB.collection("qna_submissions").where("assigneeUid", "==", identity.uid) : null;
    if (ustaadView && params.get("summary") === "true") {
      return NextResponse.json({ counts: await ustaadCounts(assignments) });
    }
    if (staffView && params.get("summary") === "true") {
      return NextResponse.json({ counts: await staffQueueCounts(adminDB.collection("qna_submissions")) });
    }
    if (params.get("audit") === "true") {
      if (!superadmin(identity)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
      const pageSize = Math.min(50, Math.max(1, Number.parseInt(params.get("pageSize") || "25", 10) || 25));
      const query = adminDB.collection("workflow_audit").orderBy("createdAt", "desc");
      const [entries, count] = await Promise.all([query.offset((page - 1) * pageSize).limit(pageSize).get(), query.count().get()]);
      const totalCount = count.data().count;
      return NextResponse.json({ audit: entries.docs.map((d) => ({ id: d.id, ...d.data() })), pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) } });
    }
    if (params.get("accounts") === "true") {
      if (!superadmin(identity)) throw new AuthorizationError("Forbidden", 403);
      const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
      const pageSize = Math.min(25, Math.max(1, Number.parseInt(params.get("pageSize") || "10", 10) || 10));
      const search = (params.get("search") || "").trim().toLowerCase();
      const snapshot = await adminDB.collection("users").where("role", "in", [ROLE.USER, ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN]).get();
      const accounts = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          uid: doc.id,
          email: data.email || "",
          displayName: data.displayName || data.name || "",
          role: data.role,
          status: data.status,
          sessionRevocationPending: Boolean(data.pendingSessionRevocation),
        };
      }).filter((account) => !search || [account.uid, account.email, account.displayName].some((value) => value.toLowerCase().includes(search)))
        .sort((a, b) => `${a.email} ${a.displayName}`.localeCompare(`${b.email} ${b.displayName}`));
      const start = (page - 1) * pageSize;
      return NextResponse.json({ accounts: accounts.slice(start, start + pageSize), pagination: { page, pageSize, totalCount: accounts.length, totalPages: Math.ceil(accounts.length / pageSize) } });
    }
    if (params.get("history")) {
      if (role === ROLE.USER) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      if (!isContentId(params.get("history"))) return NextResponse.json({ error: "Invalid question ID" }, { status: 400 });
      const ref = adminDB.collection("qna_submissions").doc(params.get("history"));
      const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
      const pageSize = Math.min(50, Math.max(1, Number.parseInt(params.get("pageSize") || "25", 10) || 25));
      const query = ref.collection("history").orderBy("createdAt", "desc");
      const events = query.offset((page - 1) * pageSize).limit(pageSize);
      async function readHistory(read) {
        const question = await read(ref);
        if (!question.exists) return NextResponse.json({ error: "Question not found" }, { status: 404 });
        if (!elevated(identity) && !(role === ROLE.USTAAD && question.data().assigneeUid === identity.uid)) {
          throw new AuthorizationError("Forbidden", 403);
        }
        const [entries, count] = await Promise.all([read(events), read(query.count())]);
        const totalCount = count.data().count;
        const history = entries.docs.map((doc) => {
          const data = doc.data();
          if (!ustaadView) return { id: doc.id, ...data };
          return { id: doc.id, event: data.event, createdAt: data.createdAt, details: { reason: data.details?.reason } };
        });
        return NextResponse.json({ history, pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) } });
      }
      if (ustaadView) return await adminDB.runTransaction((transaction) => readHistory((ref) => transaction.get(ref)), { readOnly: true });
      return await readHistory((ref) => ref.get());
    }
    if (params.get("notifications") === "true") {
      await reconcileObsoleteStaffReviewNotices(adminDB, identity);
      const recipientQuery = notificationInboxQuery(adminDB, identity);
      const [snap, total, read] = await Promise.all([
        recipientQuery.orderBy("createdAt", "desc").limit(100).get(),
        recipientQuery.count().get(), recipientQuery.where("read", "==", true).count().get(),
      ]);
      return NextResponse.json({
        notifications: snap.docs.map((d) => ({ id: d.id, ...d.data(), read: d.data().read === true })),
        unreadCount: total.data().count - read.data().count,
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (params.get("questionId")) {
      if (!isContentId(params.get("questionId"))) return NextResponse.json({ error: "Invalid question ID" }, { status: 400 });
      const question = await adminDB.collection("qna_submissions").doc(params.get("questionId")).get();
      if (!question.exists) return NextResponse.json({ error: "Question not found" }, { status: 404 });
      const data = question.data();
      if (!elevated(identity) && !(role === ROLE.USTAAD && data.assigneeUid === identity.uid) && !(role === ROLE.USER && data.userId === identity.uid)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      if (ustaadView) return NextResponse.json({ assignment: ustaadAssignment(question, true) });
      if (staffView) {
        const assignees = canAssignQuestion(data) ? await staffAssignees(identity) : [];
        return NextResponse.json({ question: staffQuestion(question, true), assignees });
      }
      return NextResponse.json({ question: await questionForRole(question, role) });
    }
    const page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
    const pageSize = Math.min(50, Math.max(1, Number.parseInt(params.get("pageSize") || "25", 10) || 25));
    if (ustaadView) {
      const bucket = params.get("bucket");
      if (bucket && !USTAAD_QUEUES.includes(bucket)) return NextResponse.json({ error: "Invalid assignment queue" }, { status: 400 });
      return NextResponse.json(await listUstaadAssignments(assignments, bucket, page, pageSize));
    }
    const statusParam = params.get("status");
    const statuses = statusParam ? statusParam.split(",").filter((value) => WORKFLOW_STATUSES.includes(value)) : [];
    if (staffView && statusParam === "rejected") {
      const [snapshot, counts] = await Promise.all([
        adminDB.collection("qna_submissions").where("status", "==", "rejected").orderBy("createdAt", "desc").get(),
        staffQueueCounts(adminDB.collection("qna_submissions")),
      ]);
      const rejected = splitStaffQuestions(snapshot.docs.map((doc) => ({ doc, ...doc.data() }))).rejected;
      const totalCount = rejected.length;
      const questions = rejected.slice((page - 1) * pageSize, page * pageSize).map(({ doc }) => staffQuestion(doc, true));
      return NextResponse.json({ questions, counts,
        pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) } });
    }
    let query = adminDB.collection("qna_submissions");
    if (!elevated(identity) && role === ROLE.USTAAD) query = query.where("assigneeUid", "==", identity.uid);
    else if (!elevated(identity)) query = query.where("userId", "==", identity.uid);
    const scopedQuery = query;
    if (statuses.length === 1) query = query.where("status", "==", statuses[0]);
    else if (statuses.length > 1) query = query.where("status", "in", statuses);
    const answerStatus = params.get("answerStatus");
    if (role !== ROLE.USER && ["draft", "submitted", "revision_requested", "rejected", "published"].includes(answerStatus)) query = query.where("answer_status", "==", answerStatus);
    const ordered = query.orderBy("createdAt", "desc");
    const paged = ordered.offset((page - 1) * pageSize).limit(pageSize);
    if (staffView) {
      if (statuses.includes("rejected")) {
        const [all, counts] = await Promise.all([ordered.get(), staffQueueCounts(scopedQuery)]);
        const active = splitStaffQuestions(all.docs.map((doc) => ({ doc, ...doc.data() }))).active;
        const totalCount = active.length;
        const questions = active.slice((page - 1) * pageSize, page * pageSize).map(({ doc }) => staffQuestion(doc));
        return NextResponse.json({ questions, counts,
          pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) } });
      }
      if (!statuses.length) {
        const [all, counts] = await Promise.all([ordered.get(), staffQueueCounts(scopedQuery)]);
        const active = splitStaffQuestions(all.docs.map((doc) => ({ doc, ...doc.data() }))).active.map(({ doc }) => doc);
        const totalCount = active.length;
        const questions = active.slice((page - 1) * pageSize, page * pageSize).map((doc) => staffQuestion(doc));
        return NextResponse.json({ questions, counts,
          pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) } });
      }
      const [snap, count, counts] = await Promise.all([paged.get(), ordered.count().get(), staffQueueCounts(scopedQuery)]);
      const totalCount = count.data().count;
      return NextResponse.json({ questions: snap.docs.map((doc) => staffQuestion(doc)), counts,
        pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) } });
    }
    const [snap, count, questionsCount, awaitingCount] = await Promise.all([
      paged.get(),
      query.count().get(),
      scopedQuery.count().get(),
      scopedQuery.where("status", "==", role === ROLE.USER ? "pending_review" : "answer_submitted").count().get(),
    ]);
    const totalCount = count.data().count;
    const questions = await Promise.all(snap.docs.map((doc) => questionForRole(doc, role)));
    let accounts = [];
    if (elevated(identity)) {
      const eligibleRoles = superadmin(identity) ? ["user", "ustaad", "admin", "superadmin"] : ["ustaad"];
      const users = await adminDB.collection("users").where("role", "in", eligibleRoles).get();
      accounts = users.docs.map((doc) => {
        const { pendingSessionRevocation, sessionsValidAfter: _cutoff, ...account } = doc.data();
        return { ...account, uid: doc.id, sessionRevocationPending: Boolean(pendingSessionRevocation) };
      });
    }
    const workloads = {};
    if (elevated(identity)) {
      await Promise.all(accounts.filter((account) => account.role === ROLE.USTAAD).map(async (account) => {
        const count = await adminDB.collection("qna_submissions").where("assigneeUid", "==", account.uid).where("status", "in", ["assigned", "answer_submitted", "revision_requested", "rejected"]).count().get();
        workloads[account.uid] = count.data().count;
      }));
    }
    return NextResponse.json({ questions, accounts, workloads, summary: { questions: questionsCount.data().count, awaitingReview: awaitingCount.data().count }, pagination: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) } });
  } catch (error) {
    if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
    console.error("Workflow read failed", error);
    return NextResponse.json({ error: "Unable to load workflow" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const identity = await authorizeRequest(request);
    if (identity.roles[0] !== ROLE.USER && !identity.emailVerified) throw new AuthorizationError("Verify your email before using privileged access.", 403, "email-unverified");
    const body = await request.json();
    const view = new URL(request.url).searchParams.get("view");
    if (view === "ustaad") {
      if (!identity.roles.includes(ROLE.USTAAD) || !answerActions.has(body.action)) {
        throw new AuthorizationError("Forbidden", 403);
      }
    }
    if (view === "staff") {
      if (!elevated(identity)) throw new AuthorizationError("Forbidden", 403);
      if (answerActions.has(body.action)) {
        if (!superadmin(identity)) throw new AuthorizationError("Forbidden", 403);
      } else if (!staffActions.has(body.action)) {
        return NextResponse.json({ error: "Unknown staff action" }, { status: 400 });
      }
    }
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
      if (!isContentId(body.notificationId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const ref = adminDB.collection(NOTIFICATION_INBOX).doc(body.notificationId);
      const snap = await ref.get();
      if (!canReadInboxNotice(identity, snap.data())) return NextResponse.json({ error: "Not found" }, { status: 404 });
      await ref.update({ read: true, readAt: FieldValue.serverTimestamp() });
      return NextResponse.json({ success: true });
    }
    if (body.action === "mark-all-read") {
      const allNotices = await notificationInboxQuery(adminDB, identity).get();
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
    if (["account-role", "account-status", "account-retry-session"].includes(body.action)) {
      return NextResponse.json(await manageAccountAccess(identity, body));
    }
    if (!isContentId(body.questionId)) return NextResponse.json({ error: "Invalid question ID" }, { status: 400 });
    const ref = adminDB.collection("qna_submissions").doc(body.questionId);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: "Question not found" }, { status: 404 });
    const q = snap.data();
    const ownAssignment = q.assigneeUid === identity.uid;
    if (!elevated(identity) && !(identity.roles.includes(ROLE.USTAAD) && ownAssignment)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (answerActions.has(body.action) && (!ownAssignment || !(identity.roles.includes(ROLE.USTAAD) || superadmin(identity)))) {
      throw new AuthorizationError("Only the assigned Ustaad or superadmin can edit this answer", 403);
    }
    const operationId = String(body.operationId || randomUUID());
    const operationRef = ref.collection("history").doc(stableDocumentId(operationId));
    async function replay(prior) {
      requireOperationActor(prior, identity);
      if (prior.event === "superadmin_answer_submitted_for_direct_publish") {
        if (!superadmin(identity) || !ownAssignment) throw new AuthorizationError("Forbidden", 403);
        if (body.action !== "submit-answer") throw conflict();
        const latest = await ref.get();
        const current = latest.data();
        if (current?.status !== "published") {
          const staged = current?.directPublicationOperation;
          // Earlier clients staged answers without an operation marker.
          const matchesLegacy = staged === undefined && current?.submittedAt?.toMillis() <= prior.createdAt?.toMillis()
            && directSubmissionMatches(current, {
              question_corrected_en: String(body.questionCorrectedEn ?? current.question_corrected_en ?? ""),
              question_corrected_kn: String(body.questionCorrectedKn ?? current.question_corrected_kn ?? ""),
              answer_en: String(body.answerEn || ""), answer_kn: String(body.answerKn || ""), answer_language: body.answerLanguage || "",
            });
          if (staged !== operationRef.id && !matchesLegacy) throw conflict();
        }
        return await publish(ref, latest, current, identity, `${operationId}:publish`, true);
      }
      if (prior.event === "question_corrections_saved") {
        return NextResponse.json({ success: true, replayed: true, question: await questionForRole(await ref.get(), identity.roles[0]) });
      }
      return NextResponse.json({ success: true, replayed: true, ...(prior.event === "published" ? { qnaId: prior.details?.qnaId } : {}) });
    }
    const priorOperation = await operationRef.get();
    if (priorOperation.exists) return await replay(priorOperation.data());
    if (body.expectedVersion !== undefined && body.expectedVersion !== workflowVersion(snap)) throw conflict();
    const update = (data, event, details = {}, target, events = [], guard = null) => adminDB.runTransaction(async (transaction) => {
      const [current, recorded] = await Promise.all([transaction.get(ref), transaction.get(operationRef)]);
      await recheckActor(transaction, identity);
      if (recorded.exists) {
        requireOperationActor(recorded.data(), identity);
        return recorded.data();
      }
      if (!current.exists || !current.updateTime.isEqual(snap.updateTime)) throw conflict();
      if (guard && !guard(current.data())) throw conflict();
      if (target) {
        const currentTarget = await transaction.get(target.ref);
        if (!currentTarget.exists || !currentTarget.updateTime.isEqual(target.updateTime)) throw conflict();
      }
      transaction.update(ref, data);
      transaction.create(operationRef, historyEntry(identity, event, details, operationId));
      events.forEach((notification) => createQnaNotification(transaction, adminDB, notification));
      return null;
    });

    if (body.action === "save-question") {
      if (!elevated(identity) || q.status !== "pending_review") return NextResponse.json({ error: "Only pending questions can be edited" }, { status: 409 });
      const correctedEn = String(body.questionCorrectedEn || "").trim();
      const correctedKn = String(body.questionCorrectedKn || "").trim();
      if (!correctedEn || !correctedKn) return NextResponse.json({ error: "Both corrected question versions are required" }, { status: 400 });
      const repeated = await update({ question_corrected_en: correctedEn, question_corrected_kn: correctedKn, question_corrected: correctedEn, updatedAt: FieldValue.serverTimestamp() }, "question_corrections_saved");
      if (repeated) return await replay(repeated);
      return NextResponse.json({ success: true, question: await questionForRole(await ref.get(), identity.roles[0]) });
    }

    if (body.action === "approve-question" || body.action === "reject-question") {
      const recoveryRejection = body.action === "reject-question" && q.status === "approved"
        && !q.assigneeUid && isAccountWorkflowSubmission(q);
      if (!elevated(identity) || (q.status !== "pending_review" && !recoveryRejection)) return NextResponse.json({ error: "Question is not awaiting review or eligible for recovery" }, { status: 409 });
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
      const recoveryGuard = recoveryRejection ? (current) => isAccountWorkflowSubmission(current)
        && current.status === "approved" && !current.assigneeUid : null;
      const repeated = await update({ ...moderationChanges, status, rejectionReason: body.reason || null, reviewedAt }, status, { reason: body.reason || null }, null,
        q.userId ? [qnaNotification({
          id: stableDocumentId(`qna:${operationId}:owner`), type: "qna.owner-update", questionId: ref.id,
          audience: { kind: "owner", uid: q.userId }, actorUid: identity.uid, variant: status,
          expectedStatus: status,
        })] : [], recoveryGuard);
      if (repeated) return await replay(repeated);
      if (!q.userId && q.email && q.deliveryPreference === "email") {
        const title = status === "approved" ? "Your question was approved" : "Your question was not accepted";
        const message = status === "approved" ? "Your question has been approved and is being prepared for an answer." : body.reason || "Your question was not accepted.";
        await deliverQnaEmail({ db: adminDB, submissionId: ref.id, kind: `status:${status}`, send: ({ idempotencyKey }) => sendQuestionStatusEmail({ email: q.email, title, message, idempotencyKey }) });
      }
      return NextResponse.json({ success: true });
    }
    if (body.action === "return-to-review") {
      if (!elevated(identity) || !isAccountWorkflowSubmission(q) || q.status !== "approved" || q.assigneeUid) {
        return NextResponse.json({ error: "Only approved, unassigned account-workflow questions can return to review" }, { status: 409 });
      }
      const guard = (current) => isAccountWorkflowSubmission(current)
        && current.status === "approved" && !current.assigneeUid;
      const repeated = await update({
        status: "pending_review", reviewedAt: FieldValue.delete(), rejectionReason: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      }, "returned_to_review", { previousStatus: "approved" }, null, [], guard);
      if (repeated) return await replay(repeated);
      return NextResponse.json({ success: true });
    }
    if (body.action === "assign") {
      const rejectedAnswer = isRejectedAnswer(q);
      if (!elevated(identity) || !canAssignQuestion(q)) return NextResponse.json({ error: "Only approved or assigned questions can be assigned" }, { status: 409 });
      if (!isContentId(body.assigneeUid)) return NextResponse.json({ error: "Invalid assignee" }, { status: 400 });
      const target = await adminDB.collection("users").doc(body.assigneeUid).get();
      const targetData = target.exists ? target.data() : null;
      const targetRole = targetData?.role;
      const assignable = targetRole === ROLE.USTAAD
        || (superadmin(identity) && body.assigneeUid === identity.uid && targetRole === ROLE.SUPERADMIN);
      const eligible = targetData?.status === "active" && !targetData.pendingSessionRevocation && !targetData.accountDeletionPending && assignable
        && !(await getAuth().getUser(body.assigneeUid).catch((error) => {
          if (error.code === "auth/user-not-found") return { disabled: true };
          throw error;
        })).disabled;
      if (!eligible) return NextResponse.json({ error: "Choose an active Ustaad or superadmin" }, { status: 400 });
      const previousAssignee = q.assigneeUid;
      if (["assigned", "revision_requested"].includes(q.status) && previousAssignee === body.assigneeUid) return NextResponse.json({ success: true, unchanged: true });
      const assignmentEvent = previousAssignee && previousAssignee !== body.assigneeUid ? "reassigned" : "assigned";
      const repeated = await update({ status: "assigned", answer_status: rejectedAnswer ? null : q.answer_status || null, assigneeUid: body.assigneeUid, assigneeName: targetData.displayName || targetData.name || targetData.email || "Contributor", assignedAt: new Date(), directPublicationOperation: null }, assignmentEvent, { assigneeUid: body.assigneeUid, previousAssignee: previousAssignee || null }, target, [qnaNotification({
        id: stableDocumentId(`qna:${operationId}:assignment`), type: "qna.assignment", questionId: ref.id,
        audience: { kind: "assignment", uid: body.assigneeUid }, actorUid: identity.uid, variant: assignmentEvent,
        expectedStatus: "assigned", expectedAssigneeUid: body.assigneeUid,
      })]);
      if (repeated) return await replay(repeated);
      return NextResponse.json({ success: true });
    }
    if (answerActions.has(body.action)) {
      if (!canEditAssignedAnswer(q)) return NextResponse.json({ error: "Question is not ready for an answer" }, { status: 409 });
      const correctedEn = String(body.questionCorrectedEn ?? q.question_corrected_en ?? q.question_en ?? q.question_corrected ?? "");
      const correctedKn = String(body.questionCorrectedKn ?? q.question_corrected_kn ?? q.question_kn ?? q.question_corrected ?? "");
      const answer = { question_corrected: correctedEn, question_corrected_en: correctedEn, question_corrected_kn: correctedKn, answer_en: String(body.answerEn || ""), answer_kn: String(body.answerKn || ""), answer_language: body.answerLanguage || "", updatedAt: FieldValue.serverTimestamp(), authorUid: identity.uid };
      if (body.action === "save-answer") {
        const repeated = await update({ ...answer, status: "assigned", answer_status: "draft", directPublicationOperation: null }, "answer_draft_saved");
        if (repeated) return await replay(repeated);
        return NextResponse.json({ success: true });
      }
      if (!answer.question_corrected_en.trim() || !answer.question_corrected_kn.trim() || !answer.answer_en.trim() || !answer.answer_kn.trim()) return NextResponse.json({ error: "Corrected English and Kannada questions and both answer versions are required" }, { status: 400 });
      const directPublish = superadmin(identity) && ownAssignment;
      const submittedAt = new Date();
      const repeated = await update({
        ...answer, status: directPublish ? "assigned" : "answer_submitted", answer_status: "submitted", submittedAt,
        directPublicationOperation: directPublish ? operationRef.id : null,
      }, directPublish ? "superadmin_answer_submitted_for_direct_publish" : "answer_submitted", {}, null, directPublish ? [] : [qnaNotification({
        id: stableDocumentId(`qna:${operationId}:review`), type: "qna.review", questionId: ref.id,
        audience: { kind: "roles", roles: adminRoles }, actorUid: identity.uid, variant: "answer_submitted",
        expectedStatus: "answer_submitted",
      })]);
      if (repeated) return await replay(repeated);
      if (directPublish) {
        const submitted = await ref.get();
        const current = submitted.data();
        if (current?.status === "published") return await publish(ref, submitted, current, identity, `${operationId}:publish`, true);
        if (current?.assigneeUid !== identity.uid || current.directPublicationOperation !== operationRef.id
          || !directSubmissionMatches(current, answer)) throw conflict();
        return await publish(ref, submitted, answer, identity, `${operationId}:publish`, true);
      }
      return NextResponse.json({ success: true });
    }
    if (body.action === "edit-submission") {
      if (!elevated(identity) || !canEditSubmittedAnswer(q)) return NextResponse.json({ error: "No submitted answer to edit" }, { status: 409 });
      const repeated = await update({ question_corrected: String(body.questionCorrectedEn ?? q.question_corrected_en ?? ""), question_corrected_en: String(body.questionCorrectedEn ?? q.question_corrected_en ?? ""), question_corrected_kn: String(body.questionCorrectedKn ?? q.question_corrected_kn ?? ""), answer_en: String(body.answerEn || ""), answer_kn: String(body.answerKn || ""), adminEditedAt: FieldValue.serverTimestamp() }, "admin_edited_submission");
      if (repeated) return await replay(repeated);
      return NextResponse.json({ success: true });
    }
    if (["request-revision", "reject-answer"].includes(body.action)) {
      if (!elevated(identity) || q.status !== "answer_submitted") return NextResponse.json({ error: "Answer is not awaiting review" }, { status: 409 });
      if (!String(body.reason || "").trim()) return NextResponse.json({ error: "Comments are required" }, { status: 400 });
      const revise = body.action === "request-revision";
      const repeated = await update({ status: revise ? "revision_requested" : "rejected", answer_status: revise ? "revision_requested" : "rejected", revisionComment: body.reason, reviewedAt: new Date() }, revise ? "revision_requested" : "answer_rejected", { reason: body.reason, assigneeUid: q.assigneeUid ?? null }, null, q.assigneeUid ? [qnaNotification({
        id: stableDocumentId(`qna:${operationId}:assignment`), type: "qna.assignment", questionId: ref.id,
        audience: { kind: "assignment", uid: q.assigneeUid }, actorUid: identity.uid, variant: revise ? "revision_requested" : "answer_rejected",
        expectedStatus: revise ? "revision_requested" : "rejected", expectedAssigneeUid: q.assigneeUid,
      })] : []);
      if (repeated) return await replay(repeated);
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
      return await publish(ref, snap, latest, identity, operationId);
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) { if (error instanceof AuthorizationError || error?.status) return authorizationErrorResponse(error); if (error?.code === "WORKFLOW_CONFLICT") return NextResponse.json({ error: error.message }, { status: 409 }); console.error("Workflow error", error); return NextResponse.json({ error: "Workflow action failed" }, { status: 500 }); }
}

async function publish(ref, snapshot, answer, identity, eventId, direct = false) {
  const q = snapshot.data();
  const questionEn = String(answer.question_corrected_en || "").trim();
  const questionKn = String(answer.question_corrected_kn || "").trim();
  const answerEn = String(answer.answer_en || "").trim();
  const answerKn = String(answer.answer_kn || "").trim();
  if (![questionEn, questionKn, answerEn, answerKn].every(Boolean)) throw conflict();

  const qnaId = q.promoted_qna_id || q.publicationId || `wq_${ref.id}`;
  const qnaRef = adminDB.collection("qna_items").doc(qnaId);
  const operation = ref.collection("history").doc(stableDocumentId(eventId));
  const approvalId = `${eventId}:approval`;
  const approval = ref.collection("history").doc(stableDocumentId(approvalId));
  const embedding = q.status === "published" ? null
    : await generateEmbedding(`${questionEn}
${questionKn}
${answerEn}
${answerKn}`);
  if (q.status !== "published" && (!Array.isArray(embedding) || embedding.length !== 768)) {
    throw new Error("Embedding generation failed");
  }
  const committed = await adminDB.runTransaction(async (transaction) => {
    const [submission, existingQna, recorded, existingApproval] = await Promise.all([
      transaction.get(ref), transaction.get(qnaRef), transaction.get(operation), transaction.get(approval),
    ]);
    await recheckActor(transaction, identity);
    if (recorded.exists) requireOperationActor(recorded.data(), identity);
    const current = submission.data();
    if (current?.status === "published" && current.promoted_qna_id === qnaId) {
      if (recorded.exists) return false;
      throw conflict();
    }
    if (!submission.exists || !submission.updateTime.isEqual(snapshot.updateTime)) throw conflict();
    const ownDirectSubmission = direct && superadmin(identity) && current.assigneeUid === identity.uid
      && current.status === "assigned" && current.answer_status === "submitted";
    if (direct ? !ownDirectSubmission : current.status !== "answer_submitted") throw conflict();

    const richAwareContent = normalizeQnaRichUpdates({
      question_en: questionEn, question_kn: questionKn, answer_en: answerEn, answer_kn: answerKn,
      editor_note_en: "", editor_note_kn: "",
    }, existingQna.data() || {}, () => FieldValue.delete());
    transaction.set(qnaRef, {
      ...richAwareContent,
      imam_name: null, source_title: null, samputa: null, sanchike: null,
      original_question: q.question_original_exact || q.question_original, submissionId: ref.id,
      lang_original: answer.answer_language || "en", embedding, image_urls: [], keywords: [],
      user_notification_sent: false, user_notification_sent_at: null, user_notification_error: null,
      createdAt: existingQna.data()?.createdAt || new Date().toISOString(),
      updatedAt: existingQna.exists ? new Date().toISOString() : null,
    }, { merge: true });
    transaction.update(ref, {
      question_corrected: questionEn, question_corrected_en: questionEn, question_corrected_kn: questionKn,
      answer_en: answerEn, answer_kn: answerKn, answer_language: answer.answer_language || "",
      status: "published", answer_status: "published", publish_state: "published", publicationId: qnaId,
      directPublicationOperation: FieldValue.delete(),
      publicationStartedAt: current.publicationStartedAt || FieldValue.serverTimestamp(),
      promoted_qna_id: qnaId, publishedAt: FieldValue.serverTimestamp(),
    });
    if (!direct && !existingApproval.exists) transaction.create(approval, historyEntry(identity, "approved_for_publication", {}, approvalId));
    transaction.create(operation, historyEntry(identity, "published", { qnaId }, eventId));
    if (q.userId) createQnaNotification(transaction, adminDB, qnaNotification({
      id: stableDocumentId(`qna:${eventId}:owner`), type: "qna.answer-published", questionId: ref.id,
      audience: { kind: "owner", uid: q.userId }, actorUid: identity.uid, variant: "answer_published", qnaId,
    }));
    if (q.assigneeUid) createQnaNotification(transaction, adminDB, qnaNotification({
      id: stableDocumentId(`qna:${eventId}:assignment`), type: "qna.answer-published", questionId: ref.id,
      audience: { kind: "assignment", uid: q.assigneeUid }, actorUid: identity.uid, variant: "answer_published", qnaId,
    }));
    return true;
  });
  if (!committed) return NextResponse.json({ success: true, qnaId, alreadyPublished: true });
  if (q.email && (q.deliveryPreference || (q.isAnonymous ? "none" : "email")) === "email") {
    const result = await deliverQnaEmail({
      db: adminDB, submissionId: ref.id, kind: "answer-published",
      send: ({ idempotencyKey }) => sendEmailToUser({ email: q.email, question: questionEn, answer: answerEn, idempotencyKey }),
    });
    const delivery = result === "delivered"
      ? { user_notification_sent: true, user_notification_sent_at: new Date(), user_notification_error: null }
      : result === "retry"
        ? { user_notification_sent: false, user_notification_error: "Email delivery queued for retry" }
        : result === "failed"
          ? { user_notification_sent: false, user_notification_error: "Email delivery failed after retries" }
          : {};
    if (Object.keys(delivery).length) await Promise.all([qnaRef.update(delivery), ref.update(delivery)]);
  }
  return NextResponse.json({ success: true, qnaId: qnaRef.id });
}
