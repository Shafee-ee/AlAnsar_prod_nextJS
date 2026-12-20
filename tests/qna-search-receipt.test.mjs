import assert from "node:assert/strict";
import test from "node:test";
import { createQnaSearchReceipt, verifyQnaSearchReceipt } from "../src/lib/qnaSearchReceipt.js";

process.env.REGISTRATION_OTP_SECRET = Buffer.alloc(32, 41).toString("hex");

test("search receipt binds a successful search to a normalized question and expires", () => {
  const now = 1_800_000_000_000;
  const receipt = createQnaSearchReceipt("  Can I pray?  ", now);
  assert.ok(verifyQnaSearchReceipt(receipt, "can i pray", now));
  assert.equal(verifyQnaSearchReceipt(receipt, "Can I fast?", now), null);
  assert.equal(verifyQnaSearchReceipt(receipt, "Can I pray?", now + 30 * 60 * 1000), null);
});

test("search receipt rejects tampering and replay payload shape", () => {
  const receipt = createQnaSearchReceipt("Can I pray?", 1_800_000_000_000);
  assert.equal(verifyQnaSearchReceipt(`${receipt}x`, "Can I pray?", 1_800_000_000_001), null);
  assert.equal(verifyQnaSearchReceipt("not-a-receipt", "Can I pray?", 1_800_000_000_001), null);
});
