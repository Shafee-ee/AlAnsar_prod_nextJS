import { ROLE } from "@/lib/roles";
import { readJson, withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { readDevotionalBulkPublicationPreview, runDevotionalBulkPublicationStep } from "@/lib/devotionalBulkPublication";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async () =>
  Response.json(await readDevotionalBulkPublicationPreview(), { headers: { "Cache-Control": "private, no-store" } }));

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  const result = await runDevotionalBulkPublicationStep(undefined, { digest: body.digest, jobId: body.jobId, actor });
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
});
