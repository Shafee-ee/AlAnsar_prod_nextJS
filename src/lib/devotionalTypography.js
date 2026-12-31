const ARABIC_SCRIPT = /\p{Script=Arabic}/u;
const LETTER = /\p{Letter}/u;
export const FULL_PAGE_DEVOTIONAL_CATEGORY_IDS = Object.freeze([
  "adkar", "dua", "swalath", "prayer", "qasida-baith", "rathib-mala", "jalsa", "hajj-umrah", "ramadan", "zakat",
]);

export function isFullPageDevotionalCategory(categoryId) {
  return FULL_PAGE_DEVOTIONAL_CATEGORY_IDS.includes(categoryId);
}

export function countArabicLetters(value = "") {
  return Array.from(String(value)).reduce((count, character) => count + (ARABIC_SCRIPT.test(character) && LETTER.test(character) ? 1 : 0), 0);
}

export function isShortArabicPassage(value = "") {
  return countArabicLetters(value) < 150;
}

/** Keep the user's saved size as the baseline and adapt only the rendered reader size. */
export function adaptiveDevotionalFontSize(preferredSize, arabicText = "") {
  const baseline = Number.isFinite(preferredSize) ? preferredSize : 26;
  const letterCount = countArabicLetters(arabicText);
  const factor = letterCount < 150 ? 1.3 : letterCount > 500 ? 0.9 : 1;
  return Math.min(46, Math.max(18, Math.round(baseline * factor * 10) / 10));
}
