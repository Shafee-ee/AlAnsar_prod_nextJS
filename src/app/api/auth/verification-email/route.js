import { getAuth } from "firebase-admin/auth";
import { AuthorizationError, authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { deliverVerificationEmail, reserveVerificationEmail, VERIFICATION_COOLDOWN_SECONDS } from "@/lib/verificationEmail";

const headers = { "Cache-Control": "private, no-store" };

export async function POST(request) {
  try {
    const identity = await authorizeRequest(request);
    const firebaseUser = await getAuth().getUser(identity.uid);
    if (firebaseUser.disabled) return Response.json({ code: "account-unavailable" }, { status: 403, headers });
    if (!firebaseUser.email) return Response.json({ code: "email-unavailable" }, { status: 400, headers });
    if (firebaseUser.emailVerified) return Response.json({ sent: false, alreadyVerified: true }, { headers });

    const body = await request.json().catch(() => ({}));
    const language = body?.language === "kn" ? "kn" : "en";
    const reservation = await reserveVerificationEmail(identity.uid);
    if (!reservation.allowed) {
      return Response.json({ code: "verification-rate-limited", retryAfterSeconds: reservation.retryAfterSeconds }, { status: 429, headers: { ...headers, "Retry-After": String(reservation.retryAfterSeconds || VERIFICATION_COOLDOWN_SECONDS) } });
    }
    await deliverVerificationEmail({ email: firebaseUser.email, language });
    return Response.json({ sent: true }, { headers });
  } catch (error) {
    if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
    console.error("Verification email delivery failed", { code: error?.code || "unknown" });
    return Response.json({ code: "verification-email-failed" }, { status: 503, headers });
  }
}
