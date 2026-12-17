export const MP3QURAN_API = "https://api.mp3quran.net/v4";
export const MP3QURAN_SOURCE = "https://www.mp3quran.net/";
export const MISHARY_RECITATION = "mishary-alafasy/r1";
export const MISHARY_NAME = "Mishary Alafasy";
export const QURAN_RADIO_ID = 79;

export function validSurahNumber(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 114 ? number : null;
}
