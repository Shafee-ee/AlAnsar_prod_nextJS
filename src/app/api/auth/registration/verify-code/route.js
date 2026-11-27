import { timingSafeEqual } from "node:crypto";
import { adminDB } from "@/lib/firebaseAdmin";
import {
  createRegistrationToken,
  getRegistrationOtpSecret,
  hashRegistrationCode,
  RegistrationConfigError,
} from "@/lib/registrationOtp";

export const runtime = "nodejs";

const MAX_ATTEMPTS = 5;
const REGISTRATION_SESSION_MS = 15 * 60 * 1000;

function hashesMatch(expected, actual) {
  if (typeof expected !== "string" || typeof actual !== "string") return false;
  const expectedBuffer = Buffer.from(expected, "hex");
  const actualBuffer = Buffer.from(actual, "hex");
  return expectedBuffer.length === actualBuffer.length
    && timingSafeEqual(expectedBuffer, actualBuffer);
}

export async function POST(request) {
  try {
    const body = await request.json();
    const challengeId = body?.challengeId;
    const code = typeof body?.code === "string" ? body.code.trim() : "";

    if (!/^[a-f0-9]{48}$/.test(challengeId || "") || !/^\d{6}$/.test(code)) {
      return Response.json({ error: "Enter the six-digit code from the email." }, { status: 400 });
    }

    const secret = getRegistrationOtpSecret();
    const challengeRef = adminDB.collection("registration_challenges").doc(challengeId);
    const now = Date.now();

    const outcome = await adminDB.runTransaction(async (transaction) => {
      const challengeSnapshot = await transaction.get(challengeRef);
      if (!challengeSnapshot.exists) return { state: "missing" };

      const challenge = challengeSnapshot.data();
      const pointerRef = adminDB.collection("registration_email_challenges").doc(challenge.emailDigest);
      const pointerSnapshot = await transaction.get(pointerRef);

      if (pointerSnapshot.data()?.challengeId !== challengeId) {
        transaction.update(challengeRef, { status: "superseded", codeHash: null });
        return { state: "superseded" };
      }
      if (challenge.status === "verified") return { state: "already-verified" };
      if (challenge.status !== "pending") return { state: challenge.status || "invalid" };
      if (challenge.expiresAt <= now) {
        transaction.update(challengeRef, { status: "expired", codeHash: null });
        return { state: "expired" };
      }
      if ((challenge.attempts || 0) >= MAX_ATTEMPTS) {
        transaction.update(challengeRef, { status: "locked", codeHash: null });
        return { state: "locked" };
      }

      const submittedHash = hashRegistrationCode(secret, challengeId, code);
      if (!hashesMatch(challenge.codeHash, submittedHash)) {
        const attempts = (challenge.attempts || 0) + 1;
        transaction.update(challengeRef, {
          attempts,
          ...(attempts >= MAX_ATTEMPTS ? { status: "locked", codeHash: null } : {}),
        });
        return { state: attempts >= MAX_ATTEMPTS ? "locked" : "incorrect" };
      }

      const registrationExpiresAt = now + REGISTRATION_SESSION_MS;
      transaction.update(challengeRef, {
        status: "verified",
        codeHash: null,
        verifiedAt: now,
        registrationExpiresAt,
      });
      return {
        state: "verified",
        email: challenge.email,
        registrationExpiresAt,
      };
    });

    if (outcome.state === "verified") {
      const registrationToken = createRegistrationToken(secret, {
        challengeId,
        email: outcome.email,
        expiresAt: outcome.registrationExpiresAt,
      });
      return Response.json({ registrationToken });
    }
    if (outcome.state === "incorrect") {
      return Response.json({ error: "That code is incorrect. Try again." }, { status: 400 });
    }
    if (outcome.state === "expired") {
      return Response.json({ error: "That code has expired. Request a new code." }, { status: 410 });
    }
    if (outcome.state === "locked") {
      return Response.json({ error: "Too many incorrect attempts. Request a new code." }, { status: 429 });
    }
    if (outcome.state === "already-verified") {
      return Response.json({ error: "This code was already used. Continue registration or request a new code." }, { status: 409 });
    }
    if (outcome.state === "missing" || outcome.state === "superseded" || outcome.state === "failed") {
      return Response.json({ error: "This verification request is no longer valid. Request a new code." }, { status: 410 });
    }
    return Response.json({ error: "This verification request is no longer valid. Request a new code." }, { status: 410 });
  } catch (error) {
    if (error instanceof RegistrationConfigError) {
      return Response.json({ error: "Email verification is not configured." }, { status: 503 });
    }
    return Response.json({ error: "Unable to verify the code." }, { status: 500 });
  }
}
