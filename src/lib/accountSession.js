import { SUPPORTED_ROLES } from "./roles.js";

const SUPPORTED_ROLE_SET = new Set(SUPPORTED_ROLES);

/** Error raised when a request fails an authentication or authorization check. */
export class AuthorizationError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "AuthorizationError";
    this.status = status;
    this.code = code;
  }
}

export function assertActiveSession(profile, authTime) {
  if (!profile) return;
  if (profile.status !== "active" || profile.accountDeletionPending || !SUPPORTED_ROLE_SET.has(profile.role)) {
    throw new AuthorizationError("Account is inactive or invalid", 403, "account-unavailable");
  }
  const cutoff = profile.sessionsValidAfter ?? 0;
  if (profile.pendingSessionRevocation || !Number.isSafeInteger(cutoff) || !(authTime >= cutoff)) {
    throw new AuthorizationError("Sign in again to continue", 401, "session-ended");
  }
}
