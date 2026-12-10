import { sendEmailToUser, sendQuestionStatusEmail } from "@/lib/email";
import { deliverQnaEmail } from "@/lib/qnaEmailDelivery";
import { notificationSchedulerRoute } from "@/lib/notificationSchedulerRoute";

export const POST = notificationSchedulerRoute({
  secret: "QNA_EMAIL_RETRY_SECRET",
  label: "Q&A email",
  async run() {
    const { adminDB } = await import("@/lib/firebaseAdmin");
    const now = Date.now();
    const [retry, processing] = await Promise.all([
      adminDB.collection("qna_email_deliveries").where("status", "==", "retry").limit(100).get(),
      adminDB.collection("qna_email_deliveries").where("status", "==", "processing").limit(100).get(),
    ]);
    const docs = [...retry.docs, ...processing.docs].filter((doc) => Number(doc.get("nextAttemptAt")) <= now);
    const results = await Promise.allSettled(docs.map(async (doc) => {
      const delivery = doc.data();
      const question = (await adminDB.collection("qna_submissions").doc(delivery.submissionId).get()).data();
      if (!question?.email) return "skipped";
      if (delivery.kind.startsWith("status:")) {
        const approved = delivery.kind === "status:approved";
        return deliverQnaEmail({ db: adminDB, submissionId: delivery.submissionId, kind: delivery.kind,
          send: ({ idempotencyKey }) => sendQuestionStatusEmail({ email: question.email,
            title: approved ? "Your question was approved" : "Your question was not accepted",
            message: approved ? "Your question has been approved and is being prepared for an answer." : question.rejectionReason || "Your question was not accepted.", idempotencyKey }) });
      }
      if (delivery.kind === "answer-published" && question.deliveryPreference === "email") {
        return deliverQnaEmail({ db: adminDB, submissionId: delivery.submissionId, kind: delivery.kind,
          send: ({ idempotencyKey }) => sendEmailToUser({ email: question.email,
            question: question.question_corrected_en || question.question_en || question.question_original,
            answer: question.answer_en || "", idempotencyKey }) });
      }
      return "skipped";
    }));
    return { processed: results.filter((result) => result.status === "fulfilled" && result.value !== "skipped").length,
      failures: results.filter((result) => result.status === "rejected").map(() => ({ code: "qna-email-retry" })) };
  },
});
