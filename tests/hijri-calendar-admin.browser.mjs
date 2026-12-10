import assert from "node:assert/strict";
import test from "node:test";
import { listHijriCalendars, listHijriHistory, writeHijriCalendar } from "../src/lib/hijriCalendarAdmin.js";
import { calendarId, configuration, fixtureStore } from "./fixtures/hijri-calendar-admin.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = new URL(process.env.HIJRI_TEST_URL || "http://127.0.0.1:3103").origin;
assert.equal(new URL(origin).hostname, "127.0.0.1", "Use an isolated local server.");

async function fixture(t, role, start, width = 1280) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width, height: 780 }, hasTouch: width < 768, isMobile: width < 768 });
  page.setDefaultTimeout(8000);
  const db = fixtureStore();
  const actor = `fixture-${role}`;
  const posts = [];
  const citySearches = [];
  let now = Date.parse(start);

  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === "https://geocoding-api.open-meteo.com" && url.pathname === "/v1/search") {
      const name = url.searchParams.get("name");
      citySearches.push(name);
      if (name === "broken") return route.fulfill({ status: 503 });
      const places = {
        mangal: { id: 1263780, name: "Mangaluru", admin1: "Karnataka", country: "India", country_code: "IN",
          latitude: 12.91, longitude: 74.86, timezone: "Asia/Kolkata" },
        singapore: { id: 1880252, name: "Singapore", country: "Singapore", country_code: "SG",
          latitude: 1.29, longitude: 103.85, timezone: "Asia/Singapore" },
      };
      if (name === "slow") {
        await new Promise((resolve) => setTimeout(resolve, 700));
        return route.fulfill({ json: { results: [places.singapore] } });
      }
      return route.fulfill({ json: { results: places[name] ? [places[name]] : [] } });
    }
    if (url.origin !== origin) return route.abort();
    switch (url.pathname) {
      case "/api/auth/profile":
        return route.fulfill({ json: { profile: { uid: actor, role, status: "active" } } });
      case "/api/qna/submissions-count":
        return route.fulfill({ json: { count: 0 } });
      case "/api/admin/namaz-timetables":
        return route.fulfill({ json: [] });
      case "/api/admin/hijri-calendars":
        try {
          assert.equal(route.request().headers().authorization, "Bearer fixture-token");
          if (route.request().method() === "POST") {
            const payload = route.request().postDataJSON();
            posts.push(payload);
            assert.ok(role === "superadmin" || payload.action === "confirm");
            return route.fulfill({ json: await writeHijriCalendar(db, payload, actor, () => now) });
          }
          if (url.searchParams.has("history")) {
            return route.fulfill({ json: await listHijriHistory(db, url.searchParams.get("history"), url.searchParams.get("cursor")) });
          }
          return route.fulfill({ json: { ...(await listHijriCalendars(db, now)), canConfigure: role === "superadmin" } });
        } catch (error) {
          return route.fulfill({ status: error.status || 500, json: { error: error.message } });
        }
      default:
        return route.continue();
    }
  });
  await page.addInitScript(({ actor }) => {
    const user = {
      uid: actor, email: "fixture@example.invalid", emailVerified: true, isAnonymous: false,
      stsTokenManager: { refreshToken: "fixture-refresh", accessToken: "fixture-token", expirationTime: Date.now() + 3_600_000 },
      apiKey: "fixture-key", appName: "[DEFAULT]", providerData: [],
    };
    localStorage.setItem("firebase:authUser:fixture-key:[DEFAULT]", JSON.stringify(user));
  }, { actor });

  return { page, db, posts, citySearches, setDate: (date) => { now = Date.parse(date); } };
}

async function chooseDialog(page, action, title, button, tap = false) {
  await action();
  const dialog = page.getByRole("dialog", { name: title });
  await dialog.waitFor();
  if (button) {
    const target = dialog.getByRole("button", { name: button, exact: true });
    await (tap ? target.tap() : target.click());
    await dialog.waitFor({ state: "hidden" });
  }
  return dialog;
}

async function fitsViewport(page, width) {
  assert.equal(await page.evaluate(() => document.documentElement.clientWidth), width);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
}

async function touchTarget(locator, width) {
  const box = await locator.boundingBox();
  assert.ok(box && box.height >= 44 && box.width >= 44 && box.x >= 0 && box.x + box.width <= width,
    `Touch target exceeds viewport or is smaller than 44px: ${JSON.stringify(box)}`);
}

async function assertDropdown(input, option, width) {
  await option.scrollIntoViewIfNeeded();
  await touchTarget(option, width);
  const inputBox = await input.boundingBox();
  const optionBox = await option.boundingBox();
  assert.ok(optionBox.y >= inputBox.y + inputBox.height, "Suggestions must appear beneath the input.");
  assert.ok(await option.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  }), "Suggestion must be visible and touchable above neighbouring controls.");
}

