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
import { verifyQnaSearchReceipt } from "@/lib/qnaSearchReceipt";

const MAX_QUESTION_LENGTH = 5000;
const WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_SUBMISSIONS = 3;
const IP_WINDOW_MS = 60 * 60 * 1000;
const MAX_IP_SUBMISSIONS = 20;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const rateLimitMessage = {
  en: "You have reached the limit of 3 question submissions in 24 hours. Please try again later.",
  kn: "24 ಗಂಟೆಗಳಲ್ಲಿ 3 ಪ್ರಶ್ನೆಗಳನ್ನು ಸಲ್ಲಿಸುವ ಮಿತಿಯನ್ನು ನೀವು ತಲುಪಿದ್ದೀರಿ. ದಯವಿಟ್ಟು ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
};

function stableId(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export async function POST(req) {
  let requestLanguage = "en";
  try {
    const body = await req.json();
    requestLanguage = languageFor(body);
    const { question, isAnonymous, email, countryCode, phone, name } = body;
    const trimmedQuestion = typeof question === "string" ? question.trim() : "";
    if (trimmedQuestion.length < 10 || trimmedQuestion.length > MAX_QUESTION_LENGTH) {
      return NextResponse.json(
        { error: trimmedQuestion.length > MAX_QUESTION_LENGTH ? "Question is too long" : "Question must be between 10 and 5000 characters" },
        { status: 400 },
      );
    }

    let identity;
    try { identity = await authorizeRequest(req); }
    catch (error) {
      if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
      throw error;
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
    const searchReceipt = verifyQnaSearchReceipt(body.searchReceipt, trimmedQuestion);
    if (!searchReceipt) {
      return NextResponse.json({ error: languageFor(body) === "kn" ? "ದಯವಿಟ್ಟು ಈ ಪ್ರಶ್ನೆಯನ್ನು ಮೊದಲು ಕೇಳಿ ನೋಡಿ ಹುಡುಕಾಟದಲ್ಲಿ ಪರಿಶೀಲಿಸಿ." : "Search the Q&A archive for this question before submitting it.", code: "search-required" }, { status: 428 });
    }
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
    const rates = adminDB.collection("submission_rate_limits");
    const ipRateRef = rates.doc(stableId(ip));
    const accountRateRef = rates.doc(`user_${stableId(identity.uid)}`);
    const now = Date.now();
    const created = await adminDB.runTransaction(async (transaction) => {
      const existing = await transaction.get(submissionRef);
      if (existing.exists) return false;
      const profileSnapshot = await transaction.get(adminDB.collection("users").doc(identity.uid));
      const profile = profileSnapshot.data();
      if (!profile) await assertAccountNotDeleted(identity.uid, (ref) => transaction.get(ref));
      assertActiveSession(profile, identity.authTime);

      const [accountRateSnapshot, ipRateSnapshot] = await Promise.all([
        transaction.get(accountRateRef),
        transaction.get(ipRateRef),
      ]);
      const accountRate = accountRateSnapshot.data() || {};
      const successfulAt = (Array.isArray(accountRate.successfulAt) ? accountRate.successfulAt : [])
        .filter((timestamp) => Number.isFinite(timestamp) && timestamp > now - WINDOW_MS);
      const usedSearchReceipts = (Array.isArray(accountRate.usedSearchReceipts) ? accountRate.usedSearchReceipts : [])
        .filter((entry) => entry && typeof entry.nonce === "string" && Number.isFinite(entry.expiresAt) && entry.expiresAt > now);
      if (usedSearchReceipts.some((entry) => entry.nonce === searchReceipt.nonce)) {
        throw Object.assign(new Error("SEARCH_RECEIPT_USED"), { code: "QNA_SEARCH_RECEIPT_USED" });
      }
      if (successfulAt.length >= MAX_SUBMISSIONS) {
        throw Object.assign(new Error("ACCOUNT_RATE_LIMIT"), { code: "QNA_ACCOUNT_RATE_LIMIT" });
      }

      const ipRate = ipRateSnapshot.data() || {};
      const ipWindowStart = Number(ipRate.windowStart) || now;
      const ipWithinWindow = now - ipWindowStart < IP_WINDOW_MS;
      const ipCount = ipWithinWindow ? Number(ipRate.count) || 0 : 0;
      if (ipCount >= MAX_IP_SUBMISSIONS) throw Object.assign(new Error("IP_RATE_LIMIT"), { code: "QNA_IP_RATE_LIMIT" });

      transaction.set(accountRateRef, {
        successfulAt: [...successfulAt, now],
        usedSearchReceipts: [...usedSearchReceipts, { nonce: searchReceipt.nonce, expiresAt: searchReceipt.expiresAt }],
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      transaction.set(ipRateRef, { count: ipCount + 1, windowStart: ipWithinWindow ? ipWindowStart : now, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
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
    if (err?.code === "QNA_ACCOUNT_RATE_LIMIT") {
      return NextResponse.json({ error: rateLimitMessage[requestLanguage], code: "submission-limit" }, { status: 429 });
    }
    if (err?.code === "QNA_IP_RATE_LIMIT") return NextResponse.json({ error: "Too many submissions. Try again later.", code: "rate-limited" }, { status: 429 });
    if (err?.code === "QNA_SEARCH_RECEIPT_USED") return NextResponse.json({ error: requestLanguage === "kn" ? "ಈ ಹುಡುಕಾಟವನ್ನು ಈಗಾಗಲೇ ಸಲ್ಲಿಕೆಗೆ ಬಳಸಲಾಗಿದೆ. ಮತ್ತೆ ಹುಡುಕಿ ಪ್ರಯತ್ನಿಸಿ." : "This search was already used for a submission. Search again before submitting.", code: "search-required" }, { status: 428 });
    if (err instanceof AuthorizationError) return authorizationErrorResponse(err);
    console.error("Submission error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

function languageFor(body) {
  return body?.lang === "kn" ? "kn" : "en";
}
