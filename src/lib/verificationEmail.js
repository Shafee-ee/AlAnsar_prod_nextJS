import { getAuth } from "firebase-admin/auth";
import { Timestamp } from "firebase-admin/firestore";
import { adminDB } from "./firebaseAdmin";
import { sendVerificationEmail } from "./email";

export const VERIFICATION_COOLDOWN_SECONDS = 60;
const VERIFICATION_MAX_PER_HOUR = 5;
const HOUR_MS = 60 * 60 * 1000;

export function verificationOrigin() {
  const url = new URL(process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_BASE_URL || "");
  const emulator = /^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST || "");
  if (url.username || url.password || (url.protocol !== "https:" && !(emulator && url.protocol === "http:" && url.hostname === "127.0.0.1"))) {
    throw new Error("Email verification needs a trusted application origin");
  }
  return url.origin;
}

export async function reserveVerificationEmail(uid) {
  const ref = adminDB.collection("email_verification_limits").doc(uid);
  const now = Date.now();
  return adminDB.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const previous = snapshot.data() || {};
    const windowAt = now - (previous.windowAt || 0) < HOUR_MS ? previous.windowAt : now;
    const count = windowAt === previous.windowAt ? previous.count || 0 : 0;
    if (now - (previous.lastSentAt || 0) < VERIFICATION_COOLDOWN_SECONDS * 1000 || count >= VERIFICATION_MAX_PER_HOUR) {
      const cooldown = VERIFICATION_COOLDOWN_SECONDS * 1000 - (now - (previous.lastSentAt || 0));
      const window = windowAt + HOUR_MS - now;
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(Math.max(cooldown, count >= VERIFICATION_MAX_PER_HOUR ? window : 0) / 1000)) };
    }
    transaction.set(ref, { windowAt, count: count + 1, lastSentAt: now, expiresAt: Timestamp.fromMillis(windowAt + HOUR_MS) });
    return { allowed: true };
  });
}

export async function deliverVerificationEmail({ email, language = "en" }) {
  const link = await getAuth().generateEmailVerificationLink(email, {
    url: `${verificationOrigin()}/account-security`,
    handleCodeInApp: false,
  });
  await sendVerificationEmail({ email, link, language });
}
