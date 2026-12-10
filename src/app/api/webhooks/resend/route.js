import { Resend } from "resend";
import { adminDB } from "@/lib/firebaseAdmin";
import { IMAM_NOTIFICATION_LIST } from "@/lib/legacyQnaEmail";
import { isAccountWorkflowSubmission } from "@/lib/qnaWorkflow";

const safeId = /^[a-zA-Z0-9_-]{1,160}$/;

function mailbox(value) {
  if (typeof value !== "string" || /[\r\n]/.test(value)) return null;
  const address = (value.match(/^[^<>]*<([^<>]+)>\s*$/)?.[1] ?? value).trim().toLowerCase();
  return /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(address) ? address : null;
}

function replyBody(email) {
  return (email.text || email.html || "")
    .replace(/\r\n/g, "\n")
    .split(/\s+On .*?wrote:/is)[0]
    .replace(/\n\s*(Thanks|Thank you)[,!]?\s*\n\s*Iqbal Ahmed Mueenuddin[\s\S]*$/i, "")
    .trim();
}

export async function POST(request) {
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  const apiKey = process.env.RESEND_API_KEY;
  if (!webhookSecret || !apiKey) return Response.json({ error: "Webhook is not configured" }, { status: 503 });

  const resend = new Resend(apiKey);
  let event;
  try {
    event = resend.webhooks.verify({
      payload: await request.text(),
      headers: {
        id: request.headers.get("svix-id") ?? "",
        timestamp: request.headers.get("svix-timestamp") ?? "",
        signature: request.headers.get("svix-signature") ?? "",
      },
      webhookSecret,
    });
  } catch {
    return Response.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  if (event?.type !== "email.received") return Response.json({ received: true });
  const emailId = event.data?.email_id;
  if (typeof emailId !== "string" || !safeId.test(emailId)) {
    return Response.json({ error: "Invalid email ID" }, { status: 400 });
  }

  try {
    const webhookRef = adminDB.collection("email_webhook_events").doc(emailId);
    if ((await webhookRef.get()).data()?.status === "processed") {
      return Response.json({ received: true, alreadyProcessed: true });
    }

    const { data: email, error } = await resend.emails.receiving.get(emailId);
    if (error || !email) return Response.json({ error: "Failed to retrieve received email" }, { status: 502 });
    const sender = mailbox(email.from);
    const allowed = (process.env.RESEND_LEGACY_QNA_SENDERS?.split(",") ?? IMAM_NOTIFICATION_LIST)
      .map(mailbox).filter(Boolean);
    if (!sender || !allowed.includes(sender)) {
      return Response.json({ error: "Sender is not authorized for legacy Q&A replies" }, { status: 403 });
    }

    const subject = email.subject || "";
    const submissionId = subject.match(/Al Ansar Weekly\s*\[([^\]]+)\]/i)?.[1];
    if (!submissionId || !safeId.test(submissionId)) {
      return Response.json({ received: true, processed: false, reason: "submission_id_not_found" });
    }
    const answer = replyBody(email);
    if (!answer) return Response.json({ received: true, processed: false, reason: "empty_reply" });

    const submission = adminDB.collection("qna_submissions").doc(submissionId);
    const response = submission.collection("responses").doc(emailId);
    const result = await adminDB.runTransaction(async (transaction) => {
      const [existingEvent, question, existingResponse] = await Promise.all([
        transaction.get(webhookRef), transaction.get(submission), transaction.get(response),
      ]);
      if (existingEvent.data()?.status === "processed") return { alreadyProcessed: true };
      if (!question.exists) return { processed: false, reason: "submission_not_found" };
      if (isAccountWorkflowSubmission(question.data())) {
        return { processed: false, reason: "account_workflow_submission" };
      }
      const now = new Date();
      if (!existingResponse.exists) {
        transaction.create(response, {
          responseId: emailId, answer, language: null, ustaadEmail: email.from, emailId, emailSubject: subject, receivedAt: now,
        });
        transaction.update(submission, { status: "answered_received", answeredAt: now });
      }
      transaction.set(webhookRef, {
        emailId, type: "email.received", status: "processed", submissionId, responseId: emailId, processedAt: now,
      });
      return existingResponse.exists ? { alreadyProcessed: true } : { processed: true };
    });

    if (result.reason === "submission_not_found") {
      return Response.json({ error: "Submission not found" }, { status: 404 });
    }
    return Response.json({ received: true, ...result });
  } catch (error) {
    console.error("Resend legacy Q&A processing failed", error?.code || error?.name);
    return Response.json({ error: "Webhook failed" }, { status: 500 });
  }
}
