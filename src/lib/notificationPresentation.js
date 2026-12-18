import { STAFF_HIJRI_EVENTS } from "./notificationEvents.js";
import { notificationMessage } from "./notificationMessage.js";

const copy = {
  question_pending: ["New question", "A question is awaiting review.", "ಹೊಸ ಪ್ರಶ್ನೆ", "ಒಂದು ಪ್ರಶ್ನೆ ಪರಿಶೀಲನೆಗಾಗಿ ಕಾಯುತ್ತಿದೆ."],
  question_approved: ["Question approved", "Your question is being prepared for an answer.", "ಪ್ರಶ್ನೆಯನ್ನು ಅನುಮೋದಿಸಲಾಗಿದೆ", "ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ಉತ್ತರ ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ."],
  question_rejected: ["Question closed", "Open your submission to see its status.", "ಪ್ರಶ್ನೆಯನ್ನು ಮುಚ್ಚಲಾಗಿದೆ", "ಸ್ಥಿತಿಯನ್ನು ನೋಡಲು ನಿಮ್ಮ ಸಲ್ಲಿಕೆಯನ್ನು ತೆರೆಯಿರಿ."],
  question_assigned: ["Question assigned", "A question is ready for you to answer.", "ಪ್ರಶ್ನೆಯನ್ನು ವಹಿಸಲಾಗಿದೆ", "ಉತ್ತರಿಸಲು ಒಂದು ಪ್ರಶ್ನೆ ಸಿದ್ಧವಾಗಿದೆ."],
  question_reassigned: ["Assignment changed", "Open Assignments to see your current work.", "ವಹಿಸಿದ ಪ್ರಶ್ನೆ ಬದಲಾಗಿದೆ", "ನಿಮ್ಮ ಪ್ರಸ್ತುತ ಕೆಲಸವನ್ನು ನೋಡಲು ವಹಿಸಿದ ಪ್ರಶ್ನೆಗಳನ್ನು ತೆರೆಯಿರಿ."],
  revision_requested: ["Revision requested", "Open the assignment to review the instructions.", "ತಿದ್ದುಪಡಿ ಕೋರಲಾಗಿದೆ", "ಸೂಚನೆಗಳನ್ನು ನೋಡಲು ನಿಮಗೆ ವಹಿಸಿದ ಪ್ರಶ್ನೆಯನ್ನು ತೆರೆಯಿರಿ."],
  answer_rejected: ["Answer needs attention", "Open the assignment for the latest status.", "ಉತ್ತರವನ್ನು ಮತ್ತೆ ಪರಿಶೀಲಿಸಿ", "ಇತ್ತೀಚಿನ ಸ್ಥಿತಿಗಾಗಿ ನಿಮಗೆ ವಹಿಸಿದ ಪ್ರಶ್ನೆಯನ್ನು ತೆರೆಯಿರಿ."],
  answer_submitted: ["Answer awaiting review", "An answer is ready for editorial review.", "ಉತ್ತರ ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿದೆ", "ಒಂದು ಉತ್ತರ ಪರಿಶೀಲನೆಗೆ ಸಿದ್ಧವಾಗಿದೆ."],
  answer_published: ["Answer published", "The published answer is available.", "ಉತ್ತರ ಪ್ರಕಟವಾಗಿದೆ", "ಪ್ರಕಟಿತ ಉತ್ತರ ಲಭ್ಯವಿದೆ."],
  "hijri.occasion": ["Islamic occasion", "Open the calendar to view the date.", "ಇಸ್ಲಾಮಿಕ್ ಸಂದರ್ಭ", "ದಿನಾಂಕ ನೋಡಲು ಕ್ಯಾಲೆಂಡರ್ ತೆರೆಯಿರಿ."],
};

copy["qna.owner-update"] = ["Question update", "Open your submission for the latest status.", "ಪ್ರಶ್ನೆಯ ಸ್ಥಿತಿ ಬದಲಾಗಿದೆ", "ಇತ್ತೀಚಿನ ಸ್ಥಿತಿಗಾಗಿ ನಿಮ್ಮ ಸಲ್ಲಿಕೆಯನ್ನು ತೆರೆಯಿರಿ."];
copy["qna.answer-published"] = copy.answer_published;
copy["qna.assignment"] = copy.question_assigned;
copy["qna.review"] = copy.answer_submitted;
copy["hijri.sighting.announcement"] = ["Moon sighting confirmed", "Open the calendar to view the local authority update.", "ಚಂದ್ರದರ್ಶನ ದೃಢವಾಗಿದೆ", "ಸ್ಥಳೀಯ ಪ್ರಾಧಿಕಾರದ ಮಾಹಿತಿಗಾಗಿ ಕ್ಯಾಲೆಂಡರ್ ತೆರೆಯಿರಿ."];
copy["content.article-published"] = ["New article available", "A new article is ready to read.", "ಹೊಸ ಲೇಖನ ಲಭ್ಯವಿದೆ", "ಹೊಸ ಲೇಖನ ಓದಲು ಸಿದ್ಧವಾಗಿದೆ."];
copy["content.digipaper-published"] = ["New DigiPaper issue", "A new DigiPaper issue is ready to read.", "ಹೊಸ ಡಿಜಿಪೇಪರ್ ಸಂಚಿಕೆ", "ಹೊಸ ಡಿಜಿಪೇಪರ್ ಸಂಚಿಕೆ ಓದಲು ಸಿದ್ಧವಾಗಿದೆ."];
const generic = ["Notification", "You have an account update.", "ಅಧಿಸೂಚನೆ", "ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಹೊಸ ಮಾಹಿತಿ ಇದೆ."];

export function notificationPreview(type, language) {
  const lang = language === "kn" ? "kn" : "en";
  if (STAFF_HIJRI_EVENTS.includes(type) || type === "account.update") return notificationMessage({ type }).content[lang];
  const row = Object.hasOwn(copy, type) ? copy[type] : generic;
  const offset = lang === "kn" ? 2 : 0;
  return { title: row[offset], body: row[offset + 1] };
}

export function localizedNotificationContent(content, type, language) {
  const lang = language === "kn" ? "kn" : "en";
  const value = content?.[lang];
  return value && typeof value.title === "string" && typeof value.body === "string"
    ? value : notificationPreview(type, lang);
}
