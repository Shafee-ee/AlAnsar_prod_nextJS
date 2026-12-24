import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";
import {
  archiveDevotionalEntry,
  publishDevotionalRevision,
  restoreArchivedDevotionalEntry,
  unpublishDevotionalEntry,
} from "@/lib/devotionalPublication";

const actions = {
  publish: publishDevotionalRevision,
  unpublish: unpublishDevotionalEntry,
  archive: archiveDevotionalEntry,
  restore: restoreArchivedDevotionalEntry,
};

export const POST = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor, params }) => {
  const { contentId } = await params;
  const body = await readJson(request);
  if (typeof body.action !== "string" || !actions[body.action]) {
    return Response.json({ error: { code: "INVALID_ACTION", message: "A valid lifecycle action is required." } }, {
      status: 400,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const result = await actions[body.action](undefined, contentId, {
    actor,
    expectedContentRevision: body.expectedContentRevision,
  });
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
});
