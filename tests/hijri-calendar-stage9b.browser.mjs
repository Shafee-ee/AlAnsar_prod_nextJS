import assert from "node:assert/strict";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

const BASE_URL = process.env.HIJRI_TEST_URL || "http://127.0.0.1:3000";
const CITIES = {
  "geonames-1263780": { name: "Mangaluru", source: "authority" },
  "geonames-1277333": { name: "Bengaluru", source: "estimated" },
  "geonames-1273294": { name: "Delhi", source: "estimated" },
  "geonames-1275004": { name: "Dubai", source: "estimated" },
};

function isoDate(year, month, day) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function rangeBody({ cityId, mode, year, month, source = CITIES[cityId]?.source || "estimated" }) {
  const cityName = CITIES[cityId]?.name || cityId;
  const count = mode === "gregorian" ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 30;
  const start = mode === "gregorian" ? Date.UTC(year, month - 1, 1) : Date.UTC(2026, 11, 1);
  const days = Array.from({ length: count }, (_, index) => {
    const date = new Date(start + index * 86400000).toISOString().slice(0, 10);
    return {
      gregorianDate: date,
      hijri: { year: 1448, month: index === 0 ? 3 : 6, day: index === 0 ? 1 : index + 1 },
      status: { classification: source === "estimated" ? "estimated" : "confirmed", temporalStatus: "upcoming", confirmation: source === "estimated" ? "provisional" : "confirmed", provenance: source },
      classification: source === "estimated" ? "estimated" : "confirmed",
      month: { id: `${source}:1448-06`, length: count, startDate: date, startSource: source === "authority" ? "verified-anchor" : "estimated", startConfirmed: source === "authority", lengthStatus: source === "authority" ? "confirmed" : "provisional" },
      isToday: index === 3,
      unavailableReason: null,
    };
  });
  const firstWeekday = new Date(`${days[0].gregorianDate}T00:00:00Z`).getUTCDay();
  const cells = [...Array(firstWeekday).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  return {
    cityId, mode, year, month,
    source: { kind: source, cityId, cityName, method: source === "estimated" ? "UAQ" : undefined, calendar: source === "authority" ? { id: "authority-mangaluru", timeZone: "Asia/Kolkata" } : undefined, sightings: source === "authority" ? [] : undefined },
    current: { gregorianDate: days[3].gregorianDate, hijriYear: 1448, hijriMonth: 6, hijriDay: 4, nextRolloverAt: Date.now() + 300000 },
    period: {
      gregorianYear: mode === "gregorian" ? year : null,
      gregorianMonth: mode === "gregorian" ? month : null,
      hijriYear: mode === "hijri" ? year : 1448,
      hijriMonth: mode === "hijri" ? month : 6,
      startGregorianDate: days[0].gregorianDate,
      endGregorianDate: days.at(-1).gregorianDate,
      dayCount: days.length,
    },
    highlightedHijriMonth: { year: 1448, month: 6 },
    days,
    weeks: Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7)),
  };
}

function parseRange(url) {
  const params = new URL(url).searchParams;
  return { cityId: params.get("cityId"), mode: params.get("mode"), year: Number(params.get("year")), month: Number(params.get("month")) };
}

async function installCalendarApi(page, records, options = {}) {
  await page.route("**/api/calendar/hijri**", async (route) => {
    const url = route.request().url();
    if (!url.includes("/range?")) {
      await route.fulfill({ json: { asOf: Date.now(), cities: Object.entries(CITIES).map(([id, city]) => ({ id, name: city.name, source: city.source, date: { hijriYear: 1448, hijriMonth: 6, hijriDay: 4, nextRolloverAt: Date.now() + 300000 } })) } });
      return;
    }
    const request = parseRange(url);
    records.push(request);
    const key = `${request.cityId}:${request.mode}:${request.year}-${request.month}`;
    if (options.failOnce?.has(key)) {
      options.failOnce.delete(key);
      await route.fulfill({ status: 503, json: { error: "The calendar is unavailable.", code: "RANGE_UNAVAILABLE" } });
      return;
    }
    const delay = options.delays?.get(key) || 0;
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    await route.fulfill({ json: rangeBody(request) });
  });
}

