import { adminDB } from "@/lib/firebaseAdmin";
import { authorizeRequest, authorizationErrorResponse, AuthorizationError } from "@/lib/authorization";
import { updatePushDevice } from "@/lib/nativePushDevices";

export async function POST(request) {
  const json = (body, status) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (process.env.NATIVE_PUSH_REGISTRATION_ENABLED !== "true") return json({ error: "Unavailable" }, 503);
  try {
    const input = await request.json().catch(() => null);
    const identity = input?.action !== "remove" && request.headers.has("Authorization")
      ? await authorizeRequest(request) : null;
    return await updatePushDevice(adminDB, request.headers.get("X-Push-Installation"), input, identity)
      ? json({ success: true }, 200) : json({ error: "Invalid installation update" }, 400);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      console.warn("Native push API request rejected", {
        reason: typeof error.code === "string" ? error.code : "authorization-failed",
        status: error.status,
      });
      return authorizationErrorResponse(error);
    }
    return json({ error: "Unavailable" }, 503);
  }
}
