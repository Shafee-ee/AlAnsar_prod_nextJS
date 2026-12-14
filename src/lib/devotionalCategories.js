// Quran is intentionally not part of this list. It has a separate content
// structure and reader under the locked SC-002 requirements.
export const DEVOTIONAL_CATEGORIES = Object.freeze([
  Object.freeze({ id: "adkar", labelEn: "Adkar", labelKn: "ಅದ್ಕಾರ್", order: 1 }),
  Object.freeze({ id: "dua", labelEn: "Dua", labelKn: "ದುಆ", order: 2 }),
  Object.freeze({ id: "swalath", labelEn: "Swalath", labelKn: "ಸ್ವಲಾತ್", order: 3 }),
  Object.freeze({ id: "aurad", labelEn: "Aurad", labelKn: "ಔರಾದ್", order: 4 }),
  Object.freeze({ id: "prayer", labelEn: "Prayer", labelKn: "ಪ್ರಾರ್ಥನೆ", order: 5 }),
  Object.freeze({ id: "moulid", labelEn: "Moulid", labelKn: "ಮೌಲಿದ್", order: 6 }),
  Object.freeze({ id: "qasida-baith", labelEn: "Qasida / Baith", labelKn: "ಖಸೀದ / ಬೈತ್", order: 7 }),
  Object.freeze({ id: "rathib-mala", labelEn: "Rathib / Mala", labelKn: "ರಾತಿಬ್ / ಮಾಲ", order: 8 }),
  Object.freeze({ id: "jalsa", labelEn: "Jalsa", labelKn: "ಜಲ್ಸಾ", order: 9 }),
  Object.freeze({ id: "hajj-umrah", labelEn: "Hajj / Umrah", labelKn: "ಹಜ್ಜ್ / ಉಮ್ರಾ", order: 10 }),
  Object.freeze({ id: "ramadan", labelEn: "Ramadan", labelKn: "ರಮದಾನ್", order: 11 }),
]);

export const DEVOTIONAL_CATEGORY_IDS = Object.freeze(
  DEVOTIONAL_CATEGORIES.map(({ id }) => id),
);

export function devotionalCategoryById(id) {
  return DEVOTIONAL_CATEGORIES.find((category) => category.id === id) || null;
}
