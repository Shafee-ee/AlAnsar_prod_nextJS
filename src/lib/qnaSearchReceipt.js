import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { getRegistrationOtpSecret } from "./registrationOtp.js";

const RECEIPT_TTL_MS = 30 * 60 * 1000;
const SIGNING_PURPOSE = "qna-search-receipt:v1:";

function normalizeQuery(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[“”‘’]/g, "")
    .replace(/[.,!?;:]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function qnaSearchQueryHash(query) {
  return createHash("sha256").update(normalizeQuery(query)).digest("hex");
}

export function createQnaSearchReceipt(query, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({
    nonce: randomUUID(),
    queryHash: qnaSearchQueryHash(query),
    expiresAt: now + RECEIPT_TTL_MS,
  })).toString("base64url");
  const signature = createHmac("sha256", getRegistrationOtpSecret()).update(`${SIGNING_PURPOSE}${payload}`).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyQnaSearchReceipt(receipt, query, now = Date.now()) {
  if (typeof receipt !== "string") return null;
  const [payload, signature, extra] = receipt.split(".");
  if (!payload || !signature || extra) return null;

  let supplied;
  let decoded;
  try {
    const expected = createHmac("sha256", getRegistrationOtpSecret()).update(`${SIGNING_PURPOSE}${payload}`).digest();
    supplied = Buffer.from(signature, "base64url");
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
    decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (typeof decoded.nonce !== "string" || decoded.nonce.length > 64
    || !Number.isSafeInteger(decoded.expiresAt) || decoded.expiresAt <= now
    || decoded.queryHash !== qnaSearchQueryHash(query)) return null;
  return { nonce: decoded.nonce, expiresAt: decoded.expiresAt };
}
