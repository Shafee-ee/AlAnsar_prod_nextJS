import test from "node:test";
import assert from "node:assert/strict";
import { canCompleteStartup, createStartupState, startupAction } from "../src/app/app/startupState.js";

test("startup can complete as soon as essential local providers are ready", () => {
  const state = createStartupState();
  assert.equal(canCompleteStartup(state, true), true);
  assert.equal(startupAction(state, "complete").status, "hidden");
});

test("skip and hold-to-pause are explicit state transitions", () => {
  const paused = startupAction(createStartupState(), "pause");
  assert.equal(canCompleteStartup(paused, true), false);
  assert.equal(startupAction(paused, "resume").paused, false);
  assert.equal(startupAction(paused, "skip").status, "hidden");
});
