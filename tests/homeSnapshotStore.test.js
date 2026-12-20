import test from "node:test";
import assert from "node:assert/strict";
import { createHomeSnapshotStore } from "../src/app/app/features/home/homeSnapshotStore.js";

test("homepage snapshot refreshes deduplicate concurrent requests and retain prior data on failure", async () => {
  const store = createHomeSnapshotStore();
  let calls = 0;
  let finish;
  const request = () => {
    calls += 1;
    return new Promise((resolve) => { finish = resolve; });
  };

  const first = store.refresh("question:en", request, 60_000, true);
  const duplicate = store.refresh("question:en", request, 60_000, true);
  assert.equal(calls, 1);
  finish({ id: "q1" });
  await Promise.all([first, duplicate]);

  const refresh = await store.refresh("question:en", async () => { throw new Error("offline"); }, 0, true);
  assert.equal(refresh.data.id, "q1");
  assert.equal(refresh.hasData, true);
  assert.equal(refresh.loading, false);
  assert.match(refresh.error.message, /offline/);
});

test("fresh snapshots skip requests and language identities remain independent", async () => {
  const store = createHomeSnapshotStore();
  await store.refresh("question:en", async () => ({ text: "English" }), 60_000);
  let calls = 0;
  await store.refresh("question:en", async () => { calls += 1; return {}; }, 60_000);
  await store.refresh("question:kn", async () => ({ text: "ಕನ್ನಡ" }), 60_000);
  assert.equal(calls, 0);
  assert.equal(store.getSnapshot("question:en").data.text, "English");
  assert.equal(store.getSnapshot("question:kn").data.text, "ಕನ್ನಡ");
});

test("expired snapshots remain visible while background refresh runs and replace only on success", async () => {
  const store = createHomeSnapshotStore();
  await store.refresh("articles:en", async () => ["old"], 60_000);
  let finish;
  const staleRefresh = store.refresh("articles:en", () => new Promise((resolve) => { finish = resolve; }), 0);
  assert.deepEqual(store.getSnapshot("articles:en").data, ["old"]);
  assert.equal(store.getSnapshot("articles:en").loading, true);
  finish(["new"]);
  await staleRefresh;
  assert.deepEqual(store.getSnapshot("articles:en").data, ["new"]);
});

test("snapshot and UI state maps remain bounded", async () => {
  const store = createHomeSnapshotStore();
  for (let index = 0; index < 25; index += 1) {
    await store.refresh(`public:${index}`, async () => index, 60_000);
    store.setUiState(`view:${index}`, index);
  }
  assert.equal(store.getSnapshot("public:0").hasData, false);
  assert.equal(store.getSnapshot("public:24").data, 24);
  assert.equal(store.getUiState("view:0", "missing"), "missing");
  assert.equal(store.getUiState("view:24"), 24);
});
