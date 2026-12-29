import test from "node:test";
import assert from "node:assert/strict";
import { BAITH_BACKGROUND_PRESETS, DEFAULT_BAITH_BACKGROUND_COLOR, resolveBaithBackgroundColor } from "../src/lib/moulidColors.js";

test("Baith colour presets include reset and the seven requested pastel colours", () => {
  assert.equal(DEFAULT_BAITH_BACKGROUND_COLOR, "#B9D1F0");
  assert.deepEqual(BAITH_BACKGROUND_PRESETS.map(({ name }) => name), ["Red", "Orange", "Yellow", "Green", "Blue", "Indigo", "Violet"]);
  assert.equal(BAITH_BACKGROUND_PRESETS.find(({ name }) => name === "Blue").color, DEFAULT_BAITH_BACKGROUND_COLOR);
});

test("normal Baith is uncoloured and chorus Baith defaults to AlAnsar blue", () => {
  assert.equal(resolveBaithBackgroundColor({ chorus: false }, "right"), undefined);
  assert.equal(resolveBaithBackgroundColor({ chorus: false }, "left"), undefined);
  assert.equal(resolveBaithBackgroundColor({ chorus: true }, "right"), DEFAULT_BAITH_BACKGROUND_COLOR);
  assert.equal(resolveBaithBackgroundColor({ chorus: true }, "left"), DEFAULT_BAITH_BACKGROUND_COLOR);
});

test("explicit colours override chorus defaults and reset returns to the chorus-dependent default", () => {
  const custom = "#F2C49A";
  assert.equal(resolveBaithBackgroundColor({ chorus: false, backgroundColorRight: custom }, "right"), custom);
  assert.equal(resolveBaithBackgroundColor({ chorus: true, backgroundColorLeft: custom }, "left"), custom);
  assert.equal(resolveBaithBackgroundColor({ chorus: true, backgroundColorRight: null }, "right"), DEFAULT_BAITH_BACKGROUND_COLOR);
  assert.equal(resolveBaithBackgroundColor({ chorus: false, backgroundColorLeft: null }, "left"), undefined);
});
