export function qnaSubmissionMatches(data) {
  if (!data || data.success === false || data.noMatch) return [];
  const candidates = [
    ...(Array.isArray(data?.suggestions) ? data.suggestions : []),
    ...(data?.bestMatch ? [data.bestMatch] : []),
    ...(Array.isArray(data?.related) ? data.related : []),
  ];
  const seen = new Set();
  return candidates.filter((item) => {
    if (!item || typeof item.id !== "string" || !item.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return Boolean(typeof item.question === "string" && item.question.trim());
  }).slice(0, 5);
}

export function hasQnaSubmissionInsufficiencyConfirmation(body) {
  return body?.answersInsufficient === true;
}
