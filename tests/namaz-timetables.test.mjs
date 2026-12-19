import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import test from "node:test";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { makeNamazTemplate, readNamazWorkbook } from "../src/lib/namazWorkbook.js";
import { dateInTimeZone, fetchPrayerTimes, getUpcomingPrayer, prayerCacheKey, shiftDate } from "../src/app/app/features/prayer/prayerLogic.js";

const location = {
  id: "geonames-123", city: "Example City", state: "Example State", country: "Example Country",
  latitude: 12, longitude: 74, timeZone: "Asia/Kolkata", source: "manual",
};
const date = "2032-02-29";
const testState = Symbol.for("namaz-route-test");

async function workbookWithTimes(edit = () => {}, year = null) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await makeNamazTemplate(year));
  const sheet = workbook.worksheets[0];
  for (let row = 2; row <= 13; row++) {
    const times = ["05:30", 6.5 / 24, "12:30", "15:45", null, "18:20", "20:00", "20:20"];
    times.forEach((time, index) => { sheet.getCell(row, index + 4).value = time; });
  }
  edit(sheet, workbook);
  return workbook.xlsx.writeBuffer();
}

test("year-specific templates require the Gregorian year's exact dates", async () => {
  const count = (result) => result.ranges.reduce((total, row) => total + row.toDay - row.fromDay + 1, 0);
  const common = await workbookWithTimes(undefined, 2026);
  const leap = await workbookWithTimes(undefined, 2028);
  assert.equal(count(await readNamazWorkbook(common, 2026)), 365);
  assert.equal(count(await readNamazWorkbook(leap, 2028)), 366);
  assert.equal(count(await readNamazWorkbook(leap, 2000)), 366);
  assert.match((await readNamazWorkbook(leap, 2100)).errors.join(), /Row 3: Enter a valid inclusive day range/);
  assert.match((await readNamazWorkbook(common, 2028)).errors.join(), /month 2, day\(s\) 29/);
  assert.match((await readNamazWorkbook(common)).errors.join(), /month 2, day\(s\) 29/);
});

test("template imports Excel time cells, HH:mm text, individual days and February 29", async () => {
  const result = await readNamazWorkbook(await workbookWithTimes((sheet) => {
    const feb = sheet.getRow(3);
    feb.getCell(3).value = 28;
    sheet.addRow([2, 29, 29, ...feb.values.slice(4)]);
  }));
  assert.equal(result.errors, undefined);
  const leapDay = result.ranges.find((range) => range.month === 2 && range.fromDay === 29);
  assert.equal(leapDay.timings.Sunrise, "06:30");
  assert.equal(leapDay.timings.IshaHanafi, "20:20");
  assert.equal(leapDay.timings.AsrHanafi, undefined);
  const alternateEpoch = await readNamazWorkbook(await workbookWithTimes((sheet, workbook) => {
    workbook.properties.date1904 = true;
    sheet.getCell("E3").value = 0;
  }));
  assert.equal(alternateEpoch.ranges[1].timings.Sunrise, "00:00");
});

test("external workbook namespace prefixes preserve values and validation", async () => {
  async function withPrefixes(buffer) {
    const zip = await JSZip.loadAsync(buffer);
    for (const name of ["xl/workbook.xml", "xl/styles.xml", "xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"]) {
      const xml = await zip.file(name).async("string");
      zip.file(name, xml.replace(/<(\/?)([a-z][a-zA-Z0-9]*)(?=[\s/>])/g, "<$1ss:$2")
        .replace('xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"',
          'xmlns:ss="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'));
    }
    return zip.generateAsync({ type: "nodebuffer" });
  }
  const valid = await workbookWithTimes();
  const external = await withPrefixes(valid);
  assert.deepEqual(await readNamazWorkbook(external), await readNamazWorkbook(valid));

  const invalid = await workbookWithTimes((sheet) => { sheet.getCell("D3").value = "25:30"; });
  assert.deepEqual(await readNamazWorkbook(await withPrefixes(invalid)), {
    errors: ["Row 3: Fajr must be a 24-hour HH:mm time."],
  });
});

