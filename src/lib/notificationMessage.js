import { isContentId } from "./contentIdentifiers.js";
import { STAFF_HIJRI_EVENTS } from "./notificationEvents.js";

const privateCopy = {
  "hijri.sighting.reminder": {
    en: { title: "Moon-sighting reminder", body: "Open Moon Sighting to review the confirmation window." },
    kn: { title: "ಚಂದ್ರದರ್ಶನ ಜ್ಞಾಪನೆ", body: "ದೃಢೀಕರಣದ ಅವಧಿಯನ್ನು ನೋಡಲು ಚಂದ್ರದರ್ಶನ ವಿಭಾಗವನ್ನು ತೆರೆಯಿರಿ." },
  },
  "hijri.sighting.confirmed": {
    en: { title: "Moon sighting confirmed", body: "Open Moon Sighting to view the authority’s update." },
    kn: { title: "ಚಂದ್ರದರ್ಶನ ದೃಢವಾಗಿದೆ", body: "ಪ್ರಾಧಿಕಾರದ ಮಾಹಿತಿಗಾಗಿ ಚಂದ್ರದರ್ಶನ ವಿಭಾಗವನ್ನು ತೆರೆಯಿರಿ." },
  },
};
const publicMoonCopy = {
  en: { title: "Moon sighting confirmed", body: "The selected local authority has confirmed the new Hijri month." },
  kn: { title: "ಚಂದ್ರದರ್ಶನ ದೃಢವಾಗಿದೆ", body: "ಆಯ್ಕೆ ಮಾಡಿದ ಸ್ಥಳೀಯ ಪ್ರಾಧಿಕಾರವು ಹೊಸ ಹಿಜ್ರಿ ತಿಂಗಳನ್ನು ದೃಢಪಡಿಸಿದೆ." },
};
const questionCopy = {
  en: { title: "Q&A update", body: "Sign in to view the update." },
  kn: { title: "ಪ್ರಶ್ನೋತ್ತರ ಮಾಹಿತಿ", body: "ಮಾಹಿತಿ ನೋಡಲು ಸೈನ್ ಇನ್ ಮಾಡಿ." },
};
const qnaCopy = {
  question_submitted: {
    en: { title: "New question", body: "A question is awaiting review." },
    kn: { title: "ಹೊಸ ಪ್ರಶ್ನೆ", body: "ಒಂದು ಪ್ರಶ್ನೆ ಪರಿಶೀಲನೆಗಾಗಿ ಕಾಯುತ್ತಿದೆ." },
  },
  answer_submitted: {
    en: { title: "Answer awaiting review", body: "An answer is ready for editorial review." },
    kn: { title: "ಉತ್ತರ ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿದೆ", body: "ಒಂದು ಉತ್ತರ ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆಗೆ ಸಿದ್ಧವಾಗಿದೆ." },
  },
  approved: {
    en: { title: "Question approved", body: "Your question is being prepared for an answer." },
    kn: { title: "ಪ್ರಶ್ನೆಯನ್ನು ಅನುಮೋದಿಸಲಾಗಿದೆ", body: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ಉತ್ತರ ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ." },
  },
  rejected: {
    en: { title: "Question closed", body: "Open your submission to see its status." },
    kn: { title: "ಪ್ರಶ್ನೆಯನ್ನು ಮುಚ್ಚಲಾಗಿದೆ", body: "ನಿಮ್ಮ ಸಲ್ಲಿಕೆಯ ಸ್ಥಿತಿಯನ್ನು ನೋಡಲು ತೆರೆಯಿರಿ." },
  },
  assigned: {
    en: { title: "Question assigned", body: "A question is ready for you to answer." },
    kn: { title: "ಪ್ರಶ್ನೆಯನ್ನು ವಹಿಸಲಾಗಿದೆ", body: "ಉತ್ತರಿಸಲು ಒಂದು ಪ್ರಶ್ನೆ ಸಿದ್ಧವಾಗಿದೆ." },
  },
  reassigned: {
    en: { title: "Assignment changed", body: "Open Assignments to see your current work." },
    kn: { title: "ವಹಿಸಿದ ಪ್ರಶ್ನೆ ಬದಲಾಗಿದೆ", body: "ನಿಮ್ಮ ಪ್ರಸ್ತುತ ಕೆಲಸವನ್ನು ನೋಡಲು ತೆರೆಯಿರಿ." },
  },
  revision_requested: {
    en: { title: "Revision requested", body: "Open the assignment to review the instructions." },
    kn: { title: "ತಿದ್ದುಪಡಿ ಕೋರಲಾಗಿದೆ", body: "ಸೂಚನೆಗಳನ್ನು ನೋಡಲು ವಹಿಸಿದ ಪ್ರಶ್ನೆಯನ್ನು ತೆರೆಯಿರಿ." },
  },
  answer_rejected: {
    en: { title: "Answer needs attention", body: "Open the assignment for the latest status." },
    kn: { title: "ಉತ್ತರಕ್ಕೆ ಗಮನ ಅಗತ್ಯ", body: "ಇತ್ತೀಚಿನ ಸ್ಥಿತಿಗಾಗಿ ವಹಿಸಿದ ಪ್ರಶ್ನೆಯನ್ನು ತೆರೆಯಿರಿ." },
  },
  answer_published: {
    en: { title: "Answer published", body: "The published answer is available." },
    kn: { title: "ಉತ್ತರ ಪ್ರಕಟವಾಗಿದೆ", body: "ಪ್ರಕಟಿತ ಉತ್ತರ ಲಭ್ಯವಿದೆ." },
  },
};
const publicContentCopy = {
  "content.article-published": {
    en: { title: "New article available", body: "A new article is ready to read." },
    kn: { title: "ಹೊಸ ಲೇಖನ ಲಭ್ಯವಿದೆ", body: "ಹೊಸ ಲೇಖನ ಓದಲು ಸಿದ್ಧವಾಗಿದೆ." },
  },
  "content.digipaper-published": {
    en: { title: "New DigiPaper issue", body: "A new DigiPaper issue is ready to read." },
    kn: { title: "ಹೊಸ ಡಿಜಿಪೇಪರ್ ಸಂಚಿಕೆ", body: "ಹೊಸ ಡಿಜಿಪೇಪರ್ ಸಂಚಿಕೆ ಓದಲು ಸಿದ್ಧವಾಗಿದೆ." },
  },
};

export function notificationDestination(reference) {
  if (reference?.kind === "moon-sighting") return "/app/staff/moon-sighting";
  if (reference?.kind === "calendar") return "/app/calendar";
  if (!isContentId(reference?.id)) return null;
  const id = encodeURIComponent(reference.id);
  switch (reference.kind) {
    case "owner-question": return `/app/submitted/${id}`;
    case "assigned-question": return `/app/staff/assignments/${id}`;
    case "staff-question": return `/app/staff/qa/${id}`;
    default: return null;
  }
}

export function notificationMessage(event) {
  if (STAFF_HIJRI_EVENTS.includes(event.type)) {
    return { content: privateCopy[event.type], destination: notificationDestination({ kind: "moon-sighting" }) };
  }
  if (event.type === "hijri.sighting.announcement") {
    return { content: publicMoonCopy, destination: notificationDestination({ kind: "calendar" }) };
  }
  if (event.type.startsWith("qna.") && event.subject?.kind === "qna-submission") {
    const kind = { owner: "owner-question", assignment: "assigned-question", roles: "staff-question" }[event.audience?.kind];
    const destination = notificationDestination({ kind, id: event.subject.id });
    const content = qnaCopy[event.payload?.variant] || questionCopy;
    return destination && { content, destination };
  }
  if (event.type.startsWith("account.")) {
    return { content: {
      en: { title: "Account update", body: "Sign in to view your account." },
      kn: { title: "ಖಾತೆಯ ಮಾಹಿತಿ", body: "ನಿಮ್ಮ ಖಾತೆಯನ್ನು ನೋಡಲು ಸೈನ್ ಇನ್ ಮಾಡಿ." },
    }, destination: "/app/profile" };
  }
  if (event.type === "hijri.occasion") {
    const copy = event.payload?.content;
    if (!["en", "kn"].every((lang) => typeof copy?.[lang]?.title === "string" && typeof copy[lang].message === "string")) return null;
    return {
      content: Object.fromEntries(["en", "kn"].map((lang) => [lang, { title: copy[lang].title, body: copy[lang].message }])),
      destination: notificationDestination({ kind: "calendar" }),
    };
  }
  if (Object.hasOwn(publicContentCopy, event.type)) {
    const kind = event.type === "content.article-published" ? "article" : "digipaper";
    const id = event.payload?.slug || event.subject?.id;
    if (!isContentId(id)) return null;
    return {
      content: publicContentCopy[event.type],
      destination: `/app/${kind === "article" ? "articles" : "digipaper"}/${encodeURIComponent(id)}`,
    };
  }
  return null;
}
