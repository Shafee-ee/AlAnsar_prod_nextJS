import { ROLE } from "@/lib/roles";
import { readAdminDevotional, readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { updateDevotionalEntry } from "@/lib/devotionalDatabase";

export const GET = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (_request, { params }) => {
  const { contentId } = await params;
  return Response.json(await readAdminDevotional(undefined, contentId), { headers: { "Cache-Control": "private, no-store" } });
});

export const PATCH = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor, params }) => {
  const { contentId } = await params;
  const body = await readJson(request);
  const { expectedContentRevision, ...changes } = body;
  const result = await updateDevotionalEntry(undefined, contentId, changes, {
    actor,
    expectedContentRevision,
  });
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
});