test("external worksheet comment paths preserve timetable values", async () => {
  const valid = await workbookWithTimes((sheet) => { sheet.getCell("A1").note = "Source annotation"; });
  const zip = await JSZip.loadAsync(valid);
  const relocations = {
    "xl/comments1.xml": "xl/comments/comment1.xml",
    "xl/drawings/vmlDrawing1.vml": "xl/drawings/commentsDrawing1.vml",
  };
  const relsPath = "xl/worksheets/_rels/sheet1.xml.rels";
  let rels = await zip.file(relsPath).async("string");
  for (const [previous, next] of Object.entries(relocations)) {
    zip.file(next, await zip.file(previous).async("nodebuffer"));
    zip.remove(previous);
    rels = rels.replace(/Target="[^"]+"/g, (target) =>
      target.endsWith(`/${previous.slice(3)}"`) ? `Target="/${next}"` : target);
  }
  zip.file(relsPath, rels);
  const external = await zip.generateAsync({ type: "nodebuffer" });
  assert.deepEqual(await readNamazWorkbook(external), await readNamazWorkbook(valid));
});

test("invalid workbooks report Excel rows, missing leap day, and overlaps", async () => {
  const result = await readNamazWorkbook(await workbookWithTimes((sheet) => {
    sheet.getCell("C3").value = 28;
    sheet.getCell("D3").value = "25:10";
    sheet.getCell("E3").value = 0.2501;
    sheet.addRow([2, 28, 28, ...sheet.getRow(3).values.slice(4)]);
    sheet.addRow([4, 31, 31, ...sheet.getRow(5).values.slice(4)]);
    sheet.getCell("F2").value = { formula: "0.5", result: 0.5 };
  }));
  assert.equal(result.ranges, undefined);
  for (const expected of [
    /Row 2: Dhuhr/, /Row 3: Fajr/, /Row 3: Sunrise/, /Row 14: Date range overlaps row\(s\) 3/,
    /Row 15: Enter a valid inclusive day range/, /Missing dates .*month 2, day\(s\) 29/,
  ]) assert.match(result.errors.join("\n"), expected);
  assert.ok((await readNamazWorkbook(Buffer.from("not an xlsx"))).errors.length);
  assert.ok((await readNamazWorkbook(await workbookWithTimes((_, book) => book.addWorksheet("Extra")))).errors.length);
});

