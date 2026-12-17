import { createHash } from "node:crypto";

export const QUESTION_OF_DAY_TIME_ZONE = "Asia/Kolkata";
export const QUESTION_OF_DAY_ROLLING_DAYS = 90;
const PUBLIC_QNA_STATUSES = [undefined, null, "active", "published"];
const hasPublicContentVisibility = (data) =>
  data &&
  [undefined, null, true, "public"].includes(data.visibility) &&
  data.isPublished !== false &&
  !data.deletedAt;

export function istDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: QUESTION_OF_DAY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .formatToParts(date)
    .reduce((result, part) => {
      if (part.type !== "literal") result[part.type] = part.value;
      return result;
    }, {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function dateNumber(dateKey) {
  const value = Date.parse(`${dateKey}T00:00:00Z`);
  return Number.isFinite(value) ? value : NaN;
}

export function isValidDateKey(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(dateNumber(value))
  );
}

export function normalizeDateKey(value, fallback = istDateKey()) {
  return isValidDateKey(value) ? value : fallback;
}

export function eligibleQuestion(data) {
  if (!data || !PUBLIC_QNA_STATUSES.includes(data.status) || !hasPublicContentVisibility(data))
    return false;
  return ["en", "kn"].some(
    (language) =>
      typeof data[`question_${language}`] === "string" &&
      data[`question_${language}`].trim() &&
      typeof data[`answer_${language}`] === "string" &&
      data[`answer_${language}`].trim(),
  );
}

export function localizedQuestion(data, language = "en") {
  const preferred = language === "kn" ? "kn" : "en";
  const alternative = preferred === "en" ? "kn" : "en";
  for (const current of [preferred, alternative]) {
    if (
      typeof data?.[`question_${current}`] === "string" &&
      data[`question_${current}`].trim() &&
      typeof data?.[`answer_${current}`] === "string" &&
      data[`answer_${current}`].trim()
    )
      return {
        language: current,
        question: data[`question_${current}`],
        answer: data[`answer_${current}`],
      };
  }
  return null;
}

export function selectQuestionOfDay(candidates, dateKey, recentIds = []) {
  const eligible = candidates.filter((candidate) =>
    eligibleQuestion(candidate.data),
  );
  if (!eligible.length) return null;
  const recent = new Set(recentIds);
  const fresh = eligible.filter((candidate) => !recent.has(candidate.id));
  const ordered = [...(fresh.length ? fresh : eligible)].sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  const digest = createHash("sha256")
    .update(`${dateKey}:${ordered.map(({ id }) => id).join(",")}`)
    .digest();
  return ordered[digest.readUInt32BE(0) % ordered.length];
}