async function waitForRange(records, predicate, timeout = 15000) {
  const start = Date.now();
  while (!records.some(predicate)) {
    if (Date.now() - start > timeout) throw new Error(`Timed out waiting for range request; saw ${JSON.stringify(records)}`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

async function assertNoClippedSecondaryDates(page, label) {
  const clipped = await page.evaluate(() => Array.from(document.querySelectorAll('[role="gridcell"] span:nth-child(2), [data-calendar-hijri-month]')).filter((element) => element.scrollWidth > element.clientWidth).map((element) => ({ text: element.textContent, width: element.clientWidth, scrollWidth: element.scrollWidth })));
  assert.deepEqual(clipped, [], `${label}: clipped secondary date ${JSON.stringify(clipped)}`);
}

async function verifyViewport(browser, width) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, isMobile: true });
  const page = await context.newPage();
  const records = [];
  await installCalendarApi(page, records);

  // The observer is installed before navigation. A post-click waitForRequest is racy because
  // AppLocationProvider sets ready in an effect and the range hook fetches in its next effect.
  await page.goto(`${BASE_URL}/app`, { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: /Open calendar for Bengaluru/i }).click();
  await page.waitForURL(/\/app\/calendar\?cityId=geonames-1277333/);
  await waitForRange(records, (request) => request.cityId === "geonames-1277333");
  await page.getByRole("heading", { name: "Islamic Calendar" }).waitFor();
  await page.getByText("Estimated date", { exact: true }).first().waitFor();
  assert.match(await page.locator("body").innerText(), /Estimated date/);
  assert.match(await page.locator("body").innerText(), /Rabiul Awwal/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${width}px overflow`);
  await page.screenshot({ path: `/tmp/alansar-stage9b-calendar-${width}.png`, fullPage: true });
  await assertNoClippedSecondaryDates(page, `${width}px English Gregorian`);
  await page.getByLabel("Language").selectOption("kn");
  await page.getByRole("heading", { name: "ಇಸ್ಲಾಮಿಕ್ ಕ್ಯಾಲೆಂಡರ್" }).waitFor();
  assert.match(await page.locator("body").innerText(), /ಅಂದಾಜು ದಿನಾಂಕ/);
  assert.match(await page.locator("body").innerText(), /ರಬೀಉಲ್ ಅವ್ವಲ್/);
  await page.screenshot({ path: `/tmp/alansar-stage9b-calendar-${width}-kn-gregorian.png`, fullPage: true });
  await assertNoClippedSecondaryDates(page, `${width}px Kannada Gregorian`);
  await page.getByLabel("ಭಾಷೆ").selectOption("en");
  await page.getByRole("heading", { name: "Islamic Calendar" }).first().waitFor();

  await page.getByRole("button", { name: "Hijri" }).click();
  await waitForRange(records, (request) => request.mode === "hijri" && request.month === 6);
  await page.getByRole("heading", { name: /Jumadil Akhir 1448/ }).first().waitFor();
  await page.screenshot({ path: `/tmp/alansar-stage9b-calendar-${width}-en-hijri.png`, fullPage: true });
  await assertNoClippedSecondaryDates(page, `${width}px English Hijri`);
  await page.getByLabel("Language").selectOption("kn");
  await page.getByRole("heading", { name: /ಜುಮಾದಿಲ್ ಆಖಿರ್ 1448/ }).first().waitFor();
  await page.screenshot({ path: `/tmp/alansar-stage9b-calendar-${width}-kn-hijri.png`, fullPage: true });
  await assertNoClippedSecondaryDates(page, `${width}px Kannada Hijri`);
  await page.getByLabel("ಭಾಷೆ").selectOption("en");
  await page.getByRole("button", { name: "Next month" }).click();
  await waitForRange(records, (request) => request.mode === "hijri" && request.month === 7);
  await page.getByRole("button", { name: "Previous month" }).click();
  await waitForRange(records, (request) => request.mode === "hijri" && request.month === 6);
  await page.getByRole("button", { name: "Today" }).click();
  await page.getByRole("button", { name: "Gregorian" }).click();
  await waitForRange(records, (request) => request.mode === "gregorian");

  const savedBefore = await page.evaluate(() => localStorage.getItem("alansar-app-calendar-city"));
  await page.goBack({ waitUntil: "commit" });
  await page.waitForURL(/\/app(?:\?lang=en)?$/);
  await page.getByRole("link", { name: /Open calendar for Mangaluru/i }).click();
  await page.waitForURL(/\/app\/calendar\?cityId=geonames-1263780/);
  await page.getByRole("heading", { name: "Islamic Calendar" }).waitFor();
  await waitForRange(records, (request) => request.cityId === "geonames-1263780");
  await page.getByText("Confirmed month beginning", { exact: true }).waitFor();
  assert.match(await page.locator("body").innerText(), /Confirmed month beginning/);
  assert.equal(await page.evaluate(() => localStorage.getItem("alansar-app-calendar-city")), savedBefore, "opening a city must not change preference");

  const failKey = "geonames-1263780:gregorian:2026-12";
  await context.close();

  const errorContext = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, isMobile: true });
  const errorPage = await errorContext.newPage();
  const errorRecords = [];
  await installCalendarApi(errorPage, errorRecords, { failOnce: new Set([failKey]) });
  await errorPage.goto(`${BASE_URL}/app/calendar?cityId=geonames-1263780&year=2026&month=12`, { waitUntil: "domcontentloaded" });
  await waitForRange(errorRecords, (request) => request.cityId === "geonames-1263780");
  await errorPage.getByRole("button", { name: "Try again" }).click();
  await waitForRange(errorRecords, (request, index) => index > 0 && request.cityId === "geonames-1263780");
  await errorPage.getByRole("heading", { name: "Islamic Calendar" }).waitFor();
  await errorContext.close();

  const staleContext = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, isMobile: true });
  const stalePage = await staleContext.newPage();
  const staleRecords = [];
  await installCalendarApi(stalePage, staleRecords, { delays: new Map([["geonames-1277333:gregorian:2026-12", 250]]) });
  await stalePage.goto(`${BASE_URL}/app/calendar?cityId=geonames-1277333&year=2026&month=12`, { waitUntil: "domcontentloaded" });
  await stalePage.getByRole("heading", { name: "Islamic Calendar" }).waitFor();
  await waitForRange(staleRecords, (request) => request.month === 12);
  await stalePage.getByRole("button", { name: "Next month" }).click();
  await waitForRange(staleRecords, (request) => request.month === 1 && request.year === 2027);
  await stalePage.getByRole("heading", { name: /January 2027/i }).first().waitFor();
  assert.doesNotMatch(await stalePage.locator("body").innerText(), /December 2026/);
  await stalePage.evaluate(() => window.dispatchEvent(new Event("focus")));
  await staleContext.close();
}

const browser = await chromium.launch({ headless: true });
try {
  for (const width of [360, 390]) await verifyViewport(browser, width);
} finally {
  await browser.close();
}

console.log("Stage 9B browser verification passed at 360px and 390px");
