import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { generateDevotionalPublicationRelease } from "@/lib/devotionalPublication";

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  if (body.acknowledgeRollback !== true) {
    return Response.json({ error: { code: "ROLLBACK_REBASE_REQUIRED", message: "Explicit rollback rebase acknowledgment is required." } }, {
      status: 409,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const result = await generateDevotionalPublicationRelease(undefined, {
    actor,
    operationId: body.operationId,
    acknowledgeRollback: true,
  });
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
});
