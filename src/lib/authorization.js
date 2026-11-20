import { getAuth } from "firebase-admin/auth";
import { adminDB } from "@/lib/firebaseAdmin";

const SUPPORTED_ROLES = new Set(["user", "ustaad", "admin"]);
const INVALID_TOKEN_CODES = new Set([
  "auth/argument-error",
  "auth/id-token-expired",
  "auth/id-token-revoked",
  "auth/invalid-id-token",
  "auth/invalid-credential",
]);

/** Error raised when a request fails an authentication or authorization check. */
export class AuthorizationError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "AuthorizationError";
    this.status = status;
  }
}

function requiredRoleList(requiredRoles) {
  if (requiredRoles == null) return [];
  const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];

  if (roles.some((role) => !SUPPORTED_ROLES.has(role))) {
    throw new TypeError("requiredRoles must contain supported roles");
  }

  return roles;
}

function isInvalidTokenError(error) {
  return INVALID_TOKEN_CODES.has(error?.code);
}

/**
 * Verify a request's Firebase ID token and load its authorization profile.
 * Throws AuthorizationError with status 401 or 403 for expected denials.
 * Unexpected Firebase and infrastructure errors are allowed to propagate.
 */
export async function authorizeRequest(request, { requiredRoles } = {}) {
  const allowedRoles = requiredRoleList(requiredRoles);
  const authorization = request?.headers?.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    throw new AuthorizationError("Unauthorized", 401);
  }

  let decodedToken;
  try {
    decodedToken = await getAuth().verifyIdToken(match[1], true);
  } catch (error) {
    if (isInvalidTokenError(error)) {
      throw new AuthorizationError("Unauthorized", 401);
    }
    throw error;
  }

  // The identity always comes from the verified token, never request data.
  const uid = decodedToken.uid;
  const profileSnapshot = await adminDB.collection("users").doc(uid).get();
  const profile = profileSnapshot.exists ? profileSnapshot.data() : null;

  if (profileSnapshot.exists && profile?.status !== "active") {
    throw new AuthorizationError("Forbidden", 403);
  }
  let roles;
  if (profileSnapshot.exists) {
    if (!SUPPORTED_ROLES.has(profile?.role)) {
      throw new AuthorizationError("Forbidden", 403);
    }

    roles = [profile.role];
  } else {
    const adminUids = (process.env.ADMIN_UIDS || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const hasLegacyAdminClaim =
      decodedToken.admin === true || decodedToken.isAdmin === true;
    roles =
      hasLegacyAdminClaim || adminUids.includes(uid) ? ["admin"] : ["user"];
  }

  if (
    allowedRoles.length &&
    !allowedRoles.some((role) => roles.includes(role))
  ) {
    throw new AuthorizationError("Forbidden", 403);
  }

  return { uid, roles, profile };
}

/** Convert an AuthorizationError into the project's standard JSON response. */
export function authorizationErrorResponse(error) {
  if (!(error instanceof AuthorizationError)) throw error;
  return Response.json({ error: error.message }, { status: error.status });
}
