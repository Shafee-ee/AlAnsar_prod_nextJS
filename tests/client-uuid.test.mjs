import assert from "node:assert/strict";
import { test } from "node:test";
import { clientUuid } from "../src/lib/clientUuid.js";

test("clientUuid uses getRandomValues when randomUUID is unavailable", () => {
  const original = globalThis.crypto;
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { getRandomValues(bytes) { bytes.fill(0xab); return bytes; } },
  });
  try {
    const id = clientUuid();
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  } finally {
    Object.defineProperty(globalThis, "crypto", { configurable: true, value: original });
  }
});
