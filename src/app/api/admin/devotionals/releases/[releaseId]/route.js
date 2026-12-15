import { ROLE } from "@/lib/roles";
import { readAdminRelease, withDevotionalAdmin } from "@/lib/devotionalAdmin";

export const GET = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (_request, { params }) =>
  Response.json(await readAdminRelease(undefined, (await params).releaseId), { headers: { "Cache-Control": "private, no-store" } }));
