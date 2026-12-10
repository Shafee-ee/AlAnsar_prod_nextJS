import { randomBytes, randomInt } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { adminDB } from "@/lib/firebaseAdmin";
import { sendRegistrationOtpEmail } from "@/lib/email";
import {
  getRegistrationOtpSecret,
  getRequestIp,
  hashRegistrationCode,
  isValidEmail,
  keyedDigest,
  normalizeEmail,
  RegistrationConfigError,
} from "@/lib/registrationOtp";

export const runtime = "nodejs";

const OTP_LIFETIME_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const EMAIL_SEND_LIMIT = 5;
const IP_SEND_LIMIT = 20;

function currentCount(snapshot, now) {
  if (!snapshot.exists) return 0;
  const data = snapshot.data();
  return now - data.windowStartedAt >= RATE_WINDOW_MS ? 0 : data.count || 0;
}

async function invalidateChallenge(challengeId, emailDigest) {
  const challengeRef = adminDB.collection("registration_challenges").doc(challengeId);
  const pointerRef = adminDB.collection("registration_email_challenges").doc(emailDigest);

  await adminDB.runTransaction(async (transaction) => {
    const [challengeSnapshot, pointerSnapshot] = await Promise.all([
      transaction.get(challengeRef),
      transaction.get(pointerRef),
    ]);
    if (challengeSnapshot.exists) {
      transaction.update(challengeRef, { status: "failed", codeHash: null });
    }
    if (pointerSnapshot.data()?.challengeId === challengeId) {
      transaction.delete(pointerRef);
    }
  });
}

export async function POST(request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body?.email);
    if (!isValidEmail(email)) {
      return Response.json({ error: "Enter a valid email address." }, { status: 400 });
    }

    const secret = getRegistrationOtpSecret();
    const emailDigest = keyedDigest(secret, "email", email);
    const ipDigest = keyedDigest(secret, "ip", getRequestIp(request));
    const challengeId = randomBytes(24).toString("hex");
    const code = String(randomInt(100000, 1000000));
    const now = Date.now();

    const emailRateRef = adminDB.collection("registration_rate_limits").doc(`email_${emailDigest}`);
    const ipRateRef = adminDB.collection("registration_rate_limits").doc(`ip_${ipDigest}`);
    const pointerRef = adminDB.collection("registration_email_challenges").doc(emailDigest);
    const challengeRef = adminDB.collection("registration_challenges").doc(challengeId);

    const reservation = await adminDB.runTransaction(async (transaction) => {
      const [emailRate, ipRate] = await Promise.all([
        transaction.get(emailRateRef),
        transaction.get(ipRateRef),
      ]);

      const emailData = emailRate.exists ? emailRate.data() : {};
      const ipCount = currentCount(ipRate, now);
      const emailCount = currentCount(emailRate, now);

      if (emailData.lastSentAt && now - emailData.lastSentAt < RESEND_COOLDOWN_MS) {
        return {
          error: "Please wait before requesting another code.",
          retryAfterSeconds: Math.ceil((RESEND_COOLDOWN_MS - (now - emailData.lastSentAt)) / 1000),
        };
      }
      if (emailCount >= EMAIL_SEND_LIMIT) {
        return { error: "Too many codes requested for this email. Try again later." };
      }
      if (ipCount >= IP_SEND_LIMIT) {
        return { error: "Too many registration attempts. Try again later." };
      }

      const emailWindowStart = emailRate.exists && now - emailData.windowStartedAt < RATE_WINDOW_MS
        ? emailData.windowStartedAt
        : now;
      const ipData = ipRate.exists ? ipRate.data() : {};
      const ipWindowStart = ipRate.exists && now - ipData.windowStartedAt < RATE_WINDOW_MS
        ? ipData.windowStartedAt
        : now;

      transaction.set(emailRateRef, {
        count: emailCount + 1,
        windowStartedAt: emailWindowStart,
        lastSentAt: now,
      });
      transaction.set(ipRateRef, {
        count: ipCount + 1,
        windowStartedAt: ipWindowStart,
      });
      transaction.set(pointerRef, { challengeId, updatedAt: now });
      transaction.create(challengeRef, {
        email,
        emailDigest,
        codeHash: hashRegistrationCode(secret, challengeId, code),
        status: "pending",
        attempts: 0,
        createdAt: now,
        expiresAt: now + OTP_LIFETIME_MS,
      });

      return { ok: true };
    });

    if (!reservation.ok) {
      const retryAfter = reservation.retryAfterSeconds;
      return Response.json(
        { error: reservation.error, ...(retryAfter ? { retryAfterSeconds: retryAfter } : {}) },
        { status: 429 },
      );
    }

    try {
      await getAuth().getUserByEmail(email);
      await invalidateChallenge(challengeId, emailDigest);
      // Keep the initial registration response indistinguishable for existing
      // and new addresses. No OTP is sent for an existing account; completion
      // remains protected by the verified registration token and Auth create.
      return Response.json({
        challengeId,
        expiresInSeconds: OTP_LIFETIME_MS / 1000,
        resendAfterSeconds: RESEND_COOLDOWN_MS / 1000,
      }, { status: 202 });
    } catch (error) {
      if (error?.code !== "auth/user-not-found") {
        await invalidateChallenge(challengeId, emailDigest);
        throw error;
      }
    }

    let result;
    try {
      result = await sendRegistrationOtpEmail({ email, code });
    } catch {
      await invalidateChallenge(challengeId, emailDigest);
      return Response.json(
        { error: "We could not send the verification email. Please try again later." },
        { status: 502 },
      );
    }
    if (result?.error) {
      await invalidateChallenge(challengeId, emailDigest);
      return Response.json(
        { error: "We could not send the verification email. Please try again later." },
        { status: 502 },
      );
    }

    return Response.json(
      {
        challengeId,
        expiresInSeconds: OTP_LIFETIME_MS / 1000,
        resendAfterSeconds: RESEND_COOLDOWN_MS / 1000,
      },
      { status: 202 },
    );
  } catch (error) {
    if (error instanceof RegistrationConfigError) {
      return Response.json({ error: "Email verification is not configured." }, { status: 503 });
    }
    return Response.json({ error: "Unable to start email verification." }, { status: 500 });
  }
}
