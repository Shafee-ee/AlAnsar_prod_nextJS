import { ROLE } from "@/lib/roles";
import { withDevotionalAdmin } from "@/lib/devotionalAdmin";
import { DevotionalDatabaseError } from "@/lib/devotionalDatabase";
import { commitDevotionalImport, previewDevotionalImport } from "@/lib/devotionalImporter";

const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

async function workbookFromForm(request) {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_IMPORT_BYTES + 100_000) {
    throw new DevotionalDatabaseError("The workbook must be 10 MB or smaller", 413, "IMPORT_TOO_LARGE");
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string" || !/\.xlsx$/i.test(file.name || "") || !file.size) {
    throw new DevotionalDatabaseError("Upload a non-empty .xlsx workbook", 400, "IMPORT_FILE_REQUIRED");
  }
  if (file.size > MAX_IMPORT_BYTES) {
    throw new DevotionalDatabaseError("The workbook must be 10 MB or smaller", 413, "IMPORT_TOO_LARGE");
  }
  return { form, buffer: Buffer.from(await file.arrayBuffer()) };
}

export const POST = withDevotionalAdmin([ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const { form, buffer } = await workbookFromForm(request);
  const action = form.get("action");
  if (action === "preview") {
    return Response.json(await previewDevotionalImport(buffer), { headers: { "Cache-Control": "private, no-store" } });
  }
  if (action !== "commit") throw new DevotionalDatabaseError("Invalid import action", 400, "IMPORT_ACTION_REQUIRED");
  const parseArray = (field) => {
    try {
      const value = JSON.parse(String(form.get(field) || "[]"));
      if (!Array.isArray(value)) throw new Error("array");
      return value.map(Number).filter(Number.isSafeInteger);
    } catch {
      throw new DevotionalDatabaseError(`Invalid ${field}`, 400, "IMPORT_SELECTION_INVALID");
    }
  };
  const importId = String(form.get("importId") || "");
  const result = await commitDevotionalImport(buffer, {
    importId,
    selectedRows: parseArray("selectedRows"),
    allowPotentialRows: parseArray("allowPotentialRows"),
    actor,
  });
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
});
