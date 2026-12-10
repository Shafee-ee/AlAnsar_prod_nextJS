import { FieldValue } from "firebase-admin/firestore";
import { authorizeRequest, authorizationErrorResponse, AuthorizationError } from "@/lib/authorization";
import { adminDB } from "@/lib/firebaseAdmin";
import { makeNamazTemplate, readNamazWorkbook } from "@/lib/namazWorkbook";
import { LOCATION_ID, MAX_RADIUS_KM, NAMAZ_COLLECTION, parseTimetableSelection, readRamadanFajrRule, readTimetableSource, timetableDocumentId } from "@/lib/namazTimetable";
import { getPlace } from "@/lib/placeSearch";
import { ROLE } from "@/lib/roles";

function adminRoute(handler) {
  return async (request) => {
    try {
      await authorizeRequest(request, { requiredRoles: ROLE.ADMIN });
      return await handler(request, adminDB.collection(NAMAZ_COLLECTION));
    } catch (error) {
      if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
      console.error("Namaz timetable admin request failed:", error);
      return Response.json({ error: "The timetable request failed. Please try again." }, { status: 500 });
    }
  };
}

export const GET = adminRoute(async (request, collection) => {
  const params = new URL(request.url).searchParams;
  const selection = parseTimetableSelection(params.get("type"), params.get("year"));
  if (!selection) return invalidSelection();
  if (params.has("template")) {
    const filename = timetableDocumentId("namaz-timetable", selection.year) + ".xlsx";
    return new Response(await makeNamazTemplate(selection.year), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }
  if (params.has("locationId")) {
    const id = params.get("locationId");
    if (!LOCATION_ID.test(id)) return Response.json({ error: "Invalid location." }, { status: 400 });
    const snapshot = await collection.doc(timetableDocumentId(id, selection.year)).get();
    if (!snapshot.exists) return Response.json({ error: "Timetable not found." }, { status: 404 });
    const { ranges, sourceMetadata, ramadanFajr } = snapshot.data();
    return Response.json({ ranges, sourceMetadata, ramadanFajr }, { headers: { "Cache-Control": "no-store" } });
  }
  const snapshot = await collection.orderBy("location.city").get();
  return Response.json(snapshot.docs.map((doc) => {
    const { location, status, coverage, updatedAt, ranges, type = "recurring", year = null, sourceMetadata, ramadanFajr } = doc.data();
    return { location, status, coverage, type, year, sourceMetadata, ramadanFajr, updatedAt: updatedAt.toDate().toISOString(), rangeCount: ranges.length };
  }), { headers: { "Cache-Control": "no-store" } });
});

function invalidSelection() {
  return Response.json({ error: "Select a timetable type and enter a valid four-digit Gregorian year if needed." }, { status: 400 });
}

export const POST = adminRoute(async (request, collection) => {
  const length = Number(request.headers.get("content-length"));
  if (length > 550_000) return Response.json({ error: "The workbook must be smaller than 500 KB." }, { status: 413 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string" || !/\.xlsx$/i.test(file.name) || !file.size || file.size > 500_000) {
    return Response.json({ error: "Upload an .xlsx workbook smaller than 500 KB." }, { status: 400 });
  }
  const action = form.get("action");
  if (action !== "preview" && action !== "publish") return Response.json({ error: "Invalid action." }, { status: 400 });

  const selection = parseTimetableSelection(form.get("type"), form.get("year"));
  if (!selection) return invalidSelection();
  const { sourceMetadata, error } = readTimetableSource(form);
  if (error) return Response.json({ error }, { status: 400 });
  const rule = readRamadanFajrRule(form);
  if (rule.error) return Response.json({ error: rule.error }, { status: 400 });
  const parsed = await readNamazWorkbook(Buffer.from(await file.arrayBuffer()), selection.year);
  if (parsed.errors) return Response.json(parsed, { status: 422 });
  if (action === "preview") return Response.json(parsed);

  const locationId = form.get("locationId");
  if (typeof locationId !== "string" || !LOCATION_ID.test(locationId)) return Response.json({ error: "Select a location." }, { status: 400 });
  const radius = form.get("radiusKm");
  const radiusKm = typeof radius === "string" && radius.trim() ? Number(radius) : null;
  if (radiusKm !== null && (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > MAX_RADIUS_KM)) {
    return Response.json({ error: `Coverage radius must be greater than zero and at most ${MAX_RADIUS_KM} km.` }, { status: 400 });
  }
  const ref = collection.doc(timetableDocumentId(locationId, selection.year));
  // Resolve trusted metadata server-side so the document ID and city cannot diverge.
  const location = await getPlace(locationId);
  if (!location) return Response.json({ error: "The selected location could not be found." }, { status: 400 });

  await adminDB.runTransaction(async (transaction) => {
    const previous = (await transaction.get(ref)).data();
    const storedSource = sourceMetadata ?? previous?.sourceMetadata;
    const ramadanFajr = rule.ramadanFajr === undefined ? previous?.ramadanFajr : rule.ramadanFajr;
    transaction.set(ref, {
      ...selection,
      location,
      ranges: parsed.ranges,
      coverage: radiusKm === null ? null : { radiusKm },
      status: "published",
      ...(storedSource && Object.keys(storedSource).length > 0 && { sourceMetadata: storedSource }),
      ...(ramadanFajr && { ramadanFajr }),
      createdAt: previous?.createdAt ?? FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return Response.json({ success: true });
});

export const PATCH = adminRoute(async (request, collection) => {
  const { locationId, action, type, year } = await request.json().catch(() => ({})) || {};
  if (typeof locationId !== "string" || !LOCATION_ID.test(locationId) || !["unpublish", "republish", "delete"].includes(action)) {
    return Response.json({ error: "Invalid timetable action." }, { status: 400 });
  }
  const selection = parseTimetableSelection(type, year);
  if (!selection) return invalidSelection();
  const ref = collection.doc(timetableDocumentId(locationId, selection.year));
  const found = await adminDB.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return false;
    if (action === "delete") transaction.delete(ref);
    else transaction.update(ref, {
      status: action === "unpublish" ? "unpublished" : "published",
      updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  });
  return found ? Response.json({ success: true }) : Response.json({ error: "Timetable not found." }, { status: 404 });
});
