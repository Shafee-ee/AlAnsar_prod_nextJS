export const DEFAULT_COLOUR_THEME = "al-ansar-blue";

// Register a palette ID here and its light/dark semantic tokens in globals.css.
export const COLOUR_THEME_CHOICES = Object.freeze([DEFAULT_COLOUR_THEME]);

const appearanceChoices = new Set(["light", "dark", "system"]);
const colourThemeChoices = new Set(COLOUR_THEME_CHOICES);

export function resolveAppearancePreference(value) {
  return appearanceChoices.has(value) ? value : "system";
}

export function resolveColourTheme(value) {
  return colourThemeChoices.has(value) ? value : DEFAULT_COLOUR_THEME;
}
