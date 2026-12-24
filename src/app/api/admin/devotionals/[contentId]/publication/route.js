import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { publishDevotionalEntryChange } from "@/lib/devotionalPublication";

export const POST = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor, params }) => {
  const { contentId } = await params;
  const body = await readJson(request);
  const result = await publishDevotionalEntryChange(undefined, contentId, {
    actor,
    action: body.action,
    expectedContentRevision: body.expectedContentRevision,
    operationId: body.operationId,
  });
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
});
