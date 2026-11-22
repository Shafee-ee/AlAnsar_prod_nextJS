import { getAuth } from "firebase-admin/auth";
import { adminDB } from "@/lib/firebaseAdmin";
import { ROLE, SUPPORTED_ROLES } from "@/lib/roles";

const SUPPORTED_ROLE_SET = new Set(SUPPORTED_ROLES);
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

  if (roles.some((role) => !SUPPORTED_ROLE_SET.has(role))) {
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
  const adminSnapshot = await adminDB.collection("admins").doc(uid).get();

  if (profileSnapshot.exists && profile?.status !== "active") {
    throw new AuthorizationError("Forbidden", 403);
  }
  let roles;
  if (profileSnapshot.exists) {
    if (!SUPPORTED_ROLE_SET.has(profile?.role)) {
      throw new AuthorizationError("Forbidden", 403);
    }

    roles = [profile.role];
  } else {
    roles = [ROLE.USER];
  }

  const superadminUids = (process.env.SUPERADMIN_UIDS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const adminUids = (process.env.ADMIN_UIDS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const hasSuperadminGrant =
    decodedToken.superadmin === true ||
    decodedToken.isSuperAdmin === true ||
    superadminUids.includes(uid);
  const hasLegacyAdminGrant =
    decodedToken.admin === true ||
    decodedToken.isAdmin === true ||
    adminUids.includes(uid) ||
    adminSnapshot.exists;

  if (hasSuperadminGrant) {
    roles = [ROLE.SUPERADMIN];
  } else if (hasLegacyAdminGrant && !roles.includes(ROLE.SUPERADMIN)) {
    roles = [ROLE.ADMIN];
  }

  if (
    allowedRoles.length &&
    !allowedRoles.some(
      (role) => roles.includes(role) || (role === ROLE.ADMIN && roles.includes(ROLE.SUPERADMIN)),
    )
  ) {
    throw new AuthorizationError("Forbidden", 403);
  }

  return { uid, roles, profile };
}

/** Resolve a verified identity's role for profile provisioning and display. */
export async function resolveUserRole(uid, decodedToken, profile) {
  if (decodedToken.superadmin === true || decodedToken.isSuperAdmin === true) {
    return ROLE.SUPERADMIN;
  }

  const superadminUids = (process.env.SUPERADMIN_UIDS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (superadminUids.includes(uid)) return ROLE.SUPERADMIN;

  const adminUids = (process.env.ADMIN_UIDS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const adminSnapshot = await adminDB.collection("admins").doc(uid).get();
  if (
    decodedToken.admin === true ||
    decodedToken.isAdmin === true ||
    adminUids.includes(uid) ||
    adminSnapshot.exists
  ) {
    return ROLE.ADMIN;
  }

  if (profile && SUPPORTED_ROLE_SET.has(profile.role)) return profile.role;
  return ROLE.USER;
}

/** Convert an AuthorizationError into the project's standard JSON response. */
export function authorizationErrorResponse(error) {
  if (!(error instanceof AuthorizationError)) throw error;
  return Response.json({ error: error.message }, { status: error.status });
}
