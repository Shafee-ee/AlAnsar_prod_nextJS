import { NextResponse } from "next/server";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { adminDB } from "@/lib/firebaseAdmin";
import { FieldValue } from "firebase-admin/firestore";
import { geminiTranslate } from "@/lib/geminiTranslate";
import { assertAccountNotDeleted, assertActiveSession, AuthorizationError, authorizationErrorResponse, authorizeRequest } from "@/lib/authorization";
import { qnaNotification, createQnaNotification } from "@/lib/qnaNotificationEvents";
import { createHash, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { hasPublicContentVisibility } from "@/lib/contentVisibility";

const MAX_QUESTION_LENGTH = 5000;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_SUBMISSIONS = 20;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function stableId(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export async function POST(req) {
  try {
    const body = await req.json();
    const { question, isAnonymous, email, countryCode, phone, name } = body;
    const trimmedQuestion = typeof question === "string" ? question.trim() : "";
    if (trimmedQuestion.length < 10 || trimmedQuestion.length > MAX_QUESTION_LENGTH) {
      return NextResponse.json(
        { error: trimmedQuestion.length > MAX_QUESTION_LENGTH ? "Question is too long" : "Question must be between 10 and 5000 characters" },
        { status: 400 },
      );
    }

    let identity = null;
    const authorization = req.headers.get("authorization");
    if (authorization) {
      try { identity = await authorizeRequest(req); }
      catch (error) {
        if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
        throw error;
      }
    }
    const contactEmail = String(email || identity?.profile?.email || "").trim().toLowerCase();
    const contactPhone = phone || (!contactEmail ? identity?.profile?.phoneNumber : "") || "";
    if (contactEmail && !EMAIL_PATTERN.test(contactEmail)) {
      return NextResponse.json({ error: "Please provide a valid email address" }, { status: 400 });
    }
    if (!identity && !EMAIL_PATTERN.test(contactEmail)) {
      return NextResponse.json({ error: "A valid email address is required for guest submissions" }, { status: 400 });
    }
    if (!contactEmail && String(contactPhone).trim().length < 7) {
      return NextResponse.json({ error: "Please provide a valid email address or phone number" }, { status: 400 });
    }

    let normalizedPhone = null;

    if (contactPhone) {
      if (!String(contactPhone).startsWith("+") && (!countryCode || !/^\+\d{1,4}$/.test(countryCode))) {
        return NextResponse.json(
          { error: "Invalid country code" },
          { status: 400 },
        );
      }

      const phoneNumber = parsePhoneNumberFromString(String(contactPhone).startsWith("+") ? String(contactPhone).trim() : `${countryCode || "+91"}${String(contactPhone).trim()}`);

      if (!phoneNumber || !phoneNumber.isValid()) {
        return NextResponse.json(
          { error: "Please enter a valid phone number" },
          { status: 400 },
        );
      }

      normalizedPhone = phoneNumber.number;
    }
    const originalQuestion = question;
    const suggestedIds = Array.isArray(body.suggestedQnaIds)
      ? [...new Set(body.suggestedQnaIds.filter((id) => typeof id === "string" && /^[A-Za-z0-9._~-]{1,128}$/.test(id)))].slice(0, 3)
      : [];
    const suggestedQnaIds = suggestedIds.length
      ? (await adminDB.getAll(...suggestedIds.map((id) => adminDB.collection("qna_items").doc(id)))).filter((doc) => hasPublicContentVisibility(doc.data()) && doc.data().status === "published").map((doc) => doc.id)
      : [];

    const isKannada = /[\u0C80-\u0CFF]/.test(trimmedQuestion);
    const language = isKannada ? "kn" : "en";

    let questionEnglish = trimmedQuestion;
    let questionKannada = trimmedQuestion;

    try {
      if (isKannada) questionEnglish = await geminiTranslate(trimmedQuestion, "en") || "";
      else questionKannada = await geminiTranslate(trimmedQuestion, "kn") || "";
    } catch (translationError) {
      console.warn("Question translation deferred to human review:", translationError?.message);
      if (isKannada) questionEnglish = "";
      else questionKannada = "";
    }

    const anonymous = Boolean(isAnonymous);
    const submitterName = anonymous ? null : String(name || identity?.profile?.displayName || "").trim() || null;
    if (!anonymous && (!submitterName || submitterName.length < 2)) {
      return NextResponse.json({ error: "Please provide your name" }, { status: 400 });
    }
    const submission = {
      question_original: originalQuestion,
      question_original_exact: originalQuestion,

      // Language in which the user originally submitted the question
      language,

      // Available translated versions.
      question_en: questionEnglish,
      question_kn: questionKannada,

      // English version used by the existing workflow.
      translated_question_en: questionEnglish,

      isAnonymous: anonymous,
      userId: identity?.uid || null,
      email: contactEmail || null,
      phone: normalizedPhone,
      name: submitterName,

      status: "pending_review",
      workflowVersion: 2,
      answer_status: null,
      deliveryPreference: body.deliveryPreference === "email" && contactEmail ? "email" : "none",
      workflow_history: [],
      createdAt: FieldValue.serverTimestamp(),
      answeredAt: null,
      promoted_qna_id: null,
      email_sent: false,
      suggestedQnaIds,
    };
    const requestId = typeof body.requestId === "string" && body.requestId.length >= 16 ? body.requestId : randomUUID();
    const submissionRef = adminDB.collection("qna_submissions").doc(`aw_${stableId(requestId)}`);
    const forwarded = req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-forwarded-for") || "";
    const candidateIp = forwarded.split(",")[0].trim();
    const ip = isIP(candidateIp) ? candidateIp : "unknown";
    const rateRef = adminDB.collection("submission_rate_limits").doc(stableId(ip));
    const now = Date.now();
    const created = await adminDB.runTransaction(async (transaction) => {
      const existing = await transaction.get(submissionRef);
      if (existing.exists) return false;
      if (identity) {
        const profile = (await transaction.get(adminDB.collection("users").doc(identity.uid))).data();
        if (!profile) await assertAccountNotDeleted(identity.uid, (ref) => transaction.get(ref));
        assertActiveSession(profile, identity.authTime);
      }
      const rateSnapshot = await transaction.get(rateRef);
      const rate = rateSnapshot.data() || {};
      const windowStart = Number(rate.windowStart) || now;
      const withinWindow = now - windowStart < WINDOW_MS;
      const count = withinWindow ? Number(rate.count) || 0 : 0;
      if (count >= MAX_SUBMISSIONS) throw Object.assign(new Error("RATE_LIMIT"), { code: "QNA_RATE_LIMIT" });
      transaction.set(rateRef, { count: count + 1, windowStart: withinWindow ? windowStart : now, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      transaction.create(submissionRef, submission);
      transaction.create(submissionRef.collection("history").doc("submitted"), {
        event: "question_submitted", actorUid: identity?.uid || null,
        actorRole: identity?.roles?.[0] || "anonymous", createdAt: FieldValue.serverTimestamp(),
      });
      createQnaNotification(transaction, adminDB, qnaNotification({
        id: stableId(`qna:submitted:${submissionRef.id}`), type: "qna.review", questionId: submissionRef.id,
        audience: { kind: "roles", roles: ["admin", "superadmin"] }, actorUid: identity?.uid || null,
        variant: "question_submitted", expectedStatus: "pending_review",
      }));
      return true;
    });

    return NextResponse.json({ success: true, id: submissionRef.id, duplicate: !created });
  } catch (err) {
    if (err?.code === "QNA_RATE_LIMIT") return NextResponse.json({ error: "Too many submissions. Try again later." }, { status: 429 });
    if (err instanceof AuthorizationError) return authorizationErrorResponse(err);
    console.error("Submission error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
