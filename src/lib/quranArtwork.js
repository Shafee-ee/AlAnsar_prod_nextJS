export const SURAH_ARTWORK_FAMILIES = Object.freeze([
  { id: "ocean", name: "Ocean", start: "#081C36", end: "#69B9CC" },
  { id: "emerald", name: "Emerald", start: "#092E29", end: "#8BBF9F" },
  { id: "twilight", name: "Twilight", start: "#21152F", end: "#BD91BD" },
  { id: "desert", name: "Desert", start: "#493525", end: "#D9BC8C" },
  { id: "midnight", name: "Midnight", start: "#111827", end: "#647DA8" },
  { id: "rose", name: "Rose", start: "#492C36", end: "#D3A39A" },
]);

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function createAssignments() {
  const numbers = Array.from({ length: 114 }, (_, index) => index + 1);
  const random = seededRandom(0xA1A5A202);
  for (let index = numbers.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [numbers[index], numbers[target]] = [numbers[target], numbers[index]];
  }
  const assignments = Array(115);
  numbers.forEach((number, index) => {
    assignments[number] = SURAH_ARTWORK_FAMILIES[Math.floor(index / 19)];
  });
  return Object.freeze(assignments);
}

export const SURAH_ARTWORK_ASSIGNMENTS = createAssignments();

export function getSurahArtworkFamily(number) {
  const surahNumber = Number(number);
  return Number.isInteger(surahNumber) && surahNumber >= 1 && surahNumber <= 114
    ? SURAH_ARTWORK_ASSIGNMENTS[surahNumber]
    : SURAH_ARTWORK_FAMILIES[0];
}
