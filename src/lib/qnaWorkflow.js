const ACCOUNT_WORKFLOW_STATUSES = new Set([
  "pending_review",
  "assigned",
  "answer_submitted",
  "revision_requested",
  "published",
]);

/** Identify submissions owned by the account-based workflow, including older untagged records. */
export function isAccountWorkflowSubmission(data = {}) {
  return (
    data.workflowVersion === 2 ||
    ACCOUNT_WORKFLOW_STATUSES.has(data.status) ||
    Object.prototype.hasOwnProperty.call(data, "assigneeUid") ||
    (Object.prototype.hasOwnProperty.call(data, "userId") &&
      Object.prototype.hasOwnProperty.call(data, "answer_status"))
  );
}

export const WORKFLOW_STATUSES = Object.freeze([
  "pending_review", "approved", "assigned", "answer_submitted", "revision_requested", "published", "rejected",
]);

export const STAFF_QUEUE_FILTER_STATUSES = Object.freeze(WORKFLOW_STATUSES.filter((status) => status !== "rejected"));

export function isRejectedAnswer(question) {
  return question.status === "rejected" && question.answer_status === "rejected";
}

export function isRejectedQuestion(question) {
  return question.status === "rejected" && !isRejectedAnswer(question);
}

export function canAssignQuestion(question) {
  return ["approved", "assigned", "revision_requested"].includes(question.status) || isRejectedAnswer(question);
}

export function canEditSubmittedAnswer(question) {
  return ["answer_submitted", "revision_requested"].includes(question.status);
}

export const STAFF_QUEUE_COUNTS = Object.freeze(["pending_review", "approved", "answer_submitted"]);

export const USTAAD_QUEUES = Object.freeze(["awaiting", "drafts", "revisions", "review", "completed"]);

export function canEditAssignedAnswer(question) {
  return ["assigned", "revision_requested"].includes(question.status) || isRejectedAnswer(question);
}

export function needsAnswerRevision(question) {
  return question.status === "revision_requested" || isRejectedAnswer(question);
}
