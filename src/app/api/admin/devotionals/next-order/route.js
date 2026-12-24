import { ROLE } from "@/lib/roles";
import { withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { suggestNextDevotionalDisplayOrder } from "@/lib/devotionalDatabase";

export const GET = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request) => {
  const categoryId = new URL(request.url).searchParams.get("categoryId");
  const displayOrder = await suggestNextDevotionalDisplayOrder(undefined, categoryId);
  return Response.json({ displayOrder }, { headers: { "Cache-Control": "private, no-store" } });
});
