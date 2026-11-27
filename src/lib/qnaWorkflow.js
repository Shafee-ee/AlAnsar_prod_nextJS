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
