import { adminDB } from "@/lib/firebaseAdmin";
import { authorizeRequest, AuthorizationError, authorizationErrorResponse } from "@/lib/authorization";
import { updateInboxPreferences } from "@/lib/notificationInboxActions";

async function preferences(request, update) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const identity = await authorizeRequest(request);
    const value = await updateInboxPreferences(adminDB, identity, update);
    if (!value) return Response.json({ error: "Invalid notification preference" }, { status: 400, headers });
    return Response.json({ preferences: value }, { headers });
  } catch (error) {
    if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
    console.error("Notification preference request failed");
    return Response.json({ error: "Notification preferences unavailable" }, { status: 500, headers });
  }
}

export const GET = (request) => preferences(request);

export async function PATCH(request) {
  const body = await request.json().catch(() => null);
  const update = { category: body?.category, enabled: body?.enabled };
  return preferences(request, update);
}
