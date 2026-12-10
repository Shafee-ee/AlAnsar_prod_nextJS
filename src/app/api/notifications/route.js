import { adminDB } from "@/lib/firebaseAdmin";
import { AuthorizationError, authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { isContentId } from "@/lib/contentIdentifiers";
import { readNotificationInbox, markNotificationInboxRead, updateInboxNotice } from "@/lib/notificationInboxActions";
import { decodePersonalCursor } from "@/lib/personalPagination";

const json = (body, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});

function safeErrorDetails(error) {
  const message = typeof error?.message === "string"
    ? error.message.replace(/https?:\/\/\S+/gi, "[redacted-url]").slice(0, 500)
    : "Unknown notification inbox failure";
  return {
    name: typeof error?.name === "string" ? error.name : "Error",
    ...(typeof error?.code === "string" && { code: error.code }),
    message,
  };
}

function failure(error) {
  if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
  console.error("Notification inbox request failed", safeErrorDetails(error));
  return json({ error: "Notification inbox unavailable" }, 500);
}

export async function GET(request) {
  try {
    const identity = await authorizeRequest(request);
    if (!identity.profile) return json({ error: "Active profile required" }, 403);
    const params = new URL(request.url).searchParams;
    const filter = params.get("filter") ?? "all";
    const cursor = decodePersonalCursor(params.get("cursor"));
    if (!["all", "unread"].includes(filter) || (params.has("cursor") && !cursor)) return json({ error: "Invalid inbox query" }, 400);
    return json(await readNotificationInbox(adminDB, identity, {
      filter, cursor, language: params.get("lang"), countOnly: params.get("count") === "true",
    }));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request) {
  try {
    const identity = await authorizeRequest(request);
    if (!identity.profile) return json({ error: "Active profile required" }, 403);
    const body = await request.json().catch(() => null);
    if (body?.action === "mark-all-read") return json(await markNotificationInboxRead(adminDB, identity));
    if (!["mark-read", "open"].includes(body?.action) || !isContentId(body?.id)) return json({ error: "Invalid inbox action" }, 400);
    const result = await updateInboxNotice(adminDB, identity, body.id, { open: body.action === "open" });
    return result ? json(result) : json({ error: "Notification unavailable" }, 404);
  } catch (error) {
    return failure(error);
  }
}
