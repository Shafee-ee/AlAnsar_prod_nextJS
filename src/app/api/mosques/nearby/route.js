import { createHmac } from "node:crypto";
import { adminDB } from "../../../../lib/firebaseAdmin.js";
import {
  reserveMosqueRequest,
  searchMosquesWithProvider,
  validateMosqueSearchInput,
} from "../../../../lib/mosqueDiscovery.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store, private" } });
}

function clientAddress(request) {
  return request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
}

export async function POST(request) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return json({ error: "provider_unavailable" }, 503);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_request" }, 400); }
  const input = validateMosqueSearchInput(body);
  if (!input) return json({ error: "invalid_request" }, 400);

  const clientKey = createHmac("sha256", apiKey).update(clientAddress(request)).digest("hex");
  let reservation;
  try {
    reservation = await reserveMosqueRequest({ db: adminDB, clientKey });
  } catch {
    // Fail closed when the shared persistent quota cannot be checked.
    return json({ error: "provider_unavailable" }, 503);
  }
  if (!reservation.allowed) {
    return reservation.reason === "rate_limited"
      ? json({ error: "rate_limited", retryAfterMs: reservation.retryAfterMs }, 429)
      : json({ error: "monthly_limit" }, 429);
  }

  // A reserved request remains counted for provider failures and timeouts.
  const result = await searchMosquesWithProvider({ input, apiKey });
  if (!result.ok) return json({ error: result.error }, 503);
  return json({ mosques: result.mosques });
}
