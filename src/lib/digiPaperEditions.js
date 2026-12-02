export const editionTypes = ["weekly", "monthly", "special"];

export function supportsMonthFilter(type) {
  return type === "weekly" || type === "monthly";
}
