import test from "node:test";
import assert from "node:assert/strict";
import { advanceAlignment, createAlignmentState } from "../src/app/app/features/qibla/qiblaAlignment.js";

test("emits one approach pulse at fifteen degrees and confirms after stable three-degree alignment", () => {
  let state = createAlignmentState();
  let result = advanceAlignment(state, 15, 0); state = result.state;
  assert.deepEqual(result.events, ["approach"]);
  assert.equal(result.phase, "approaching");
  result = advanceAlignment(state, 3, 100); state = result.state;
  assert.deepEqual(result.events, []);
  result = advanceAlignment(state, 2, 600);
  assert.deepEqual(result.events, ["confirm"]);
  assert.equal(result.phase, "aligned");
});

test("does not repeat pulses until the user deliberately moves away and realigns", () => {
  let state = createAlignmentState();
  let result = advanceAlignment(state, 10, 0); state = result.state;
  assert.deepEqual(result.events, ["approach"]);
  result = advanceAlignment(state, 2, 500); state = result.state;
  assert.deepEqual(result.events, []);
  result = advanceAlignment(state, 2, 1000); state = result.state;
  assert.deepEqual(result.events, ["confirm"]);
  result = advanceAlignment(state, 17, 700); state = result.state;
  assert.deepEqual(result.events, []);
  assert.equal(result.phase, "aligned");
  result = advanceAlignment(state, 19, 800); state = result.state;
  assert.equal(result.phase, "searching");
  result = advanceAlignment(state, 14, 900);
  assert.deepEqual(result.events, ["approach"]);
});
