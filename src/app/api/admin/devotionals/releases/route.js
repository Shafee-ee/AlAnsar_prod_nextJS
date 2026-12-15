import { ROLE } from "@/lib/roles";
import { listAdminReleases, readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { generateDevotionalPublicationRelease } from "@/lib/devotionalPublication";

export const GET = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async () =>
  Response.json(await listAdminReleases(), { headers: { "Cache-Control": "private, no-store" } }));

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  const result = await generateDevotionalPublicationRelease(undefined, {
    actor,
    operationId: body.operationId,
    acknowledgeRollback: body.acknowledgeRollback === true,
  });
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
});
