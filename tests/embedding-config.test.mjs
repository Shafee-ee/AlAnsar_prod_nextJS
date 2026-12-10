import test from "node:test";
import assert from "node:assert/strict";
import { isQnaEmbeddingFixtureEnabled } from "../src/lib/embeddingConfig.js";

test("Q&A embedding fixtures fail closed in production", () => {
  assert.throws(
    () => isQnaEmbeddingFixtureEnabled({ NODE_ENV: "production", QNA_EMBEDDING_FIXTURE: "true" }),
    /forbidden in production/,
  );
  assert.equal(isQnaEmbeddingFixtureEnabled({ NODE_ENV: "test", QNA_EMBEDDING_FIXTURE: "true" }), true);
  assert.equal(isQnaEmbeddingFixtureEnabled({ NODE_ENV: "production", QNA_EMBEDDING_FIXTURE: "false" }), false);
});
