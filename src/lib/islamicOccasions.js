export const LOCAL_ARAFAH_POLICY = "local-9-dhul-hijjah";

function occasion(id, hijriMonth, hijriDay, enTitle, enMessage, knTitle, knMessage) {
  return Object.freeze({
    id, hijriMonth, hijriDay,
    content: Object.freeze({
      en: Object.freeze({ title: enTitle, message: enMessage }),
      kn: Object.freeze({ title: knTitle, message: knMessage }),
    }),
  });
}

export const ISLAMIC_OCCASIONS = Object.freeze([
  occasion("islamic-new-year", 1, 1,
    "Islamic New Year", "The new Hijri year begins with the first of Muharram.",
    "ಇಸ್ಲಾಮಿಕ್ ಹೊಸ ವರ್ಷ", "ಮುಹರ್ರಂ ತಿಂಗಳ ಮೊದಲ ದಿನದೊಂದಿಗೆ ಹೊಸ ಹಿಜ್ರಿ ವರ್ಷ ಆರಂಭವಾಗುತ್ತದೆ."),
  occasion("ashura", 1, 10,
    "Ashura", "Today is Ashura, the tenth of Muharram.",
    "ಆಶೂರಾ", "ಇಂದು ಮುಹರ್ರಂ ತಿಂಗಳ ಹತ್ತನೇ ದಿನವಾದ ಆಶೂರಾ."),
  occasion("ramadan", 9, 1,
    "Ramadan Mubarak", "Ramadan has begun. Wishing you a blessed month.",
    "ರಮಝಾನ್ ಮುಬಾರಕ್", "ರಮಝಾನ್ ತಿಂಗಳು ಆರಂಭವಾಗಿದೆ. ಈ ಪವಿತ್ರ ತಿಂಗಳ ಶುಭಾಶಯಗಳು."),
  occasion("arafah", 12, 9,
    "Day of Arafah", "Today is 9 Dhul Hijjah on your local Hijri calendar.",
    "ಅರಫಾ ದಿನ", "ನಿಮ್ಮ ಸ್ಥಳೀಯ ಹಿಜ್ರಿ ಕ್ಯಾಲೆಂಡರ್ ಪ್ರಕಾರ ಇಂದು ದುಲ್ ಹಜ್ಜ್ ತಿಂಗಳ ಒಂಬತ್ತನೇ ದಿನ."),
  occasion("eid-al-fitr", 10, 1,
    "Eid al-Fitr", "Shawwal has begun. Eid Mubarak!",
    "ಈದುಲ್ ಫಿತ್ರ್", "ಶವ್ವಾಲ್ ತಿಂಗಳು ಆರಂಭವಾಗಿದೆ. ಈದ್ ಮುಬಾರಕ್!"),
  occasion("eid-al-adha", 12, 10,
    "Eid al-Adha", "Wishing you a blessed Eid al-Adha.",
    "ಈದುಲ್ ಅಝ್‌ಹಾ", "ಈದುಲ್ ಅಝ್‌ಹಾದ ಶುಭಾಶಯಗಳು."),
]);

function boundedText(value, max, description) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new RangeError(`Enter ${description} of up to ${max} characters.`);
  }
  return value.trim();
}

export function islamicOccasionConfig(definition, input) {
  if (!definition || typeof input?.enabled !== "boolean") {
    throw new RangeError("Select an occasion and specify whether it is enabled.");
  }
  const { enabled, schedule, content, approvalReference, datePolicy } = input;
  const config = { enabled };
  if (schedule != null || enabled) {
    if (schedule?.kind === "rollover") config.schedule = { kind: "rollover" };
    else if (schedule?.kind === "local-time" && typeof schedule.time === "string"
      && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(schedule.time)) {
      config.schedule = { kind: "local-time", time: schedule.time };
    } else throw new RangeError("Select rollover or a valid local notification time.");
  }
  if (content != null || enabled) {
    const copy = content ?? definition.content;
    config.content = Object.fromEntries(["en", "kn"].map((lang) => [lang, {
      title: boundedText(copy[lang]?.title, 120, `a ${lang} title`),
      message: boundedText(copy[lang]?.message, 500, `a ${lang} message`),
    }]));
  }
  if (approvalReference != null || enabled) {
    config.approvalReference = boundedText(approvalReference, 500, "an approval reference for the content and schedule");
  }
  if (definition.id === "arafah" && (datePolicy != null || enabled)) {
    if (datePolicy !== LOCAL_ARAFAH_POLICY) throw new RangeError("Confirm the local date policy before enabling Arafah.");
    config.datePolicy = datePolicy;
  }
  return config;
}
