import assert from "node:assert/strict";
import test from "node:test";
import { DEVOTIONAL_STATUS } from "../src/lib/devotionalValidation.js";
import { devotionalPublicationTargetStatus } from "../src/lib/devotionalPublicationStatus.js";

test("targeted release activation maps each action to its persisted devotional status", () => {
  assert.equal(devotionalPublicationTargetStatus("publish"), DEVOTIONAL_STATUS.PUBLISHED);
  assert.equal(devotionalPublicationTargetStatus("unpublish"), DEVOTIONAL_STATUS.UNPUBLISHED);
  assert.equal(devotionalPublicationTargetStatus("archive"), DEVOTIONAL_STATUS.ARCHIVED);
  assert.equal(devotionalPublicationTargetStatus("unknown"), null);
});
