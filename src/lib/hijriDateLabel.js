export const monthNames = ["Muharram", "Safar", "Rabiul Awwal", "Rabiul Akhir", "Jumadil Awwal", "Jumadil Akhir",
  "Rajab", "Shabaan", "Ramadan", "Shawwal", "Dhul Qadah", "Dhul Hijjah"];

const kannadaMonthNames = ["ಮುಹರ್ರಂ", "ಸಫರ್", "ರಬೀಉಲ್ ಅವ್ವಲ್", "ರಬೀಉಲ್ ಆಖಿರ್", "ಜುಮಾದಿಲ್ ಅವ್ವಲ್", "ಜುಮಾದಿಲ್ ಆಖಿರ್",
  "ರಜಬ್", "ಶಅಬಾನ್", "ರಮಝಾನ್", "ಶವ್ವಾಲ್", "ದುಲ್ ಕಅದಾ", "ದುಲ್ ಹಿಜ್ಜಾ"];

export function hijriMonthLabel(hijriMonth, hijriYear, language = "en") {
  const names = language === "kn" ? kannadaMonthNames : monthNames;
  return `${names[hijriMonth - 1]} ${hijriYear}`;
}

export function hijriDateLabel({ hijriDay, hijriMonth, hijriYear }, language = "en") {
  return `${hijriDay} ${hijriMonthLabel(hijriMonth, hijriYear, language)}`;
}

export const estimatedHijriCopy = {
  en: { label: "Estimated", note: "Estimated Hijri dates may vary with local moon sightings." },
  kn: { label: "ಅಂದಾಜು", note: "ಸ್ಥಳೀಯ ಚಂದ್ರದರ್ಶನದ ಪ್ರಕಾರ ಅಂದಾಜು ಹಿಜ್ರಿ ದಿನಾಂಕಗಳು ಬದಲಾಗಬಹುದು." },
};
