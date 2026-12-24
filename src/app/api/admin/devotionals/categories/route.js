import { ROLE } from "@/lib/roles";
import { withDevotionalAdmin, readAdminCategories } from "@/lib/devotionalAdmin";

export const GET = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async () =>
  Response.json(await readAdminCategories(), { headers: { "Cache-Control": "private, no-store" } }));
