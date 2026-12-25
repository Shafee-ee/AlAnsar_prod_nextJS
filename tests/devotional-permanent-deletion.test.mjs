import assert from "node:assert/strict";
import test from "node:test";
import { permanentDeletionEligibility } from "../src/lib/devotionalDeletionEligibility.js";

const draft = { status: "draft", publishedRevision: null, publishedAt: null, publishedBy: null, unpublishedAt: null, unpublishedBy: null };

test("permanent deletion eligibility permits never-published drafts and archived entries", () => {
  assert.equal(permanentDeletionEligibility({ entry: draft }).eligible, true);
  assert.equal(permanentDeletionEligibility({ entry: { ...draft, status: "archived" } }).eligible, true);
});

test("permanent deletion eligibility rejects non-draft states and all publication history", () => {
  assert.equal(permanentDeletionEligibility({ entry: { ...draft, status: "published" } }).code, "STATUS_NOT_ELIGIBLE");
  for (const history of [{ publishedRevision: "rev_1" }, { publishedAt: {} }, { publishedBy: "staff" }, { unpublishedAt: {} }, { unpublishedBy: "staff" }]) {
    assert.equal(permanentDeletionEligibility({ entry: { ...draft, ...history } }).code, "PUBLICATION_HISTORY");
  }
});

test("permanent deletion eligibility rejects current or historical release references and publication audit history", () => {
  assert.equal(permanentDeletionEligibility({ entry: draft, releaseItems: [{ exists: true }] }).code, "RELEASE_REFERENCE");
  assert.equal(permanentDeletionEligibility({ entry: draft, audits: [{ event: "devotional_published" }] }).code, "PUBLICATION_HISTORY");
  assert.equal(permanentDeletionEligibility({ entry: draft, audits: [{ event: "devotional_unpublished" }] }).code, "PUBLICATION_HISTORY");
});
