const canonicalNames = [
  "Al-Fatihah", "Al-Baqarah", "Ali 'Imran", "An-Nisa", "Al-Ma'idah", "Al-An'am", "Al-A'raf", "Al-Anfal", "At-Tawbah", "Yunus",
  "Hud", "Yusuf", "Ar-Ra'd", "Ibrahim", "Al-Hijr", "An-Nahl", "Al-Isra", "Al-Kahf", "Maryam", "Ta-Ha",
  "Al-Anbiya", "Al-Hajj", "Al-Mu'minun", "An-Nur", "Al-Furqan", "Ash-Shu'ara", "An-Naml", "Al-Qasas", "Al-Ankabut", "Ar-Rum",
  "Luqman", "As-Sajdah", "Al-Ahzab", "Saba", "Fatir", "Ya-Sin", "As-Saffat", "Sad", "Az-Zumar", "Ghafir",
  "Fussilat", "Ash-Shura", "Az-Zukhruf", "Ad-Dukhan", "Al-Jathiyah", "Al-Ahqaf", "Muhammad", "Al-Fath", "Al-Hujurat", "Qaf",
  "Adh-Dhariyat", "At-Tur", "An-Najm", "Al-Qamar", "Ar-Rahman", "Al-Waqi'ah", "Al-Hadid", "Al-Mujadilah", "Al-Hashr", "Al-Mumtahanah",
  "As-Saff", "Al-Jumu'ah", "Al-Munafiqun", "At-Taghabun", "At-Talaq", "At-Tahrim", "Al-Mulk", "Al-Qalam", "Al-Haqqah", "Al-Ma'arij",
  "Nuh", "Al-Jinn", "Al-Muzzammil", "Al-Muddaththir", "Al-Qiyamah", "Al-Insan", "Al-Mursalat", "An-Naba", "An-Nazi'at", "Abasa",
  "At-Takwir", "Al-Infitar", "Al-Mutaffifin", "Al-Inshiqaq", "Al-Buruj", "At-Tariq", "Al-A'la", "Al-Ghashiyah", "Al-Fajr", "Al-Balad",
  "Ash-Shams", "Al-Layl", "Ad-Duha", "Ash-Sharh", "At-Tin", "Al-Alaq", "Al-Qadr", "Al-Bayyinah", "Az-Zalzalah", "Al-Adiyat",
  "Al-Qari'ah", "At-Takathur", "Al-Asr", "Al-Humazah", "Al-Fil", "Quraysh", "Al-Ma'un", "Al-Kawthar", "Al-Kafirun", "An-Nasr",
  "Al-Masad", "Al-Ikhlas", "Al-Falaq", "An-Nas",
];

const commonAliases = {
  1: ["Al-Faatiha", "Al-Fatiha", "Fatiha", "Fatihah"],
  2: ["Al-Baqara", "Baqara", "Baqrah", "Baqarah"],
  3: ["Aal Imran", "Al Imran", "Imran"],
  4: ["An Nisaa", "Nisa", "Nisaa"],
  5: ["Al Maaida", "Maidah", "Maida"],
  9: ["At Tawba", "Tawbah", "Taubah"],
  17: ["Al Israa", "Isra", "Israa"],
  20: ["Taha", "Ta Ha"],
  23: ["Al Muminoon", "Muminun", "Mumineen"],
  24: ["An Noor", "Nur", "Noor"],
  36: ["Yaseen", "Yasin", "Ya Sin"],
  37: ["As Saaffaat", "Saffat"],
  40: ["Al Ghaafir", "Ghafir"],
  49: ["Al Hujuraat", "Hujurat"],
  55: ["Ar Rahmaan", "Rahman", "Rehman"],
  56: ["Al Waaqia", "Waqiah", "Waqia"],
  67: ["Mulk", "Al Mulk"],
  78: ["Naba", "Nabaa"],
  93: ["Duha", "Dhuha"],
  94: ["Ash Sharh", "Inshirah"],
  97: ["Qadr", "Laylatul Qadr"],
  103: ["Asr"],
  106: ["Quraish", "Quraysh"],
  112: ["Ikhlas", "Ikhlaas"],
  114: ["Nas", "Naas"],
};

export function canonicalSurahName(number) {
  return Number.isInteger(Number(number)) ? canonicalNames[Number(number) - 1] || null : null;
}

export function buildQuranSurahMetadata(surahs) {
  if (!Array.isArray(surahs)) return [];
  return surahs.map((surah, index) => {
    const number = index + 1;
    const canonicalName = canonicalNames[index];
    if (!canonicalName || surah.number !== number) throw new Error("Quran Surah metadata does not match the bundled dataset");
    const aliases = [...new Set([
      ...(commonAliases[number] || []),
      surah.nameTransliterated,
      surah.nameEn,
      surah.nameAr,
    ].filter((value) => typeof value === "string" && value.trim()))];
    return {
      number,
      canonicalName,
      arabicName: surah.nameAr,
      translatedMeaning: surah.nameEn,
      ayahCount: surah.ayahCount,
      revelationClassification: surah.type,
      aliases,
    };
  });
}

export function getQuranSurahMetadata(surahs, number) {
  if (!Array.isArray(surahs) || !Number.isInteger(Number(number))) return null;
  const index = Number(number) - 1;
  if (index < 0 || index >= surahs.length) return null;
  return buildQuranSurahMetadata(surahs)[index] || null;
}

export { canonicalNames as QURAN_SURAH_CANONICAL_NAMES };
