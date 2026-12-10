import { adminDB } from "@/lib/firebaseAdmin";
import { createRegionalPrayerResolver, regionalPrayerCache } from "@/lib/regionalPrayer/resolver";

const resolveRegionalPrayerTimes = createRegionalPrayerResolver({ cache: regionalPrayerCache(adminDB) });

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const location = Object.fromEntries(["state", "stateCode", "district", "locality", "districtAmbiguous"]
    .map((field) => [field, (params.get(field) || "").slice(0, 120)]));
  const value = await resolveRegionalPrayerTimes(params.get("countryCode"), params.get("date"), location);
  return Response.json(value, { headers: { "Cache-Control": "no-store" } });
}
