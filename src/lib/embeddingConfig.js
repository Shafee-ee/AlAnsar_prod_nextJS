export function isQnaEmbeddingFixtureEnabled(env = process.env) {
  if (env.NODE_ENV === "production" && env.QNA_EMBEDDING_FIXTURE === "true") {
    throw new Error("QNA_EMBEDDING_FIXTURE is forbidden in production");
  }

  return env.QNA_EMBEDDING_FIXTURE === "true";
}
