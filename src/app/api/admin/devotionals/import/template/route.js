import { ROLE } from "@/lib/roles";
import { withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { writeDevotionalTemplateBuffer } from "@/lib/devotionalWorkbook";

export const GET = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async () => new Response(
  await writeDevotionalTemplateBuffer(),
  {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="SC-002-devotional-content-template.xlsx"',
      "Cache-Control": "private, no-store",
    },
  },
));
