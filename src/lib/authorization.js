import { getAuth } from "firebase-admin/auth";
import { adminDB } from "@/lib/firebaseAdmin";
import { ROLE, SUPPORTED_ROLES } from "@/lib/roles";

import { assertActiveSession, AuthorizationError } from "./accountSession.js";

export { assertActiveSession, AuthorizationError };
const INVALID_TOKEN_CODES = new Set([
  "auth/argument-error",
  "auth/id-token-expired",
  "auth/id-token-revoked",
  "auth/invalid-id-token",
  "auth/invalid-credential",
  "auth/user-not-found",
]);

function requiredRoleList(requiredRoles) {
  if (requiredRoles == null) return [];
  const roles = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];

  if (roles.some((role) => !SUPPORTED_ROLES.includes(role))) {
    throw new TypeError("requiredRoles must contain supported roles");
  }

  return roles;
}

export async function assertAccountNotDeleted(uid, read = (ref) => ref.get()) {
  const deletion = await read(adminDB.collection("account_deletions").doc(uid));
  if (deletion.exists) throw new AuthorizationError("Account is unavailable", 403, "account-unavailable");
}

export async function authorizeRequest(request, { requiredRoles } = {}) {
  const allowedRoles = requiredRoleList(requiredRoles);
  const authorization = request?.headers?.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(\S+)$/i);
  if (!match) throw new AuthorizationError("Unauthorized", 401);

  let token;
  try {
    token = await getAuth().verifyIdToken(match[1], true);
  } catch (error) {
    if (error?.code === "auth/user-disabled") {
      throw new AuthorizationError("Account is disabled", 401, "account-unavailable");
    }
    if (INVALID_TOKEN_CODES.has(error?.code)) {
      throw new AuthorizationError("Sign in again to continue", 401, "session-ended");
    }
    throw error;
  }

  const { uid, auth_time: authTime } = token;
  const profile = (await adminDB.collection("users").doc(uid).get()).data() ?? null;
  if (!profile) await assertAccountNotDeleted(uid);
  assertActiveSession(profile, authTime);
  const role = profile?.role ?? ROLE.USER;

  if (allowedRoles.length && role !== ROLE.USER && token.email_verified !== true) {
    throw new AuthorizationError("Verify your email before using privileged access.", 403, "email-unverified");
  }

  if (allowedRoles.length && !allowedRoles.includes(role)
    && !(role === ROLE.SUPERADMIN && allowedRoles.includes(ROLE.ADMIN))) {
    throw new AuthorizationError("Forbidden", 403);
  }

  return { uid, roles: [role], profile, token, authTime, emailVerified: token.email_verified === true };
}

export function authorizationErrorResponse(error) {
  if (!(error instanceof AuthorizationError)) throw error;
  return Response.json({ error: error.message, code: error.code }, {
    status: error.status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function withRequiredRole(requiredRoles, handler) {
  return async function protectedHandler(request) {
    let response;
    try {
      await authorizeRequest(request, { requiredRoles });
      response = await handler(request);
    } catch (error) {
      if (error instanceof AuthorizationError) {
        response = authorizationErrorResponse(error);
      } else {
        console.error("Protected API request failed", error);
        response = Response.json({ error: "Internal server error" }, { status: 500 });
      }
    }
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
}
