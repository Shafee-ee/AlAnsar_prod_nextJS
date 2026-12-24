import { ROLE } from "@/lib/roles";
import { withDevotionalAdmin } from "@/lib/devotionalAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async () => Response.json({
  source: "ModatherAli/open-azkar",
  mode: "retired",
  replacement: "/api/admin/devotionals/master-import",
  message: "Open Azkar import has been replaced by the approved master devotional dataset workflow.",
}, { headers: { "Cache-Control": "private, no-store" } }));

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async () => Response.json({
  error: { code: "IMPORT_RETIRED", message: "Open Azkar import is retired. Use the Master dataset import after reviewing and approving its dry-run." },
}, { status: 410, headers: { "Cache-Control": "private, no-store" } }));
