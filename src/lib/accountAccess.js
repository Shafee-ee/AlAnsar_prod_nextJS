import { getAuth } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { assertActiveSession, AuthorizationError } from "@/lib/authorization";
import { isAdminRole, ROLE, SUPPORTED_ROLES } from "@/lib/roles";

const statuses = ["active", "inactive"];
const nextAuthSecond = () => Math.floor(Date.now() / 1000) + 1;

function hasLegacySuperadminGrant(uid, claims) {
  return claims?.superadmin === true || claims?.isSuperAdmin === true
    || (process.env.SUPERADMIN_UIDS || "").split(",").some((value) => value.trim() === uid);
}

export async function manageAccountAccess(identity, { uid, action, role, status }) {
  const roleChange = action === "account-role";
  const retry = action === "account-retry-session";
  const actorRole = identity.roles[0];
  if (!isAdminRole(actorRole) || (roleChange && actorRole !== ROLE.SUPERADMIN)) {
    throw new AuthorizationError("Forbidden", 403);
  }
  if (typeof uid !== "string" || !uid || uid.length > 128 || uid.includes("/")
    || uid === "." || uid === ".." || uid === identity.uid
    || (roleChange && (![ROLE.USER, ROLE.USTAAD, ROLE.ADMIN].includes(role)
      || (status !== undefined && !statuses.includes(status))))
    || (!retry && !roleChange && !statuses.includes(status))) {
    throw new AuthorizationError("Invalid account change", 400);
  }

  const auth = getAuth();
  const authUser = await auth.getUser(uid).catch((error) => {
    if (error.code === "auth/user-not-found") throw new AuthorizationError("Account not manageable", 404);
    throw error;
  });
  // Protect legacy superadmin candidates during the audited cutover.
  if (hasLegacySuperadminGrant(uid, authUser.customClaims)) {
    throw new AuthorizationError("Account not manageable", 404);
  }

  const users = adminDB.collection("users");
  const targetRef = users.doc(uid);
  const auditRef = adminDB.collection("workflow_audit").doc();
  const operation = await adminDB.runTransaction(async (transaction) => {
    const actor = (await transaction.get(users.doc(identity.uid))).data();
    if (actor?.role !== actorRole) throw new AuthorizationError("Forbidden", 403);
    assertActiveSession(actor, identity.authTime);

    const target = (await transaction.get(targetRef)).data();
    if (!target || target.accountDeletionPending || !SUPPORTED_ROLES.includes(target.role) || !statuses.includes(target.status)
      || target.role === ROLE.SUPERADMIN) {
      throw new AuthorizationError("Account not manageable", 404);
    }
    if (actorRole !== ROLE.SUPERADMIN && target.role !== ROLE.USTAAD) {
      throw new AuthorizationError("Admins may manage Ustaad accounts only", 403);
    }

    const nextRole = roleChange ? role : target.role;
    const nextStatus = retry ? target.status : status ?? target.status;
    const changed = nextRole !== target.role || nextStatus !== target.status;
    if (target.pendingSessionRevocation) {
      if (changed) throw new AuthorizationError("Finish revoking existing sessions before changing this account again", 409);
      return { id: target.pendingSessionRevocation, cutoff: target.sessionsValidAfter };
    }
    if (!changed) return null;

    const cutoff = Math.max(target.sessionsValidAfter ?? 0, nextAuthSecond());
    transaction.update(targetRef, {
      role: nextRole,
      status: nextStatus,
      sessionsValidAfter: cutoff,
      pendingSessionRevocation: auditRef.id,
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.create(auditRef, {
      actorUid: identity.uid,
      actorRole,
      targetUid: uid,
      event: roleChange ? "account_role_changed" : "account_status_changed",
      details: { previousRole: target.role, previousStatus: target.status, role: nextRole, status: nextStatus },
      createdAt: FieldValue.serverTimestamp(),
    });
    return { id: auditRef.id, cutoff };
  });
  if (!operation) return { success: true, unchanged: true };

  try {
    // A retry can finish a Firestore write that failed after Auth revocation.
    const latest = (await targetRef.get()).data();
    if (latest?.pendingSessionRevocation !== operation.id) return { success: true };
    const authState = await auth.getUser(uid);
    const validAfter = Math.floor(Date.parse(authState.tokensValidAfterTime) / 1000);
    if (!(validAfter >= operation.cutoff)) await auth.revokeRefreshTokens(uid);
    await adminDB.runTransaction(async (transaction) => {
      const target = (await transaction.get(targetRef)).data();
      if (target?.pendingSessionRevocation !== operation.id) return;
      transaction.update(targetRef, {
        sessionsValidAfter: Math.max(operation.cutoff, nextAuthSecond(), Number.isFinite(validAfter) ? validAfter : 0),
        pendingSessionRevocation: FieldValue.delete(),
      });
      transaction.update(adminDB.collection("workflow_audit").doc(operation.id), {
        sessionsRevokedAt: FieldValue.serverTimestamp(),
      });
    });
  } catch (error) {
    console.error("Account session revocation pending", { uid, operation: operation.id, code: error.code });
    throw new AuthorizationError("Account change saved. Retry session revocation to finish.", 503, "revocation-pending");
  }
  return { success: true };
}
