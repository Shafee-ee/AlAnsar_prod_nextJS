import { createHmac, timingSafeEqual } from "node:crypto";

export class RegistrationConfigError extends Error {
  constructor() {
    super("Registration OTP secret is not configured");
    this.name = "RegistrationConfigError";
  }
}

export function getRegistrationOtpSecret() {
  const secret = process.env.REGISTRATION_OTP_SECRET;
  if (!secret || secret.length < 32) throw new RegistrationConfigError();
  return secret;
}

export function keyedDigest(secret, purpose, value) {
  return createHmac("sha256", secret)
    .update(`${purpose}:${value}`)
    .digest("hex");
}

export function hashRegistrationCode(secret, challengeId, code) {
  return keyedDigest(secret, "registration-otp", `${challengeId}:${code}`);
}

export function createRegistrationToken(secret, { challengeId, email, expiresAt }) {
  const payload = Buffer.from(
    JSON.stringify({ challengeId, email, expiresAt }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyRegistrationToken(secret, token) {
  if (typeof token !== "string") return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;

  const expected = createHmac("sha256", secret).update(payload).digest();
  let supplied;
  try {
    supplied = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof decoded.challengeId !== "string" ||
      typeof decoded.email !== "string" ||
      !Number.isSafeInteger(decoded.expiresAt) ||
      decoded.expiresAt <= Date.now()
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function normalizeEmail(value) {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase();
}

export function isValidEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function getRequestIp(request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  return forwarded || realIp || "unknown";
}