test("admin sees the confirmation window, confirms with a prompt, and can access existing calendar tools", async (t) => {
  const { page, db, posts, setDate } = await fixture(t, "admin", "2024-02-28T12:00Z");
  assert.equal((await page.request.get(`${origin}/api/admin/hijri-calendars`)).status(), 401);
  await writeHijriCalendar(db, configuration, "fixture-superadmin", () => Date.parse("2024-02-01"));
  await writeHijriCalendar(db, { action: "map-city", cityId: "geonames-1263780", cityName: "Mangaluru",
    calendarId, revision: 0, reason: "Fixture mapping" }, "fixture-superadmin", () => Date.parse("2024-02-01"));
  await page.goto(`${origin}/admin/calendar`);
  await page.getByText("28 Dhul Hijjah 1448", { exact: true }).waitFor();
  assert.equal(await page.getByText(/Day 28 reminder/).count(), 0);
  await page.getByText("Muharram 1449", { exact: true }).waitFor();
  await page.getByText("Cities · Mangaluru", { exact: true }).waitFor();
  const toggle = page.getByRole("switch", { name: "Moon sighting confirmed" });
  assert.ok(await toggle.isDisabled());
  assert.equal(await page.getByRole("button", { name: "Add authority" }).count(), 0);

  setDate("2024-03-01T12:00Z");
  await page.reload();
  await page.getByText("Completing 30 days").waitFor();
  assert.ok(await toggle.isDisabled());

  setDate("2024-02-29T18:00Z");
  await page.reload();
  await toggle.waitFor();
  assert.ok(await toggle.isEnabled());
  await chooseDialog(page, () => toggle.click(), "Confirm moon sighting?", "Cancel");
  assert.equal(posts.length, 0);
  assert.equal(await toggle.isChecked(), false);
  await chooseDialog(page, () => toggle.click(), "Confirm moon sighting?", "Save sighting");
  await page.getByText("Moon sighting saved.").waitFor();
  await page.getByText("Sighting confirmed", { exact: true }).waitFor();
  assert.equal(posts[0].month, "1448-12");
  assert.ok(await toggle.isChecked());

  setDate("2024-03-01T12:00Z");
  await page.reload();
  await page.getByText("1 Muharram 1449", { exact: true }).waitFor();
  assert.equal(await toggle.isChecked(), false);
  await page.getByRole("button", { name: "Confirmation history" }).click();
  await page.getByText("Sighting confirmed · 1448-12").waitFor();
  assert.equal(await page.getByRole("button", { name: "Withdraw confirmation" }).count(), 0);

  await page.getByRole("button", { name: "Calendar Issues" }).click();
  await page.getByRole("heading", { name: "Upload Calendar" }).waitFor();
  await page.getByRole("button", { name: "Manage Calendar" }).click();
  await page.getByText(/Loading calendars|No calendars uploaded yet/).waitFor();
  await page.getByRole("button", { name: "Namaz Timetables" }).click();
  await page.getByRole("heading", { name: "Import a timetable" }).waitFor();
});

