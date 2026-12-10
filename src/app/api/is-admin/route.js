import { AuthorizationError, authorizeRequest } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";

async function checkAdmin(request) {
  try {
    await authorizeRequest(request, { requiredRoles: ROLE.ADMIN });
    return Response.json({ isAdmin: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (!(error instanceof AuthorizationError)) console.error("Admin access check failed", error);
    return Response.json({ isAdmin: false }, { headers: { "Cache-Control": "private, no-store" } });
  }
}

export const GET = checkAdmin;
export const POST = checkAdmin;
