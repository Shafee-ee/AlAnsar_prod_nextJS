import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_COLOUR_THEME, COLOUR_THEME_CHOICES, resolveAppearancePreference, resolveColourTheme } from "../src/app/app/appearancePalettes.js";
import { MOBILE_PREFERENCE_KEYS, readMobilePreference, writeMobilePreference } from "../src/app/app/mobilePreferences.js";

test("existing Light, Dark and System appearance preferences remain valid", () => {
  for (const value of ["light", "dark", "system"]) assert.equal(resolveAppearancePreference(value), value);
  assert.equal(resolveAppearancePreference(null), "system");
  assert.equal(resolveAppearancePreference("invalid"), "system");
});

test("colour theme safely defaults to the registered Al Ansar Blue palette", () => {
  assert.equal(DEFAULT_COLOUR_THEME, "al-ansar-blue");
  assert.deepEqual(COLOUR_THEME_CHOICES, [DEFAULT_COLOUR_THEME]);
  assert.equal(resolveColourTheme(null), DEFAULT_COLOUR_THEME);
  assert.equal(resolveColourTheme("invalid"), DEFAULT_COLOUR_THEME);
  assert.equal(resolveColourTheme(DEFAULT_COLOUR_THEME), DEFAULT_COLOUR_THEME);
});

test("appearance and colour theme preferences use independent persistent keys", () => {
  const values = new Map();
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) } };
  try {
    writeMobilePreference("appearance", "dark");
    writeMobilePreference("colourTheme", DEFAULT_COLOUR_THEME);
    assert.equal(MOBILE_PREFERENCE_KEYS.appearance, "alansar-app-appearance");
    assert.equal(MOBILE_PREFERENCE_KEYS.colourTheme, "alansar-app-colour-theme");
    assert.equal(readMobilePreference("appearance"), "dark");
    assert.equal(readMobilePreference("colourTheme"), DEFAULT_COLOUR_THEME);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
