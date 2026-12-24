import { randomUUID } from "node:crypto";
import { getDevotionalEntry } from "@/lib/devotionalDatabase";
import { archiveDevotionalEntry, publishDevotionalEntryChange } from "@/lib/devotionalPublication";
import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";

export const POST = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  if (!Array.isArray(body.entries) || body.entries.length < 1 || body.entries.length > 50
    || body.entries.some((entry) => typeof entry?.contentId !== "string" || typeof entry?.expectedContentRevision !== "string")
    || new Set(body.entries.map((entry) => entry.contentId)).size !== body.entries.length) {
    return Response.json({ error: { code: "INVALID_BULK_REMOVAL", message: "Select 1 to 50 unique entries with current revisions." } }, { status: 400 });
  }
  const results = [];
  for (const item of body.entries) {
    try {
      const entry = await getDevotionalEntry(undefined, item.contentId);
      if (entry.status === "archived") { results.push({ contentId: item.contentId, status: "already_archived" }); continue; }
      if (entry.status === "published" || entry.status === "unpublished") {
        const result = await publishDevotionalEntryChange(undefined, item.contentId, { actor, action: "archive", expectedContentRevision: item.expectedContentRevision, operationId: `bulk-${randomUUID()}` });
        results.push({ contentId: item.contentId, status: result.state === "active" ? "archived" : "failed" });
      } else {
        await archiveDevotionalEntry(undefined, item.contentId, { actor, expectedContentRevision: item.expectedContentRevision });
        results.push({ contentId: item.contentId, status: "archived" });
      }
    } catch (error) { results.push({ contentId: item.contentId, status: "failed", code: error?.code || "REMOVAL_FAILED" }); }
  }
  return Response.json({ results, archived: results.filter((item) => item.status === "archived" || item.status === "already_archived").length, failed: results.filter((item) => item.status === "failed").length }, { headers: { "Cache-Control": "private, no-store" } });
});
