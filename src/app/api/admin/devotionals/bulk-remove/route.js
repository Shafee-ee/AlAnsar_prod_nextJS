import { randomUUID } from "node:crypto";
import { getDevotionalEntry } from "@/lib/devotionalDatabase";
import { readAdminDevotional } from "@/lib/devotionalAdmin";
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
      const adminEntry = entry.status === "archived" ? await readAdminDevotional(undefined, item.contentId) : null;
      if (entry.status === "archived" && adminEntry?.publicationState !== "removal_pending") {
        results.push({ contentId: item.contentId, status: "already_archived", message: "Already archived and absent from the active release." });
        continue;
      }
      if (["published", "unpublished"].includes(entry.status) || adminEntry?.publicationState === "removal_pending") {
        const result = await publishDevotionalEntryChange(undefined, item.contentId, { actor, action: "archive", expectedContentRevision: item.expectedContentRevision, expectedCurrentStatus: entry.status, operationId: `bulk-${randomUUID()}` });
        results.push(result.state === "active"
          ? { contentId: item.contentId, status: "archived" }
          : { contentId: item.contentId, status: "failed", code: result.failureCode || "RELEASE_NOT_ACTIVE", message: result.failureMessage || "Release activation did not complete." });
      } else {
        await archiveDevotionalEntry(undefined, item.contentId, { actor, expectedContentRevision: item.expectedContentRevision });
        results.push({ contentId: item.contentId, status: "archived" });
      }
    } catch (error) { results.push({ contentId: item.contentId, status: "failed", code: error?.code || "REMOVAL_FAILED", message: error?.message || "Removal failed." }); }
  }
  return Response.json({ results, archived: results.filter((item) => item.status === "archived" || item.status === "already_archived").length, failed: results.filter((item) => item.status === "failed").length }, { headers: { "Cache-Control": "private, no-store" } });
});
