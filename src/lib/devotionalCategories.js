// Quran is intentionally not part of this list. It has a separate content
// structure and reader under the locked SC-002 requirements.
export const DEVOTIONAL_CATEGORIES = Object.freeze([
  Object.freeze({ id: "adkar", labelEn: "Adkar", labelKn: "ಅದ್‌ಕಾರ್", order: 1 }),
  Object.freeze({ id: "dua", labelEn: "Dua", labelKn: "ದುಆಗಳು", order: 2 }),
  Object.freeze({ id: "swalath", labelEn: "Swalath", labelKn: "ಸ್ವಲಾತ್", order: 3 }),
  Object.freeze({ id: "prayer", labelEn: "Prayer", labelKn: "ಪ್ರಾರ್ಥನೆ", order: 5 }),
  Object.freeze({ id: "moulid", labelEn: "Moulid", labelKn: "ಮೌಲಿದ್", order: 6 }),
  Object.freeze({ id: "qasida-baith", labelEn: "Qasida / Baith", labelKn: "ಖಸೀದ / ಬೈತ್", order: 7 }),
  Object.freeze({ id: "rathib-mala", labelEn: "Rathib / Mala", labelKn: "ರಾತಿಬ್ / ಮಾಲ", order: 8 }),
  Object.freeze({ id: "jalsa", labelEn: "Jalsa", labelKn: "ಜಲ್ಸಾ", order: 9 }),
  Object.freeze({ id: "hajj-umrah", labelEn: "Hajj / Umrah", labelKn: "ಹಜ್ಜ್ / ಉಮ್ರಾ", order: 10 }),
  Object.freeze({ id: "ramadan", labelEn: "Ramadan", labelKn: "ರಮಳಾನ್", order: 11 }),
  Object.freeze({ id: "zakat", labelEn: "Zakat", labelKn: "ಝಕಾತ್", order: 12 }),
]);

export const DEVOTIONAL_LEGACY_CATEGORY_IDS = Object.freeze(["aurad"]);

export const DEVOTIONAL_CATEGORY_IDS = Object.freeze(
  DEVOTIONAL_CATEGORIES.map(({ id }) => id),
);

export function devotionalCategoryById(id) {
  const canonicalId = canonicalDevotionalCategoryId(id);
  const category = DEVOTIONAL_CATEGORIES.find((item) => item.id === canonicalId);
  return category ? (id === canonicalId ? category : Object.freeze({ ...category, id })) : null;
}

export function canonicalDevotionalCategoryId(id) {
  return id === "aurad" ? "adkar" : id;
}

export function isKnownDevotionalCategoryId(id) {
  return DEVOTIONAL_CATEGORY_IDS.includes(id) || DEVOTIONAL_LEGACY_CATEGORY_IDS.includes(id);
}
