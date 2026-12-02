export const HADITH_CATEGORY = "Hadith";

export function articleCategories(lang) {
  return [
    { value: "All", label: lang === "kn" ? "ಒಟ್ಟು ಲೇಖನಗಳು" : "All" },
    { value: HADITH_CATEGORY, label: lang === "kn" ? "ಹದೀಸ್ ದರ್ಪಣ" : "Hadith" },

    { value: "Fiqh", label: lang === "kn" ? "ಕರ್ಮ ಶಾಸ್ತ್ರ" : "Fiqh" },
    {
      value: "Islamic History",
      label: lang === "kn" ? "ಇತಿಹಾಸ" : "Islamic History",
    },

    {
      value: "Smariniyaru",
      label: lang === "kn" ? "ಸ್ಮರಣೀಯರು" : "Eminent Personalities",
    },

    {
      value: "Vishleshanagalu",
      label: lang === "kn" ? "ವಿಶ್ಲೇಷಣೆಗಳು" : "Analysis",
    },

    {
      value: "Vismaya Jagattu",
      label: lang === "kn" ? "ವಿಸ್ಮಯ ಜಗತ್ತು" : "Wonders of the World",
    },
    {
      value: "History",
      label: lang === "kn" ? "ಕಥೆ" : "Story",
    },
    {
      value: "Serial",
      label: lang === "kn" ? "ಧಾರಾವಾಹಿ" : "Serial",
    },
    {
      value: "Poem",
      label: lang === "kn" ? "ಕವನ" : "Poem",
    },
    {
      value: "Health",
      label: lang === "kn" ? "ಆರೋಗ್ಯ" : "Health",
    },
    {
      value: "Editorial",
      label: lang === "kn" ? "ಸಂಪಾದಕೀಯ" : "Editorial",
    },

    {
      value: "Hajj / Umrah",
      label: lang === "kn" ? "ಹಜ್ಜ್ / ಉಮ್ರಾ" : "Hajj / Umrah",
    },

    {
      value: "Quranic vyakhanagalu",
      label: lang === "kn" ? "ಖುರ್'ಆನ್" : "Quran Translation",
    },
    {
      value: "Prophets in Qur'an",
      label: lang === "kn" ? "ಪ್ರವಾದಿಗಳು" : "Prophets in Quran",
    },
  ];
}

export function articleCategoryLabel(category, lang) {
  return articleCategories(lang).find(({ value }) => value === category)?.label || category;
}
