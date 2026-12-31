const ARABIC_SCRIPT = /\p{Script=Arabic}/u;
const LETTER = /\p{Letter}/u;

export function countArabicLetters(value = "") {
  return Array.from(String(value)).reduce((count, character) => count + (ARABIC_SCRIPT.test(character) && LETTER.test(character) ? 1 : 0), 0);
}

/** Keep the user's saved size as the baseline and adapt only the rendered Dua size. */
export function adaptiveDuaFontSize(preferredSize, arabicText = "") {
  const baseline = Number.isFinite(preferredSize) ? preferredSize : 26;
  const letterCount = countArabicLetters(arabicText);
  const factor = letterCount < 150 ? 1.12 : letterCount > 600 ? 0.9 : 1;
  return Math.min(46, Math.max(18, Math.round(baseline * factor * 10) / 10));
}
