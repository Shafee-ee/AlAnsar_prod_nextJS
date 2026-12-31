import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { publishDevotionalEntryChange, retryPendingDevotionalRemoval } from "@/lib/devotionalPublication";

export const POST = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor, params }) => {
  const { contentId } = await params;
  const body = await readJson(request);
  const result = body.action === "retry_removal"
    ? await retryPendingDevotionalRemoval(undefined, contentId, { actor, operationId: body.operationId })
    : await publishDevotionalEntryChange(undefined, contentId, {
      actor,
      action: body.action,
      expectedContentRevision: body.expectedContentRevision,
      operationId: body.operationId,
    });
  if (result.state !== "active") {
    return Response.json({ error: {
      code: result.failureCode || "RELEASE_NOT_ACTIVE",
      message: result.failureMessage || "The lifecycle update was saved, but the public release was not activated. Retry the removal.",
      details: { ...(result.failureDetails || {}), retryable: true, releaseId: result.releaseId, state: result.state },
    } }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
  }
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
});
