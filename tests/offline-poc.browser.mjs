import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

const BASE_URL = process.env.OFFLINE_POC_TEST_URL || "http://127.0.0.1:3000";
const route = `${BASE_URL}/app/offline-poc`;
const userDataDir = await mkdtemp(`${tmpdir()}/alansar-offline-poc-`);
const context = await chromium.launchPersistentContext(userDataDir, {
  headless: true,
  viewport: { width: 390, height: 844 },
});
const page = await context.newPage();

try {
  await page.goto(route, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Synthetic local reader" }).waitFor();
  await page.getByText("synthetic-v1", { exact: true }).waitFor();
  assert.match(await page.locator("body").innerText(), /IndexedDB\s+Available/);

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText(/controlling/).waitFor();
  await page.getByText("Ready", { exact: true }).waitFor();
  const cacheState = await page.evaluate(async () => {
    const cacheNames = await caches.keys();
    const cache = await caches.open("sc002-offline-entry-shell-v1");
    const paths = (await cache.keys()).map((request) => new URL(request.url).pathname);
    const registrations = await navigator.serviceWorker.getRegistrations();
    return { cacheNames, paths, scopes: registrations.map(({ scope }) => scope) };
  });
  assert.ok(cacheState.cacheNames.includes("sc002-offline-entry-shell-v1"));
  assert.ok(cacheState.paths.includes("/sc002-offline-entry.html"));
  assert.ok(cacheState.paths.includes("/app/offline-poc"));
  assert.equal(cacheState.paths.some((path) => path.startsWith("/api/") || path === "/app"), false);
  assert.equal(cacheState.scopes.some((scope) => scope.endsWith("/app/offline-poc")), false);
  await page.getByRole("button", { name: "Check service-worker update" }).click();
  await page.getByText("Service-worker update check completed.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("heading", { name: "Synthetic Entry Two" }).waitFor();
  await page.getByLabel("POC language").selectOption("kn");
  await page.getByLabel("POC background").selectOption("dark");

  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText("Offline", { exact: true }).waitFor();
  await page.getByRole("heading", { name: "ಕೃತಕ ನಮೂದು ಎರಡು" }).waitFor();
  assert.match(await page.locator("body").innerText(), /IndexedDB\s+Available/);
  assert.match(await page.locator("body").innerText(), /synthetic-v1/);

  const appEntry = await context.newPage();
  await appEntry.goto(`${BASE_URL}/app`, { waitUntil: "domcontentloaded" });
  await appEntry.getByRole("heading", { name: "Offline mode" }).waitFor();
  await appEntry.getByText("Prepared locally (synthetic-v1)", { exact: true }).waitFor();
  await appEntry.getByRole("link", { name: "Open local reader" }).click();
  await appEntry.getByRole("heading", { name: "ಕೃತಕ ನಮೂದು ಎರಡು" }).waitFor();
  await appEntry.close();

  await context.close();
  const restarted = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    viewport: { width: 390, height: 844 },
  });
  await restarted.setOffline(true);
  const restartedPage = await restarted.newPage();
  await restartedPage.goto(`${BASE_URL}/app`, { waitUntil: "domcontentloaded" });
  await restartedPage.getByRole("heading", { name: "Offline mode" }).waitFor();
  await restartedPage.getByText("Prepared locally (synthetic-v1)", { exact: true }).waitFor();
  await restartedPage.getByRole("link", { name: "Open local reader" }).click();
  await restartedPage.getByRole("heading", { name: "ಕೃತಕ ನಮೂದು ಎರಡು" }).waitFor();
  await restarted.close();

  const recovery = await chromium.launchPersistentContext(userDataDir, {
    headless: true,
    viewport: { width: 390, height: 844 },
  });
  await recovery.setOffline(false);
  const recoveryPage = await recovery.newPage();
  await recoveryPage.goto(route, { waitUntil: "domcontentloaded" });
  await recoveryPage.getByText("Synthetic dataset synchronized successfully.", { exact: true }).waitFor();
  await recoveryPage.getByRole("button", { name: "Remove local POC data" }).click();
  await recoveryPage.getByText(/POC IndexedDB data, cache and service worker removed/).waitFor();
  await recoveryPage.goto(`${BASE_URL}/sc002-offline-entry.html`, { waitUntil: "domcontentloaded" });
  await recoveryPage.getByText("Not prepared — open the reader online first", { exact: true }).waitFor();
  await recovery.close();
} finally {
  await context.close().catch(() => {});
  await rm(userDataDir, { recursive: true, force: true });
}

console.log("Offline POC Chromium verification passed: online download, offline reload, restart, recovery and removal");
