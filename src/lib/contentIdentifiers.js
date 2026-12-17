export const BOOKMARK_TYPES = Object.freeze(["qna", "article", "digipaper", "devotional", "quran"]);

export function isContentId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 240
    && value === value.trim() && value !== "." && value !== ".."
    && !/^__.*__$/.test(value) && !/[/%\\\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
}
