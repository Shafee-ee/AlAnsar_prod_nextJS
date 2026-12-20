import assert from "node:assert/strict";
import test from "node:test";
import { normalizeListeningProgress, QURAN_RECITATION_QUEUE, queueNeighbor } from "../src/lib/audioPlaybackState.js";

test("the default Quran queue is canonical and handles boundaries and repeat queue wrapping", () => {
  assert.deepEqual(QURAN_RECITATION_QUEUE, Array.from({ length: 114 }, (_, index) => index + 1));
  assert.equal(queueNeighbor(1, -1, "off"), null);
  assert.equal(queueNeighbor(1, -1, "queue"), 114);
  assert.equal(queueNeighbor(114, 1, "off"), null);
  assert.equal(queueNeighbor(114, 1, "queue"), 1);
  assert.equal(queueNeighbor(36, 1, "off"), 37);
  assert.equal(queueNeighbor(36, -1, "off"), 35);
  assert.equal(queueNeighbor(115, 1, "queue"), null);
});

test("listening progress accepts only valid local MP3Quran recitation metadata and positions", () => {
  const valid = {
    version: 1, surahNumber: 36, position: 18.25, duration: 910,
    url: "https://cdn.mp3quran.net/audio/mishary-alafasy/r1/036.mp3",
    metadata: { number: 36, canonicalName: "Ya-Sin", arabicName: "يس" },
  };
  assert.equal(normalizeListeningProgress(valid).position, 18.25);
  assert.equal(normalizeListeningProgress({ ...valid, position: -1 }), null);
  assert.equal(normalizeListeningProgress({ ...valid, position: 910 }), null);
  assert.equal(normalizeListeningProgress({ ...valid, duration: 0 }), null);
  assert.equal(normalizeListeningProgress({ ...valid, surahNumber: 115 }), null);
  assert.equal(normalizeListeningProgress({ ...valid, url: "https://example.invalid/36.mp3" }), null);
  assert.equal(normalizeListeningProgress({ ...valid, url: "http://cdn.mp3quran.net/036.mp3" }), null);
});
