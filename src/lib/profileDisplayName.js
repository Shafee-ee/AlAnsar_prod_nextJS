export const MAX_DISPLAY_NAME_LENGTH = 80;

export function normalizeDisplayName(value) {
  if (typeof value !== "string" || /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(value)) return null;
  const name = value.normalize("NFC").trim().replace(/\p{Zs}+/gu, " ");
  return name.length > 0 && name.length <= MAX_DISPLAY_NAME_LENGTH ? name : null;
}