test("admin authorization, atomic publish/replace, public resolution, fallback and switching", async (t) => {
  const records = new Map();
  let commits = 0;
  const snap = (value) => ({ exists: !!value, data: () => value });
  const DB = {
    collection(name) {
      if (name === "users") return { doc: (id) => ({
        get: async () => snap({ role: id === "admin" ? "admin" : "user", status: id === "inactive" ? "disabled" : "active" }),
      }) };
      if (name === "admins") return { doc: () => ({ get: async () => snap(undefined) }) };
      assert.equal(name, "namaz_timetables");
      return {
        doc: (id) => ({ id, get: async () => snap(records.get(id)) }),
        where: () => ({ get: async () => ({ docs: [...records.values()].filter((entry) => entry.coverage).map(snap) }) }),
        orderBy: () => ({ get: async () => ({
          docs: [...records.values()].map((entry) => snap({ ...entry, updatedAt: { toDate: () => new Date(0) } })),
        }) }),
      };
    },
    async runTransaction(callback) {
      const writes = [];
      const result = await callback({
        get: (ref) => ref.get(),
        set: (ref, value) => writes.push(() => records.set(ref.id, value)),
        update: (ref, value) => writes.push(() => records.set(ref.id, { ...records.get(ref.id), ...value })),
        delete: (ref) => writes.push(() => records.delete(ref.id)),
      });
      for (const write of writes) write();
      if (writes.length) commits++;
      return result;
    },
  };
  globalThis[testState] = DB;
  const mockModule = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/firebaseAdmin") return {
        url: mockModule('export const adminDB = globalThis[Symbol.for("namaz-route-test")]'),
        shortCircuit: true,
      };
      if (specifier === "firebase-admin/auth") return {
        url: mockModule("export const getAuth = () => ({ verifyIdToken: async (uid) => ({ uid, auth_time: 1, email_verified: uid === 'admin' }) });"),
        shortCircuit: true,
      };
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      return next(specifier, context);
    },
  });
  t.after(() => {
    hooks.deregister();
    delete globalThis[testState];
  });
  const admin = await import("../src/app/api/admin/namaz-timetables/route.js");
  const manual = await import("../src/app/api/prayer/manual/route.js");
  const storage = new Map();
  let firstAladhanRequest = true;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.startsWith("https://geocoding-api.open-meteo.com/v1/get?")) {
      return Response.json({
        id: 123, name: location.city, admin1: location.state, country: location.country,
        latitude: location.latitude, longitude: location.longitude, timezone: location.timeZone,
      });
    }
    if (url.startsWith("/api/prayer/manual?")) return manual.GET(new Request(`https://example.com${url}`));
    assert.match(url, /^https:\/\/api.aladhan.com\//);
    if (firstAladhanRequest) {
      firstAladhanRequest = false;
      throw new Error("Fixture models temporary AlAdhan failure while legacy cache is available.");
    }
    return Response.json({ code: 200, data: { timings: { Fajr: "04:30" } } });
  });
  globalThis.window = { localStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) } };
  t.after(() => { delete globalThis.window; });
  storage.set(prayerCacheKey(location, date), JSON.stringify({ timings: { Fajr: "03:30" } }));

  const valid = await workbookWithTimes();
  async function submit(token, buffer = valid, action = "publish", radius = "", scope = {}) {
    const body = new FormData();
    body.set("action", action);
    body.set("file", new Blob([buffer]), "test.xlsx");
    body.set("locationId", location.id);
    body.set("radiusKm", radius);
    for (const [key, value] of Object.entries(scope)) body.set(key, value);
    return admin.POST(new Request("https://example.com/admin", {
      method: "POST", body, headers: token ? { Authorization: `Bearer ${token}` } : {},
    }));
  }
  function change(action, token = "admin", scope = {}) {
    return admin.PATCH(new Request("https://example.com/admin", {
      method: "PATCH", body: JSON.stringify({ action, locationId: location.id, ...scope }),
      headers: { Authorization: `Bearer ${token}` },
    }));
  }

  assert.equal((await submit()).status, 401);
  assert.equal((await submit("user")).status, 403);
  assert.equal((await submit("inactive")).status, 403);
  assert.equal((await submit("admin", valid, "preview")).status, 200);
  assert.equal(commits, 0);
  assert.equal((await fetchPrayerTimes(location, date)).timings.Fajr, "03:30");

  assert.equal((await submit("admin")).status, 200);
  const createdAt = records.get(location.id).createdAt;
  assert.equal(commits, 1);
  assert.equal((await fetchPrayerTimes(location, date)).source, "manual");
  const hanafi = await fetchPrayerTimes(location, date, "auto", "1");
  assert.equal(hanafi.timings.Fajr, "05:30");
  assert.equal(hanafi.timings.Isha, "20:20");
  assert.equal(hanafi.timings.Asr, "15:45");

  const other = { ...location, id: "geonames-456", latitude: 51, longitude: 0, timeZone: "Europe/London" };
  assert.equal((await fetchPrayerTimes(other, date)).source, "aladhan");
  assert.equal((await fetchPrayerTimes(location, date)).source, "manual");
  const nearby = { ...location, id: "current-location", latitude: 12.01, source: "device" };
  assert.equal((await fetchPrayerTimes(nearby, date)).source, "aladhan");

  assert.equal((await submit("admin", Buffer.from("invalid"))).status, 422);
  assert.equal(commits, 1);
  assert.equal((await fetchPrayerTimes(location, date)).timings.Fajr, "05:30");
  const replacement = await workbookWithTimes((sheet) => { sheet.getCell("D3").value = "05:55"; });
  assert.equal((await submit("admin", replacement, "publish", "5")).status, 200);
  assert.equal(commits, 2);
  assert.equal(records.get(location.id).createdAt, createdAt);
  assert.equal((await fetchPrayerTimes(location, date)).timings.Fajr, "05:55");
  assert.equal((await fetchPrayerTimes(nearby, date)).source, "manual");
  assert.equal((await fetchPrayerTimes(other, date)).source, "aladhan");

  assert.equal((await change("delete", "user")).status, 403);
  assert.equal((await change("unpublish")).status, 200);
  assert.equal((await fetchPrayerTimes(location, date)).source, "aladhan");
  assert.equal((await change("republish")).status, 200);
  assert.equal((await fetchPrayerTimes(location, date)).source, "manual");
  assert.equal((await change("delete")).status, 200);
  assert.equal(records.size, 0);
  assert.equal((await fetchPrayerTimes(location, date)).source, "aladhan");

  const mangaluru = {
    location: { ...location, id: "geonames-1263780", city: "Mangaluru", latitude: 12.91, longitude: 74.85 },
    status: "published", coverage: { radiusKm: 50 }, ranges: (await readNamazWorkbook(valid)).ranges,
  };
  const original = structuredClone(mangaluru);
  records.set(mangaluru.location.id, mangaluru);
  const recurring = { ...mangaluru, location, coverage: null };
  records.set(location.id, recurring);
  const scope26 = { type: "year-specific", year: "2026" };
  const scope27 = { type: "year-specific", year: "2027" };
  const workbook26 = await workbookWithTimes((sheet) => { sheet.getCell("D13").value = "05:26"; }, 2026);
  const workbook27 = await workbookWithTimes((sheet) => { sheet.getCell("D2").value = "05:27"; }, 2027);
  const source = {
    sourceName: "AWQAF", sourceUrl: "https://www.awqaf.gov.ae/prayer-times",
    sourcePublicationDate: "2026-12-01", sourceFileReferences: "2027-01.pdf\r\n2027-02.pdf",
  };
  const sourceMetadata = {
    name: "AWQAF", url: source.sourceUrl, publicationDate: source.sourcePublicationDate,
    fileReferences: ["2027-01.pdf", "2027-02.pdf"],
  };
  assert.equal((await submit("admin", workbook27, "preview", "", { ...scope27, sourceUrl: "javascript:alert(1)" })).status, 400);
  assert.equal((await submit("admin", workbook27, "preview", "", { ...scope27, sourcePublicationDate: "2027-02-29" })).status, 400);
  assert.equal((await submit("admin", valid, "publish", "", scope26)).status, 422);
  assert.equal((await submit("admin", workbook26, "publish", "", { ...scope26, year: "bad" })).status, 400);
  assert.equal((await submit("admin", workbook26, "publish", "", scope26)).status, 200);
  assert.equal((await submit("admin", workbook27, "publish", "", { ...scope27, ...source })).status, 200);
  assert.equal(records.size, 4);
  assert.equal(records.get(location.id), recurring);
  const adminGet = (query) => admin.GET(new Request(`https://example.com/admin?${query}`, {
    headers: { Authorization: "Bearer admin" },
  }));
  const listed = await (await adminGet("")).json();
  assert.deepEqual(listed.filter((record) => record.location.id === location.id).map(({ type, year }) => [type, year]),
    [["recurring", null], ["year-specific", 2026], ["year-specific", 2027]]);
  const saved27 = await adminGet(`locationId=${location.id}&type=year-specific&year=2027`);
  const savedWorkbook = await saved27.json();
  assert.equal(savedWorkbook.ranges[0].timings.Fajr, "05:27");
  assert.deepEqual(savedWorkbook.sourceMetadata, sourceMetadata);
  assert.deepEqual(listed.find((record) => record.year === 2027).sourceMetadata, sourceMetadata);
  const invalidOffset = { ramadanFajrMode: "adhan-offset", ramadanFajrOffset: "-2.5" };
  assert.equal((await submit("admin", workbook27, "preview", "", { ...scope27, ...invalidOffset })).status, 400);
  const adhanRule = { ramadanFajrMode: "adhan-offset", ramadanFajrOffset: "-3" };
  assert.equal((await submit("admin", workbook27, "publish", "", { ...scope27, ...adhanRule })).status, 200);
  assert.deepEqual((await (await adminGet(`locationId=${location.id}&type=year-specific&year=2027`)).json()).ramadanFajr,
    { mode: "adhan-offset", offsetMinutes: -3 });
  assert.equal((await submit("admin", workbook27, "publish", "", { ...scope27, ramadanFajrMode: "included" })).status, 200);
  assert.deepEqual(records.get(`${location.id}-2027`).ramadanFajr, { mode: "included" });
  assert.equal((await submit("admin", workbook27, "publish", "", { ...scope27, ramadanFajrMode: "none" })).status, 200);
  assert.equal(records.get(`${location.id}-2027`).ramadanFajr, undefined);
  const template = await adminGet("template&type=year-specific&year=2027");
  assert.match(template.headers.get("content-disposition"), /namaz-timetable-2027\.xlsx/);
  const templateBook = new ExcelJS.Workbook();
  await templateBook.xlsx.load(await template.arrayBuffer());
  assert.equal(templateBook.worksheets[0].getCell("C3").value, 28);
  const beforeMidnight = Date.parse("2026-12-31T18:20:00Z");
  const dec31 = dateInTimeZone(new Date(beforeMidnight), location.timeZone);
  const jan1 = shiftDate(dec31, 1);
  assert.equal(dec31, "2026-12-31");
  assert.equal(jan1, dateInTimeZone(new Date(beforeMidnight + 600_000), location.timeZone));
  const today = await fetchPrayerTimes(location, dec31);
  const tomorrow = await fetchPrayerTimes(location, jan1);
  assert.equal(today.timings.Fajr, "05:26");
  assert.equal(tomorrow.timings.Fajr, "05:27");
  assert.equal(today.sourceName, undefined);
  assert.equal(tomorrow.sourceName, "AWQAF");
  assert.equal(tomorrow.sourceMetadata, undefined);
  assert.equal(getUpcomingPrayer({ ...today.timings, tomorrowFajr: tomorrow.timings.Fajr }, dec31, location.timeZone, beforeMidnight).at,
    Date.parse("2026-12-31T23:57:00Z"));
  assert.equal((await fetchPrayerTimes(location, "2028-01-01")).timings.Fajr, "05:30");

  const earlier26 = records.get(`${location.id}-2026`);
  assert.equal((await submit("admin", workbook27, "publish", "5", scope26)).status, 200);
  assert.equal(records.get(`${location.id}-2026`).createdAt, earlier26.createdAt);
  assert.equal((await fetchPrayerTimes(nearby, "2026-01-01")).timings.Fajr, "05:27");
  assert.equal((await fetchPrayerTimes(nearby, "2028-01-01")).source, "aladhan");
  assert.equal((await fetchPrayerTimes({ ...nearby, source: "manual", timeZone: "Asia/Dubai" }, "2026-01-01")).source, "aladhan");
  const nearbyExact = { ...nearby, id: "geonames-456" };
  records.set(nearbyExact.id, { ...recurring, location: nearbyExact });
  assert.equal((await fetchPrayerTimes(nearbyExact, "2026-01-01")).timings.Fajr, "05:27");
  assert.equal((await change("unpublish", "admin", scope27)).status, 200);
  assert.equal((await fetchPrayerTimes(location, jan1)).timings.Fajr, "05:30");
  assert.equal((await change("republish", "admin", scope27)).status, 200);
  assert.equal((await fetchPrayerTimes(location, jan1)).timings.Fajr, "05:27");
  assert.equal((await change("delete", "admin", scope27)).status, 200);
  assert.equal((await fetchPrayerTimes(location, jan1)).timings.Fajr, "05:30");
  assert.equal((await fetchPrayerTimes(location, "2026-01-01")).timings.Fajr, "05:27");
  assert.deepEqual(records.get(mangaluru.location.id), original);
  const udupi = { ...mangaluru.location, id: "geonames-1253952", latitude: 13.34, longitude: 74.75 };
  assert.equal((await fetchPrayerTimes(udupi, jan1)).timings.Fajr, "05:30");
  assert.match(await readFile(new URL("../firestore.rules", import.meta.url), "utf8"), /match \/namaz_timetables\/\{locationId\} \{[^}]*allow read, write: if false;/);
});

test("countdown respects city timezone and tomorrow Fajr across a DST change", () => {
  const now = Date.parse("2032-02-28T23:45:00Z");
  assert.equal(dateInTimeZone(new Date(now), "Asia/Kolkata"), date);
  assert.equal(dateInTimeZone(new Date(now), "Europe/London"), "2032-02-28");
  assert.equal(getUpcomingPrayer({ Fajr: "05:30" }, date, "Asia/Kolkata", now).at - now, 15 * 60_000);

  const beforeChange = Date.parse("2026-03-28T22:00:00Z");
  const next = getUpcomingPrayer({ Isha: "20:00", tomorrowFajr: "05:30" }, "2026-03-28", "Europe/London", beforeChange);
  assert.equal(next.at, Date.parse("2026-03-29T04:30:00Z"));
});
