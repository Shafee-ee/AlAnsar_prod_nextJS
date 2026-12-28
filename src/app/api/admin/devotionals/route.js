import { ROLE } from "@/lib/roles";
import {
  decodeCursor,
  encodeCursor,
  parsePageSize,
  readJson,
  listAdminDevotionals,
  withDevotionalAdmin,
} from "@/lib/devotionalAdmin";
import { createDevotionalDraft } from "@/lib/devotionalDatabase";

export const GET = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request) => {
  const params = new URL(request.url).searchParams;
  const result = await listAdminDevotionals(undefined, {
    categoryId: params.get("categoryId") || undefined,
    topicId: params.get("topicId") || undefined,
    status: params.get("status") || undefined,
    search: params.has("search") ? params.get("search") : undefined,
    pageSize: parsePageSize(params.get("pageSize")),
    startAfter: decodeCursor(params.get("cursor")),
  });
  return Response.json({ ...result, nextCursor: encodeCursor(result.nextCursor) }, {
    headers: { "Cache-Control": "private, no-store" },
  });
});

export const POST = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const body = await readJson(request);
  const sourceMetadata = body.sourceMetadata && typeof body.sourceMetadata === "object" ? body.sourceMetadata : null;
  if (sourceMetadata && (sourceMetadata.source !== "pdf-import"
    || typeof sourceMetadata.sourceId !== "string" || !/^pdf_[0-9a-f-]{36}$/i.test(sourceMetadata.sourceId)
    || sourceMetadata.sourcePdfPath !== `devotional-import-sources/${sourceMetadata.sourceId}/original.pdf`
    || !Number.isSafeInteger(sourceMetadata.sourcePage) || sourceMetadata.sourcePage < 1
    || typeof sourceMetadata.sourcePdfName !== "string" || sourceMetadata.sourcePdfName.length > 255
    || typeof sourceMetadata.itemId !== "string" || sourceMetadata.itemId.length > 100)) {
    return Response.json({ error: { code: "INVALID_SOURCE_METADATA", message: "The PDF source information is invalid." } }, { status: 400 });
  }
  const allowed = ["categoryId", "topicId", "topicLabelEn", "topicLabelKn", "headingEn", "headingKn", "textArabic", "moulidBlocks", "sourceReference", "displayOrder"];
  const input = Object.fromEntries(allowed
    .filter((field) => Object.prototype.hasOwnProperty.call(body, field))
    .map((field) => [field, body[field]]));
  const result = await createDevotionalDraft(undefined, input, actor, { requestedContentId: body.contentId || null, sourceMetadata });
  return Response.json(result, { status: 201, headers: { "Cache-Control": "private, no-store" } });
});
