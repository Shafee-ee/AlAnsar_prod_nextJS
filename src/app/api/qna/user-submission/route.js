import { NextResponse } from "next/server";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { adminDB } from "@/lib/firebaseAdmin";
import { FieldValue } from "firebase-admin/firestore";
import { geminiTranslate } from "@/lib/geminiTranslate";
import { authorizeRequest } from "@/lib/authorization";
import { getWorkflowAdminRecipients } from "@/lib/workflowNotifications";
import { createHash, randomUUID } from "node:crypto";

function stableId(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export async function POST(req) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown";

    const rateRef = adminDB.collection("submission_rate_limits").doc(ip);

    const rateDoc = await rateRef.get();

    const now = Date.now();
    const WINDOW_MS = 60 * 60 * 1000; // 1 hour
    const MAX_SUBMISSIONS = 20;

    if (rateDoc.exists) {
      const data = rateDoc.data();
      const windowStart = data.windowStart;
      const count = data.count;

      if (now - windowStart < WINDOW_MS) {
        if (count >= MAX_SUBMISSIONS) {
          return NextResponse.json(
            { error: "Too many submissions. Try again later." },
            { status: 429 },
          );
        }

        await rateRef.update({
          count: count + 1,
        });
      } else {
        await rateRef.set({
          count: 1,
          windowStart: now,
        });
      }
    } else {
      await rateRef.set({
        count: 1,
        windowStart: now,
      });
    }

    const body = await req.json();
    const { question, isAnonymous, email, countryCode, phone, name } = body;
    if (typeof question !== "string" || question.trim().length < 10) {
      return NextResponse.json(
        { error: "Question too short" },
        { status: 400 },
      );
    }

    let identity = null;
    const authorization = req.headers.get("authorization");
    if (authorization) {
      try { identity = await authorizeRequest(req); }
      catch (error) { return NextResponse.json({ error: error.message }, { status: error.status || 401 }); }
    }
    const contactEmail = email?.trim() || identity?.profile?.email || "";
    const contactPhone = phone || (!contactEmail ? identity?.profile?.phoneNumber : "") || "";
    if ((contactEmail && !/^\S+@\S+\.\S+$/.test(contactEmail)) || ((!contactEmail || !contactEmail.includes("@")) && String(contactPhone).trim().length < 7)) {
      return NextResponse.json({ error: "Please provide a valid email or phone number" }, { status: 400 });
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
    const trimmedQuestion = question.trim();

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

      isAnonymous: !!isAnonymous,
      userId: identity?.uid || null,
      email: contactEmail || null,
      phone: normalizedPhone,
      name: isAnonymous ? null : name?.trim() || identity?.profile?.displayName || null,

      status: "pending_review",
      workflowVersion: 2,
      answer_status: null,
      deliveryPreference: body.deliveryPreference === "email" && contactEmail ? "email" : "none",
      workflow_history: [],
      createdAt: FieldValue.serverTimestamp(),
      answeredAt: null,
      promoted_qna_id: null,
      email_sent: false,
    };
    const requestId = typeof body.requestId === "string" && body.requestId.length >= 16 ? body.requestId : randomUUID();
    const submissionRef = adminDB.collection("qna_submissions").doc(`aw_${stableId(requestId)}`);
    const adminUids = await getWorkflowAdminRecipients();
    const created = await adminDB.runTransaction(async (transaction) => {
      const existing = await transaction.get(submissionRef);
      if (existing.exists) return false;
      transaction.create(submissionRef, submission);
      transaction.create(submissionRef.collection("history").doc("submitted"), {
        event: "question_submitted", actorUid: identity?.uid || null,
        actorRole: identity?.roles?.[0] || "anonymous", createdAt: FieldValue.serverTimestamp(),
      });
      for (const uid of adminUids) {
        transaction.create(adminDB.collection("notifications").doc(stableId(`question_pending:${submissionRef.id}:${uid}`)), {
          recipientUid: uid, type: "question_pending", questionId: submissionRef.id,
          title: "New question awaiting review", body: originalQuestion.slice(0, 180),
          read: false, createdAt: FieldValue.serverTimestamp(),
        });
      }
      return true;
    });

    return NextResponse.json({ success: true, id: submissionRef.id, duplicate: !created });
  } catch (err) {
    console.error("Submission error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
