import { after } from "next/server";
import { isValidEmail, normalizeEmail } from "@/lib/registrationFields";
import { getRequestIp } from "@/lib/registrationOtp";
import { deliverPasswordRecovery, RECOVERY_COOLDOWN_SECONDS, recoveryOrigin, reservePasswordRecovery } from "@/lib/passwordRecovery";
import { mobileReturnTo } from "../../../app/features/auth/mobileAuthNavigation.js";

const headers = { "Cache-Control": "private, no-store" };

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  if (!isValidEmail(email)) return Response.json({ code: "invalid-email" }, { status: 400, headers });
  try {
    const origin = recoveryOrigin();
    if (await reservePasswordRecovery(email, getRequestIp(request))) {
      after(() => deliverPasswordRecovery({
        email, origin, language: body.language === "kn" ? "kn" : "en",
        mobile: body.mobile === true, destination: mobileReturnTo(body.returnTo),
      }));
    }
    // Account lookup and delivery happen after the uniform response.
    return Response.json({ accepted: true, retryAfterSeconds: RECOVERY_COOLDOWN_SECONDS }, { status: 202, headers });
  } catch (error) {
    console.error("Password recovery request failed", { code: error.code });
    return Response.json({ code: "recovery-unavailable" }, { status: 503, headers });
  }
}
