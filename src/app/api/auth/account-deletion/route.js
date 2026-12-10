import { isAccountDeletionEnabled } from "@/lib/accountDeletionAvailability";
import { AuthorizationError, authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { requestAccountDeletion, runPendingAccountDeletion } from "@/lib/accountDeletion";

const headers = { "Cache-Control": "private, no-store" };

export async function POST(request) {
  if (!isAccountDeletionEnabled()) return Response.json({ code: "deletion-unavailable" }, { status: 404, headers });
  try {
    const identity = await authorizeRequest(request);
    const body = await request.json().catch(() => null);
    if (!body || Object.keys(body).length !== 1 || body.confirm !== "DELETE") {
      return Response.json({ code: "confirmation-required" }, { status: 400, headers });
    }
    await requestAccountDeletion(identity);
    try {
      await runPendingAccountDeletion(identity.uid);
      return Response.json({ state: "complete" }, { headers });
    } catch (error) {
      console.error("Account deletion pending", { code: error.code });
      return Response.json({ state: "pending" }, { status: 202, headers });
    }
  } catch (error) {
    if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
    console.error("Account deletion request failed", { code: error.code });
    return Response.json({ code: "deletion-failed" }, { status: 500, headers });
  }
}
