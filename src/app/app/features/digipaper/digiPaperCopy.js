import { editionTypes, supportsMonthFilter } from "@/lib/digiPaperEditions";

export const digiPaperCopy = {
  en: {
    heading: "DigiPaper", explore: "Explore DigiPaper", home: "Back to Home",
    back: "Back to DigiPaper", weekly: "Weekly", monthly: "Monthly", special: "Special",
    year: "Publication year", month: "Publication month", allYears: "All Years", allMonths: "All Months",
    loading: "Loading DigiPaper…", empty: "No issues found.", error: "DigiPaper is unavailable right now.",
    retry: "Try again", missing: "This issue is unavailable.", prev: "Prev", next: "Next",
    slide: (index, total) => `DigiPaper issue ${index} of ${total}`, pause: "Pause carousel", play: "Play carousel",
    pages: "DigiPaper pages", page: (number) => `Page ${number}`,
    showing: (first, last, total) => `Showing ${first}–${last} of ${total}`,
  },
  kn: {
    heading: "ಡಿಜಿಪೇಪರ್", explore: "ಡಿಜಿಪೇಪರ್ ಅನ್ವೇಷಿಸಿ", home: "ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ",
    back: "ಡಿಜಿಪೇಪರ್‌ಗೆ ಹಿಂತಿರುಗಿ", weekly: "ವಾರಪತ್ರಿಕೆ", monthly: "ಮಾಸಿಕ", special: "ವಿಶೇಷ",
    year: "ಪ್ರಕಟಣೆಯ ವರ್ಷ", month: "ಪ್ರಕಟಣೆಯ ತಿಂಗಳು", allYears: "ಎಲ್ಲ ವರ್ಷಗಳು", allMonths: "ಎಲ್ಲ ತಿಂಗಳುಗಳು",
    loading: "ಡಿಜಿಪೇಪರ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ…", empty: "ಯಾವುದೇ ಸಂಚಿಕೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ.", error: "ಡಿಜಿಪೇಪರ್ ಈಗ ಲಭ್ಯವಿಲ್ಲ.",
    retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", missing: "ಈ ಸಂಚಿಕೆ ಲಭ್ಯವಿಲ್ಲ.", prev: "ಹಿಂದಿನ", next: "ಮುಂದಿನ",
    slide: (index, total) => `ಡಿಜಿಪೇಪರ್ ಸಂಚಿಕೆ ${index} / ${total}`, pause: "ಸ್ವಯಂಚಾಲಿತ ಬದಲಾವಣೆ ನಿಲ್ಲಿಸಿ", play: "ಸ್ವಯಂಚಾಲಿತ ಬದಲಾವಣೆ ಪ್ರಾರಂಭಿಸಿ",
    pages: "ಡಿಜಿಪೇಪರ್ ಪುಟಗಳು", page: (number) => `ಪುಟ ${number}`,
    showing: (first, last, total) => `${total} ರಲ್ಲಿ ${first}–${last} ತೋರಿಸಲಾಗುತ್ತಿದೆ`,
  },
};


export const archivePath = "/app/digipaper";

export function archiveQuery({ type, year, month, page, lang }) {
  const params = new URLSearchParams();
  if (editionTypes.includes(type)) params.set("type", type);
  if (year) params.set("year", year);
  if (month != null && month !== "") params.set("month", month);
  if (page > 1) params.set("page", page);
  if (lang) params.set("lang", lang);
  return params.toString();
}

export function archiveEditionHref(type, currentQuery, language, defaultYear = null) {
  const current = new URLSearchParams(currentQuery || "");
  const query = archiveQuery({
    type,
    year: current.get("year") || defaultYear,
    month: supportsMonthFilter(type) ? current.get("month") : null,
    lang: current.get("lang") || language,
  });
  return query ? `${archivePath}?${query}` : archivePath;
}
