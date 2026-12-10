import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";

const MAX_ATTEMPTS = 4;
const LEASE_MS = 90_000;

function deliveryId(submissionId, kind) {
  return createHash("sha256").update(`qna-email:${submissionId}:${kind}`).digest("hex");
}

export async function deliverQnaEmail({ db, submissionId, kind, send, now = Date.now }) {
  const ref = db.collection("qna_email_deliveries").doc(deliveryId(submissionId, kind));
  const claim = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const data = snapshot.data() || {};
    const at = now();
    if (data.status === "delivered" || data.attempts >= MAX_ATTEMPTS
      || (data.status === "processing" && Number(data.nextAttemptAt) > at)
      || (data.status === "retry" && Number(data.nextAttemptAt) > at)) return null;
    const attempts = (Number(data.attempts) || 0) + 1;
    transaction.set(ref, {
      submissionId, kind, status: "processing", attempts,
      startedAt: at, nextAttemptAt: at + LEASE_MS,
    }, { merge: true });
    return { attempts };
  });
  if (!claim) return "skipped";
  try {
    await send({ idempotencyKey: ref.id });
    await ref.set({ status: "delivered", deliveredAt: now(), nextAttemptAt: FieldValue.delete(), error: FieldValue.delete() }, { merge: true });
    return "delivered";
  } catch (error) {
    const retry = claim.attempts < MAX_ATTEMPTS;
    await ref.set({
      status: retry ? "retry" : "failed",
      nextAttemptAt: retry ? now() + Math.min(60_000 * 2 ** (claim.attempts - 1), 15 * 60_000) : FieldValue.delete(),
      error: String(error?.message || "Email delivery failed").slice(0, 240),
      failedAt: retry ? FieldValue.delete() : now(),
    }, { merge: true });
    return retry ? "retry" : "failed";
  }
}

export const QNA_EMAIL_MAX_ATTEMPTS = MAX_ATTEMPTS;
