import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { permanentlyDeleteDevotionalEntry } from "@/lib/devotionalPermanentDeletion";

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  if (!Array.isArray(body.contentIds) || body.contentIds.length < 1 || body.contentIds.length > 50
    || body.contentIds.some((id) => typeof id !== "string") || new Set(body.contentIds).size !== body.contentIds.length) {
    return Response.json({ error: { code: "INVALID_CONTENT_IDS", message: "Provide between one and 50 unique devotional IDs." } }, {
      status: 400,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const results = [];
  for (const contentId of body.contentIds) {
    try {
      results.push(await permanentlyDeleteDevotionalEntry(undefined, contentId, actor));
    } catch (error) {
      results.push({ contentId, deleted: false, code: error.code || "DELETE_FAILED", message: error.message || "Deletion failed." });
    }
  }
  const deleted = results.filter((item) => item.deleted).length;
  return Response.json({ deleted, failed: results.length - deleted, results }, {
    status: deleted === results.length ? 200 : deleted ? 207 : 409,
    headers: { "Cache-Control": "private, no-store" },
  });
});
