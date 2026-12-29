export const DEFAULT_BAITH_BACKGROUND_COLOR = "#B9D1F0";
export const BAITH_BACKGROUND_PRESETS = Object.freeze([
  { name: "Red", color: "#F2B8B5" },
  { name: "Orange", color: "#F2C49A" },
  { name: "Yellow", color: "#F1DF91" },
  { name: "Green", color: "#B9D9B4" },
  { name: "Blue", color: DEFAULT_BAITH_BACKGROUND_COLOR },
  { name: "Indigo", color: "#C2C4E7" },
  { name: "Violet", color: "#D2BCE5" },
]);

export function resolveBaithBackgroundColor(row, side) {
  const field = side === "left" ? "backgroundColorLeft" : "backgroundColorRight";
  return row?.[field] ?? (row?.chorus ? DEFAULT_BAITH_BACKGROUND_COLOR : undefined);
}
