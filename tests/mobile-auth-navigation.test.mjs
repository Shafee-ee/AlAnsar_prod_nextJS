import assert from "node:assert/strict";
import test from "node:test";
import { normalizeDisplayName } from "../src/lib/profileDisplayName.js";
import { mobileAuthHref, mobileReturnTo } from "../src/app/app/features/auth/mobileAuthNavigation.js";

test("mobile auth restores allowed mobile destinations and account sections", () => {
  assert.equal(mobileReturnTo("/app/profile?section=submitted&lang=kn"), "/app/submitted");
  assert.equal(mobileReturnTo("/app/profile?section=saved"), "/app/saved");
  assert.equal(mobileReturnTo("/app/articles/a-work?category=Faith#text"), "/app/articles/a-work?category=Faith#text");
  assert.equal(mobileReturnTo("/app/articles/%E0%B2%85"), "/app/articles/%E0%B2%85");
  assert.equal(mobileReturnTo("/app/qna"), "/app/qna");
  assert.equal(mobileReturnTo("/app/staff"), "/app/staff");
  assert.equal(mobileReturnTo("/app/account-security"), "/app/account-security");
  assert.equal(mobileReturnTo("/app/delete-account"), "/app/delete-account");
  assert.equal(mobileReturnTo("/app/account-security/extra"), "/app/profile");
  const login = new URL(mobileAuthHref("login", "/app/profile?section=saved"), "https://local.invalid");
  assert.equal(login.pathname, "/app/login");
  assert.equal(login.searchParams.get("returnTo"), "/app/saved");
});

test("external destinations, legacy dashboards, auth loops and ambiguous paths fall back to the mobile profile", () => {
  for (const value of [
    undefined, "", "/login", "/signup", "/dashboard", "/admin", "/app/login", "/app/register",
    "https://evil.invalid/app/profile", "//evil.invalid/app/profile", "javascript:alert(1)",
    "/app/../dashboard", "/app/../app/profile", "/app/%2e%2e/login", "/app\\..\\dashboard",
    "/app/articles/%2F%2Fevil.invalid", "/app/articles/%5c%5cevil.invalid", "/app/digipaper/%252f",
    "/app/articles/..", "/app%2fprofile", "/app/not-a-route", "/app/profile?section=admin", "/app\n",
  ]) {
    assert.equal(mobileReturnTo(value), "/app/profile", JSON.stringify(value));
  }
});

test("display names accept Kannada and normalized spacing and reject invalid input", () => {
  assert.equal(normalizeDisplayName("  Safiya   Rahman  "), "Safiya Rahman");
  assert.equal(normalizeDisplayName("ಫಾತಿಮಾ  ಅಲಿ"), "ಫಾತಿಮಾ ಅಲಿ");
  assert.equal(normalizeDisplayName("Jose\u0301"), "José");
  for (const value of ["", " ", "A\nB", "x".repeat(81), null, 5]) assert.equal(normalizeDisplayName(value), null);
});

test("mobile sign-in preserves submission and Q&A reader destinations", () => {
  assert.equal(mobileReturnTo("/app/submitted/aw_123"), "/app/submitted/aw_123");
  assert.equal(mobileReturnTo("/app/qna?answer=wq_aw_123"), "/app/qna?answer=wq_aw_123");
  assert.equal(mobileReturnTo("/app/submitted/%2fother-user"), "/app/profile");
});

test("mobile authentication restores protected Ustaad assignment routes and their queue position", () => {
  assert.equal(mobileReturnTo("/app/staff/assignments?bucket=revisions&page=2"), "/app/staff/assignments?bucket=revisions&page=2");
  assert.equal(mobileReturnTo("/app/staff/assignments/aw_fixture?bucket=drafts"), "/app/staff/assignments/aw_fixture?bucket=drafts");
  assert.equal(mobileReturnTo("/app/staff/assignments/a%2Fb"), "/app/profile");
  assert.equal(mobileReturnTo("/app/staff/assignments/a/extra"), "/app/profile");
});
