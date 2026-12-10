import { authorizeRequest, authorizationErrorResponse, AuthorizationError } from "@/lib/authorization";
import { adminDB } from "@/lib/firebaseAdmin";
import { HijriCalendarAdminError, listHijriCalendars, listHijriHistory, writeHijriCalendar } from "@/lib/hijriCalendarAdmin";
import { ISLAMIC_OCCASIONS } from "@/lib/islamicOccasions";
import { ROLE } from "@/lib/roles";

const noStore = { headers: { "Cache-Control": "no-store" } };

function errorResponse(error) {
  if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
  if (error instanceof HijriCalendarAdminError) {
    return Response.json({ error: error.message }, { ...noStore, status: error.status });
  }
  console.error("Hijri calendar admin request failed:", error);
  return Response.json({ error: "The calendar request failed. Please try again." }, { ...noStore, status: 500 });
}

export async function GET(request) {
  try {
    const { roles } = await authorizeRequest(request, { requiredRoles: ROLE.ADMIN });
    const params = new URL(request.url).searchParams;
    const data = params.has("history")
      ? await listHijriHistory(adminDB, params.get("history"), params.get("cursor"))
      : { ...(await listHijriCalendars(adminDB)), occasionRegistry: ISLAMIC_OCCASIONS, canConfigure: roles.includes(ROLE.SUPERADMIN) };
    return Response.json(data, noStore);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request) {
  try {
    const input = await request.json().catch(() => null);
    const action = input?.action;
    const { uid } = await authorizeRequest(request, {
      requiredRoles: action === "confirm" ? ROLE.ADMIN : ROLE.SUPERADMIN,
    });
    if (!["confirm", "configure", "correct", "map-city", "configure-occasion"].includes(action)) {
      throw new HijriCalendarAdminError("Invalid calendar action.");
    }
    return Response.json(await writeHijriCalendar(adminDB, input, uid), noStore);
  } catch (error) {
    return errorResponse(error);
  }
}
