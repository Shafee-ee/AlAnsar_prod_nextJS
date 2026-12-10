import { getAuth } from "firebase-admin/auth";
import { Timestamp } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { getRegistrationOtpSecret, keyedDigest } from "./registrationOtp.js";
import { sendPasswordRecoveryEmail } from "./email.js";

export const RECOVERY_COOLDOWN_SECONDS = 60;
const hour = 60 * 60 * 1000;

export function recoveryOrigin() {
  const url = new URL(process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_BASE_URL || "");
  const emulator = /^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST || "");
  if (url.username || url.password || (url.protocol !== "https:" && !(emulator && url.protocol === "http:" && url.hostname === "127.0.0.1"))) {
    throw new Error("Password recovery needs a trusted application origin");
  }
  return url.origin;
}

export async function reservePasswordRecovery(email, ip) {
  const secret = getRegistrationOtpSecret();
  const collection = adminDB.collection("password_recovery_limits");
  const address = collection.doc(keyedDigest(secret, "password-reset-email", email));
  const network = collection.doc(keyedDigest(secret, "password-reset-ip", ip));
  const now = Date.now();
  const freshWindow = ({ windowAt = 0, count = 0 } = {}) => now - windowAt < hour
    ? { windowAt, count } : { windowAt: now, count: 0 };
  return adminDB.runTransaction(async (transaction) => {
    const [addressState, networkState] = await transaction.getAll(address, network);
    const byAddress = freshWindow(addressState.data());
    const byNetwork = freshWindow(networkState.data());
    if (now - (addressState.get("lastSentAt") || 0) < RECOVERY_COOLDOWN_SECONDS * 1000
      || byAddress.count >= 5 || byNetwork.count >= 20) return false;

    transaction.set(address, { ...byAddress, count: byAddress.count + 1, lastSentAt: now, expiresAt: Timestamp.fromMillis(byAddress.windowAt + hour) });
    transaction.set(network, { ...byNetwork, count: byNetwork.count + 1, expiresAt: Timestamp.fromMillis(byNetwork.windowAt + hour) });
    return true;
  });
}

export async function deliverPasswordRecovery({ email, origin, language, mobile, destination }) {
  try {
    const auth = getAuth();
    const user = await auth.getUserByEmail(email);
    if (user.disabled) return;
    const profile = (await adminDB.collection("users").doc(user.uid).get()).data();
    if (profile && (profile.status !== "active" || profile.accountDeletionPending)) return;
    const action = new URL(await auth.generatePasswordResetLink(email));
    const code = action.searchParams.get("oobCode");
    if (!code) throw new Error("Firebase returned no password-reset action code");
    const link = new URL(mobile ? "/app/reset-password" : "/reset-password", origin);
    link.searchParams.set("lang", language);
    if (mobile) link.searchParams.set("returnTo", destination);
    link.hash = new URLSearchParams({ code }).toString();
    await sendPasswordRecoveryEmail({ email, link: link.href, language });
  } catch (error) {
    if (error.code !== "auth/user-not-found") console.error("Password recovery delivery failed", { code: error.code });
  }
}