for (const width of [360, 390, 430]) {
  test(`touch setup, month preview and correction fit the ${width}px viewport`, async (t) => {
    const { page, db, posts, citySearches, setDate } = await fixture(t, "superadmin", "2024-02-28T12:00Z", width);
    await page.goto(`${origin}/admin/calendar`);
    await page.getByText(/No verified calendar authorities/).waitFor();
    await fitsViewport(page, width);
    const menu = page.getByRole("button", { name: "Admin menu" });
    await touchTarget(menu, width);
    await menu.tap();
    await page.getByRole("link", { name: "Calendar", exact: true }).waitFor();
    await menu.tap();

    const setup = page.getByRole("button", { name: "Set up a calendar" });
    await touchTarget(setup, width);
    await setup.tap();
    await page.getByRole("heading", { name: "Calendar setup" }).waitFor();
    assert.equal(await page.getByRole("switch").count(), 0);
    assert.equal(await page.getByLabel("Authority ID").count(), 0);
    assert.equal(await page.getByLabel(/reason/i).count(), 0);
    await page.getByLabel("Authority name").fill("Fixture Authority");
    const city = page.getByRole("combobox", { name: "Associated city", exact: true });
    const zone = page.getByRole("combobox", { name: "Timezone", exact: true });
    for (const input of [city, zone]) {
      assert.equal(await input.evaluate((element) => element.tagName), "INPUT");
      await touchTarget(input, width);
    }
    assert.equal(await page.getByRole("searchbox").count(), 0);
    const cities = page.getByRole("listbox", { name: "Associated city suggestions" });
    const zones = page.getByRole("listbox", { name: "Timezone suggestions" });

    if (width === 360) {
      await city.fill("ma");
      await page.waitForTimeout(100);
      await city.fill("m");
      assert.equal(await cities.count(), 0);
      await page.waitForTimeout(350);
      assert.deepEqual(citySearches, []);
      await city.fill("nomatch");
      await page.getByText("No matching cities available.").waitFor();
      await city.fill("broken");
      await page.getByText("Location search is temporarily unavailable.").waitFor();

      const slow = page.waitForRequest((request) => new URL(request.url()).searchParams.get("name") === "slow");
      await city.fill("slow");
      await page.getByText("Searching…").waitFor();
      await slow;
      await city.fill("mangal");
      await cities.getByRole("option", { name: "Mangaluru, Karnataka, India" }).waitFor();
      await page.waitForTimeout(500);
      assert.equal(await cities.getByRole("option", { name: /Singapore/ }).count(), 0);
    } else {
      await city.fill("singapore");
      await cities.getByRole("option", { name: "Singapore" }).tap();
      assert.match(await zone.inputValue(), /Singapore.*UTC\+08:00/);
      await page.getByRole("button", { name: "Clear associated city" }).tap();
      assert.equal(await city.inputValue(), "");
      assert.equal(await zone.inputValue(), "");
      await city.fill("mangal");
    }

    const mangaluru = cities.getByRole("option", { name: "Mangaluru, Karnataka, India" });
    await mangaluru.waitFor();
    await assertDropdown(city, mangaluru, width);
    await city.press("ArrowDown");
    assert.ok(await city.getAttribute("aria-activedescendant"));
    await city.press("Escape");
    await cities.waitFor({ state: "hidden" });
    await city.tap();
    await mangaluru.tap();
    assert.equal(await city.inputValue(), "Mangaluru, Karnataka, India");
    assert.match(await zone.inputValue(), /UTC\+05:30/);
    await cities.waitFor({ state: "hidden" });
    const reference = page.getByRole("checkbox", { name: "Use the associated city for Maghrib reminders" });
    assert.equal(await reference.isChecked(), false);
    await reference.check();

    await zone.fill("etc utc");
    const utc = zones.getByRole("option", { name: /UTC\+00:00/ });
    await utc.waitFor();
    await assertDropdown(zone, utc, width);
    await page.getByLabel("Authority name").tap();
    await zones.waitFor({ state: "hidden" });
    await zone.tap();
    await zone.press("ArrowUp");
    await zone.press("Enter");
    await zones.waitFor({ state: "hidden" });
    assert.match(await zone.inputValue(), /UTC\+00:00/);
    assert.deepEqual(citySearches.slice(-1), ["mangal"]);
    const rollover = page.getByLabel("Day rollover");
    await touchTarget(rollover, width);
    await rollover.selectOption({ label: "Maghrib (verified schedule)" });
    await page.getByLabel("Verified Maghrib schedule (CSV)").waitFor();
    await fitsViewport(page, width);
    await rollover.selectOption({ label: "Midnight (12:00 AM local time)" });
    const month = page.getByLabel("Starting Hijri month");
    await touchTarget(month, width);
    assert.deepEqual(await month.locator("option").evaluateAll((options) => options.slice(1).map((o) => [o.value, o.textContent])), [
      ["1", "Muharram"], ["2", "Safar"], ["3", "Rabiul Awwal"], ["4", "Rabiul Akhir"], ["5", "Jumadil Awwal"], ["6", "Jumadil Akhir"],
      ["7", "Rajab"], ["8", "Shabaan"], ["9", "Ramadan"], ["10", "Shawwal"], ["11", "Dhul Qadah"], ["12", "Dhul Hijjah"],
    ]);
    await month.selectOption("6");
    await page.getByLabel("Starting Hijri year").fill("1448");
    await page.getByLabel("Gregorian starting date").fill("2024-02-01");
    await page.getByLabel("Source of verification").fill("Verified fixture anchor");
    const reviewSetup = page.getByRole("button", { name: "Save authority", exact: true });
    await touchTarget(reviewSetup, width);
    await chooseDialog(page, () => reviewSetup.tap(), "Save calendar authority?", "Save authority", true);
    await page.getByText("28 Jumadil Akhir 1448", { exact: true }).waitFor();
    await page.getByText("Cities · Mangaluru", { exact: true }).waitFor();
    assert.equal(posts.length, 1);
    assert.equal(posts[0].reason, undefined);
    assert.equal(posts[0].calendarId, undefined);
    assert.equal(posts[0].maghribReferenceCityId, "geonames-1263780");
    assert.equal(posts[0].anchor.hijriMonth, 6);
    const canonicalUTC = await page.evaluate(() => new Intl.DateTimeFormat("en", { timeZone: "Etc/UTC" }).resolvedOptions().timeZone);
    assert.equal(posts[0].timeZone, canonicalUTC);
    assert.equal((await listHijriCalendars(db, Date.parse("2024-02-28"))).cities.length, 1);

    setDate("2024-02-29T18:00Z");
    await page.reload();
    await page.getByText(/With a confirmed sighting/).waitFor();
    await page.getByText(/without a confirmed sighting/).waitFor();
    await page.getByText("2 March 2024", { exact: true }).waitFor();
    const toggle = page.getByRole("switch", { name: "Moon sighting confirmed" });
    await touchTarget(toggle, width);
    const dialog = await chooseDialog(page, () => toggle.tap(), "Confirm moon sighting?");
    const bounds = await dialog.boundingBox();
    assert.ok(bounds.x >= 16 && bounds.x + bounds.width <= width - 16);
    assert.match(await dialog.innerText(), /1 Rajab 1448.*1 March 2024/);
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    await touchTarget(cancel, width);
    await cancel.tap();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(posts.length, 1);
    assert.equal(await toggle.getAttribute("aria-checked"), "false");
    await chooseDialog(page, () => toggle.tap(), "Confirm moon sighting?", "Save sighting", true);
    await page.getByText("Moon sighting saved.").waitFor();
    await page.getByText("Sighting confirmed", { exact: true }).waitFor();
    await page.getByText("1 March 2024", { exact: true }).waitFor();
    assert.equal(await page.getByText("2 March 2024", { exact: true }).count(), 0);
    await fitsViewport(page, width);

    setDate("2024-03-01T12:00Z");
    await page.reload();
    await page.getByText("1 Rajab 1448", { exact: true }).waitFor();
    const history = page.getByRole("button", { name: "Confirmation history" });
    await touchTarget(history, width);
    await history.tap();
    const withdraw = page.getByRole("button", { name: "Withdraw confirmation" });
    await withdraw.waitFor();
    await withdraw.tap();
    assert.equal(posts.length, 2);
    await page.getByLabel("Correction reason").fill("Authority withdrew the declaration");
    await chooseDialog(page, () => withdraw.tap(), "Withdraw confirmation?", "Withdraw sighting", true);
    await page.getByText("Confirmation withdrawn · 1448-06").waitFor();
    await page.getByText("Completing 30 days").waitFor();
    await fitsViewport(page, width);
  });
}

