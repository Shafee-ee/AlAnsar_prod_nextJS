const REQUIRED_FIELDS = [
  ["textArabic", "Arabic text"],
  ["headingEn", "English heading"],
  ["headingKn", "Kannada heading"],
  ["categoryId", "Category"],
];

export function validateDevotionalPdfMultiEntries(entries) {
  const pending = entries.filter((entry) => !entry.saved);
  const issues = pending.flatMap((entry) => {
    const missingFields = REQUIRED_FIELDS
      .filter(([field]) => typeof entry[field] !== "string" || !entry[field].trim())
      .map(([field, label]) => ({ field, label }));
    if (entry.status !== "done") missingFields.unshift({ field: "status", label: "Arabic transcription" });
    return missingFields.length ? [{ itemId: entry.itemId, pageNumber: entry.pageNumber, missingFields }] : [];
  });
  return { pendingCount: pending.length, issues, valid: pending.length > 0 && issues.length === 0 };
}

export function describeDevotionalPdfDraftError(error) {
  const code = String(error?.code || "");
  const detail = String(error?.message || "Unknown error.");
  if (code === "UNAUTHORIZED" || code === "ACTOR_REQUIRED" || code === "AUTH_REQUIRED") {
    return "Draft creation requires an active Ustaad, Admin, or Superadmin session. Sign in again and retry the unsaved entries.";
  }
  return `Draft creation failed${code ? ` (${code})` : ""}: ${detail}`;
}
