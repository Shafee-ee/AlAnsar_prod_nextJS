import { displayedSurahAyahText, hasSurahOpeningBismillah, surahOpeningBismillah } from "../../../../../lib/quranSurahOpening.js";

export function versePresentation(ayah) {
  const heading = ayah.number === 1 ? `سورة ${ayah.surahNameAr}` : null;
  let opening = null;
  let text = displayedSurahAyahText(ayah.surah, ayah);
  if (heading && hasSurahOpeningBismillah(ayah.surah)) {
    opening = surahOpeningBismillah();
    // The retained 95:1 and 97:1 prefixes include a shadda on the initial ba.
    const variant = opening.replace("بِ", "بِّ");
    if (ayah.text.startsWith(variant + " ")) {
      opening = variant;
      text = ayah.text.slice(variant.length + 1);
    }
  }
  const split = text.lastIndexOf(" ") + 1;
  return { heading, opening, body: text.slice(0, split), lastWord: text.slice(split) };
}
