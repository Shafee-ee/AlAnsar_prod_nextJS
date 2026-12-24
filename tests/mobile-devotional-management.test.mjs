import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { mobileAccountPaths, mobileReturnTo } from "../src/app/app/features/auth/mobileAuthNavigation.js";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("devotional management is an allowed mobile app destination", async () => {
  assert.equal(mobileAccountPaths.devotionalManagement, "/app/devotionals/manage");
  assert.equal(mobileReturnTo("/app/devotionals/manage"), "/app/devotionals/manage");
  const profile = await read("../src/app/app/features/account/MobileProfileScreen.jsx");
  assert.match(profile, /href=\{mobileAccountPaths\.devotionalManagement\}/);
});

test("mobile management reuses protected entry, lifecycle and topic APIs", async () => {
  const screen = await read("../src/app/app/features/devotionals/ManageDevotionalsScreen.jsx");
  assert.match(screen, /staffOnly/);
  assert.match(screen, /\/api\/admin\/devotionals/);
  assert.match(screen, /\/publication/);
  assert.match(screen, /action === "restore" \? "lifecycle" : "publication"/);
  assert.match(screen, /\/topics/);
  assert.match(screen, /confirmEntries: true/);
  assert.match(screen, /JSON\.stringify\(action === "restore" \? \{ action, expectedContentRevision: item\.contentRevision \}/);
});

test("mobile screen has bilingual, theme-aware rounded app styling without desktop admin embedding", async () => {
  const screen = await read("../src/app/app/features/devotionals/ManageDevotionalsScreen.jsx");
  assert.match(screen, /en: \{/);
  assert.match(screen, /kn: \{/);
  assert.match(screen, /rounded-\[24px\]/);
  assert.match(screen, /var\(--mobile-surface\)/);
  assert.doesNotMatch(screen, /DevotionalReleasePanel|DevotionalBulkImport|OpenAzkarImportPanel|EditorialModeration/);
});