async function hasPersistedSession(waitForSignOut = false) {
  if (waitForSignOut) await new Promise((resolve) => setTimeout(resolve, 250));
  const key = "firebase:authUser:fixture-key:[DEFAULT]";
  if (localStorage.getItem(key)) return true;
  if (!(await indexedDB.databases()).some(({ name }) => name === "firebaseLocalStorageDb")) return false;
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("firebaseLocalStorageDb");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction("firebaseLocalStorage");
      const read = transaction.objectStore("firebaseLocalStorage").get(key);
      read.onsuccess = () => resolve(Boolean(read.result?.value));
      read.onerror = () => reject(read.error);
      transaction.oncomplete = () => db.close();
    };
  });
}

test("an API permission denial rechecks the profile and a changed role removes staff navigation", async (t) => {
  const { page } = await fixture(t, "admin", "2024-02-28T12:00Z");
  let role = "admin";
  let checks = 0;
  await page.route("**/api/auth/profile", (route) => {
    checks++;
    return route.fulfill({ json: { profile: { uid: "fixture-admin", role, status: "active" } } });
  });
  await page.route("**/api/qna/submissions-count", (route) => route.fulfill({ status: 403, json: { error: "Forbidden" } }));
  const rechecked = page.waitForResponse((response) => response.url().endsWith("/api/auth/profile") && checks >= 2);
  await page.goto(`${origin}/admin/calendar`);
  await page.getByRole("heading", { name: "Admin Panel" }).waitFor();
  await rechecked;
  assert.equal(await page.evaluate(hasPersistedSession), true);

  role = "user";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForURL(`${origin}/`);
  assert.equal(await page.evaluate(hasPersistedSession), true);
});

test("revoked and disabled sessions sign out and display the account error", async (t) => {
  for (const [status, error] of [[401, "Sign in again to continue"], [403, "Account is inactive or invalid"], [401, "Account is disabled"]]) {
    const { page } = await fixture(t, "admin", "2024-02-28T12:00Z");
    await page.route("**/api/auth/profile", (route) => route.fulfill({ status, json: { error } }));
    await page.goto(`${origin}/login`);
    await page.getByText(error, { exact: true }).waitFor();
    assert.equal(await page.evaluate(hasPersistedSession, true), false);
  }
});
