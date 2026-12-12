import { adminDB } from "@/lib/firebaseAdmin";
import { PublicHijriRangeError, resolvePublicHijriRange } from "@/lib/publicHijriCalendar";

const noStore = { headers: { "Cache-Control": "no-store" } };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function integerParam(params, name) {
  const value = params.get(name);
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function errorResponse(error) {
  if (error instanceof PublicHijriRangeError) {
    return Response.json({ error: error.message, code: error.code }, { ...noStore, status: error.status });
  }
  if (error?.name === "HijriCalendarRangeError") {
    const status = ["INVALID_MODE", "INVALID_PERIOD", "INVALID_LIMIT", "INVALID_INPUT"].includes(error.code) ? 400
      : ["BEFORE_VERIFIED_ANCHOR", "FUTURE_RANGE_LIMIT"].includes(error.code) ? 422 : 503;
    return Response.json({ error: error.message, code: error.code }, { ...noStore, status });
  }
  console.error("Public Hijri calendar range request failed", error);
  return Response.json({ error: "The Hijri calendar range is temporarily unavailable.", code: "RANGE_UNAVAILABLE" }, { ...noStore, status: 503 });
}

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const cityId = params.get("cityId");
    const mode = params.get("mode");
    const year = integerParam(params, "year");
    const month = integerParam(params, "month");
    if (year === null || month === null) {
      return Response.json({ error: "year and month are required integers.", code: "INVALID_PERIOD" }, { ...noStore, status: 400 });
    }
    const range = await resolvePublicHijriRange(adminDB, { cityId, mode, year, month });
    return Response.json(range, noStore);
  } catch (error) {
    return errorResponse(error);
  }
}
