import test from "node:test";
import assert from "node:assert/strict";
import { quranMarkerBoundary } from "../src/lib/quranReadingMarker.js";

test("a boundary between visual lines can carry a spanning indicator in the inter-line space", () => {
  const boundary = quranMarkerBoundary({ top: 100, bottom: 148, height: 48 }, { top: 150 }, 28);
  assert.deepEqual(boundary, { top: 149, spanning: true });
});

test("a boundary midway through a visual line gets a short margin fallback", () => {
  const boundary = quranMarkerBoundary({ top: 100, bottom: 148, height: 48 }, { top: 100 }, 28);
  assert.deepEqual(boundary, { top: 137.8, spanning: false });
});

test("the final Ayah boundary stays short when no following visual line exists", () => {
  const boundary = quranMarkerBoundary({ top: 100, bottom: 148, height: 48 }, null, 28);
  assert.deepEqual(boundary, { top: 137.8, spanning: false });
});

test("invalid rendered boundaries are ignored", () => {
  assert.equal(quranMarkerBoundary(null, { top: 150 }, 28), null);
  assert.equal(quranMarkerBoundary({ top: Number.NaN, bottom: 100, height: 20 }, null, 28), null);
});
