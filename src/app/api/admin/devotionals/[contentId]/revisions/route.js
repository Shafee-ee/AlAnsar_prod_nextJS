import { ROLE } from "@/lib/roles";
import { decodeCursor, encodeCursor, parsePageSize, withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { listDevotionalRevisions } from "@/lib/devotionalDatabase";

export const GET = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { params }) => {
  const { contentId } = await params;
  const query = new URL(request.url).searchParams;
  const cursor = decodeCursor(query.get("cursor"));
  const result = await listDevotionalRevisions(undefined, contentId, {
    pageSize: parsePageSize(query.get("pageSize")),
    startAfter: cursor?.revisionId,
  });
  return Response.json({ ...result, nextCursor: encodeCursor(result.nextCursor ? { revisionId: result.nextCursor } : null) }, {
    headers: { "Cache-Control": "private, no-store" },
  });
});
