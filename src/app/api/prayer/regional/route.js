import { adminDB } from "@/lib/firebaseAdmin";
import { createRegionalPrayerResolver } from "@/lib/regionalPrayer/resolver";

const collection = adminDB.collection("regional_prayer_cache");
const resolveRegionalPrayerTimes = createRegionalPrayerResolver({
  cache: {
    async read(key) { return (await collection.doc(key).get()).data(); },
    merge(key, changes) { return collection.doc(key).set(changes, { merge: true }); },
  },
});

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const location = Object.fromEntries(["state", "stateCode", "district", "locality", "districtAmbiguous"]
    .map((field) => [field, (params.get(field) || "").slice(0, 120)]));
  const value = await resolveRegionalPrayerTimes(params.get("countryCode"), params.get("date"), location);
  return Response.json(value, { headers: { "Cache-Control": "no-store" } });
}
