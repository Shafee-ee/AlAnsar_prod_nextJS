import { ROLE } from "@/lib/roles";
import {
  readJson,
  withDevotionalAdmin,
} from "@/lib/devotionalAdmin";
import { rollbackDevotionalRelease } from "@/lib/devotionalPublication";

export const POST = withDevotionalAdmin(ROLE.SUPERADMIN, async (request, { actor, params }) => {
  const { releaseId } = await params;
  const body = await readJson(request);
  const result = await rollbackDevotionalRelease(undefined, releaseId, {
    actor,
    operationId: body.operationId,
    reason: body.reason,
  });
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
});
