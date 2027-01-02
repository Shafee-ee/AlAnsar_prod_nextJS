import assert from "node:assert/strict";
import test from "node:test";
import { completedProgressMatches, readDeferredListeningProgress, LISTENING_PROGRESS_KEY } from "../src/lib/audioPlaybackState.js";
import { createInitialAudioSessionState, reduceAudioSessionState, shouldRenderAudioPlayer } from "../src/lib/audioSessionState.js";

const saved = {
  version: 1, surahNumber: 36, position: 21, duration: 900,
  url: "https://cdn.mp3quran.net/audio/mishary-alafasy/r1/036.mp3",
  metadata: { number: 36, canonicalName: "Ya-Sin", arabicName: "يس" },
};
const recitation = { kind: "recitation", surahNumber: 36, url: saved.url, title: "Ya-Sin" };

test("startup and reload keep saved Quran progress deferred with no active player", () => {
  const deferred = readDeferredListeningProgress(JSON.stringify(saved));
  const initial = createInitialAudioSessionState();
  assert.equal(deferred.position, 21);
  assert.equal(deferred.surahNumber, 36);
  assert.deepEqual(initial, { track: null, status: "idle", visible: false, expanded: false });
  assert.equal(shouldRenderAudioPlayer(initial), false);
  assert.equal(LISTENING_PROGRESS_KEY, "alansar-quran-listening-progress-v1");
  assert.equal(shouldRenderAudioPlayer(createInitialAudioSessionState()), false, "a reload starts hidden again");
});

test("explicit resume activates the session and pause keeps the player visible", () => {
  let state = createInitialAudioSessionState();
  state = reduceAudioSessionState(state, { type: "play-request", track: recitation, status: "loading" });
  assert.equal(shouldRenderAudioPlayer(state), true);
  state = reduceAudioSessionState(state, { type: "status", status: "playing" });
  state = reduceAudioSessionState(state, { type: "status", status: "paused" });
  assert.equal(state.status, "paused");
  assert.equal(shouldRenderAudioPlayer(state), true);
});

test("navigation and provider state updates cannot reopen a closed session", () => {
  let state = reduceAudioSessionState(createInitialAudioSessionState(), { type: "play-request", track: recitation, status: "playing" });
  state = reduceAudioSessionState(state, { type: "close" });
  const afterNavigation = state;
  state = reduceAudioSessionState(state, { type: "status", status: "paused" });
  assert.equal(shouldRenderAudioPlayer(state), false);
  assert.equal(state.track, null);
  assert.equal(state.visible, false);
  assert.notEqual(state, afterNavigation, "late status update is harmless to visibility");
});

test("automatic queue advancement retains an active visible session", () => {
  let state = reduceAudioSessionState(createInitialAudioSessionState(), { type: "play-request", track: recitation, status: "playing" });
  const next = { kind: "recitation", surahNumber: 37, url: "https://cdn.mp3quran.net/audio/mishary-alafasy/r1/037.mp3" };
  state = reduceAudioSessionState(state, { type: "track", track: next });
  assert.equal(state.track.surahNumber, 37);
  assert.equal(shouldRenderAudioPlayer(state), true);
});

test("completion clears only matching recitation progress and hides the terminal session", () => {
  assert.equal(completedProgressMatches(saved, recitation), true);
  assert.equal(completedProgressMatches(saved, { ...recitation, surahNumber: 37 }), false);
  assert.equal(completedProgressMatches(saved, { kind: "radio", url: saved.url }), false);
  const terminal = reduceAudioSessionState({ ...createInitialAudioSessionState(), track: recitation, visible: true }, { type: "complete" });
  assert.equal(shouldRenderAudioPlayer(terminal), false);
});

test("Quran Radio explicitly opens and can close without Quran progress identity", () => {
  const radio = { kind: "radio", title: "Quran Radio", url: "https://radio.example/stream" };
  let state = reduceAudioSessionState(createInitialAudioSessionState(), { type: "play-request", track: radio, status: "playing" });
  assert.equal(shouldRenderAudioPlayer(state), true);
  assert.equal(completedProgressMatches(saved, radio), false);
  state = reduceAudioSessionState(state, { type: "close" });
  assert.equal(shouldRenderAudioPlayer(state), false);
});
