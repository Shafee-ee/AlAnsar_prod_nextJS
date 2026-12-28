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

export function describeDevotionalPdfSaveError(error, stage = "draft") {
  const code = String(error?.code || "");
  const detail = String(error?.message || "Unknown error.");
  if (stage === "upload") {
    if (code === "storage/unauthorized" || code === "storage/unauthenticated") {
      return "The original PDF upload was denied by Firebase Storage. Check that this account is signed in as an active devotional editor and that the deployed Storage rules allow this protected source path.";
    }
    if (code === "storage/canceled") return "The original PDF upload was canceled. Your selections and edits are still here; retry the save.";
    if (code.startsWith("storage/")) return `The original PDF upload failed (${code}): ${detail}`;
    return `The original PDF could not be uploaded: ${detail}`;
  }
  if (code === "UNAUTHORIZED" || code === "ACTOR_REQUIRED" || code === "AUTH_REQUIRED") {
    return "Draft creation requires an active Ustaad, Admin, or Superadmin session. Sign in again and retry the unsaved entries.";
  }
  return `Draft creation failed${code ? ` (${code})` : ""}: ${detail}`;
}
