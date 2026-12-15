import { ROLE } from "@/lib/roles";
import { withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { initializeDevotionalCategories } from "@/lib/devotionalDatabase";

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async () =>
  Response.json(await initializeDevotionalCategories(), { headers: { "Cache-Control": "private, no-store" } }));
