import { NOTIFICATION_DELIVERIES, NOTIFICATION_INBOX } from "./notificationEvents.js";
import { getAuth } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { assertActiveSession, AuthorizationError } from "@/lib/authorization";
import { ROLE } from "./roles.js";
import { isAccountDeletionEnabled } from "./accountDeletionAvailability.js";
import { removeAccountPushDevices } from "./nativePushDevices.js";

const recentSeconds = 5 * 60;

function refs(uid) {
  return {
    profile: adminDB.collection("users").doc(uid),
    job: adminDB.collection("account_deletions").doc(uid),
  };
}

function requireDeletionEnabled() {
  if (!isAccountDeletionEnabled()) throw new AuthorizationError("Account deletion is unavailable", 404, "deletion-unavailable");
}

function protectedStaff(uid, claims = {}) {
  return ["admin", "isAdmin", "superadmin", "isSuperAdmin"].some((key) => claims[key] === true)
    || [process.env.ADMIN_UIDS, process.env.SUPERADMIN_UIDS].some((list) =>
      (list || "").split(",").some((value) => value.trim() === uid));
}

export async function requestAccountDeletion({ uid, authTime }) {
  requireDeletionEnabled();
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(authTime) || authTime > now || now - authTime >= recentSeconds) {
    throw new AuthorizationError("Sign in recently before deleting your account", 409, "recent-authentication-required");
  }
  const authUser = await getAuth().getUser(uid);
  const { profile, job } = refs(uid);
  const legacyGrant = adminDB.collection("admins").doc(uid);

  await adminDB.runTransaction(async (transaction) => {
    const [account, deletion, legacy] = await transaction.getAll(profile, job, legacyGrant);
    if (account.data()?.role !== ROLE.USER || authUser.disabled || protectedStaff(uid, authUser.customClaims) || legacy.exists) {
      throw new AuthorizationError("This account cannot be deleted here", 403, "deletion-restricted");
    }
    if (deletion.exists) throw new AuthorizationError("Account deletion has already been requested", 409, "deletion-pending");
    assertActiveSession(account.data(), authTime);
    transaction.create(job, { state: "cleanup", requestedAt: FieldValue.serverTimestamp() });
    transaction.update(profile, {
      status: "inactive",
      accountDeletionPending: true,
      sessionsValidAfter: Math.max(account.get("sessionsValidAfter") || 0, now + 1),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
}

async function ignoreMissingAuthUser(operation) {
  try { await operation(); }
  catch (error) { if (error.code !== "auth/user-not-found") throw error; }
}

async function clearNotificationRecords(collection, uid) {
  const query = collection.where("recipientUid", "==", uid).limit(250);
  for (;;) {
    const { docs } = await query.get();
    if (!docs.length) return;
    const batch = adminDB.batch();
    docs.forEach(({ ref }) => batch.delete(ref));
    await batch.commit();
  }
}

async function clearUserEngagement(uid) {
  for (const [subcollection, counter] of [["likes", "likeCount"], ["comments", "commentCount"]]) {
    const query = adminDB.collectionGroup(subcollection).where("uid", "==", uid).limit(200);
    for (;;) {
      const snapshot = await query.get();
      if (!snapshot.docs.length) break;
      const batch = adminDB.batch();
      snapshot.docs.forEach((doc) => {
        const parent = doc.ref.parent.parent;
        batch.delete(doc.ref);
        if (parent) batch.update(parent, { [counter]: FieldValue.increment(-1), updatedAt: FieldValue.serverTimestamp() });
      });
      await batch.commit();
    }
  }
}

async function releaseRegistration(uid) {
  const usernames = adminDB.collection("usernames").where("uid", "==", uid);
  const challenge = adminDB.collection("registration_challenges").doc(uid);
  await adminDB.runTransaction(async (transaction) => {
    const [reserved, current] = await Promise.all([transaction.get(usernames), transaction.get(challenge)]);
    const data = current.data();
    const ownsChallenge = data?.uid === uid;
    const pointer = ownsChallenge && /^[a-f0-9]{64}$/.test(data.emailDigest || "")
      ? await transaction.get(adminDB.collection("registration_email_challenges").doc(data.emailDigest)) : null;
    if (pointer?.data()?.challengeId === uid) transaction.delete(pointer.ref);
    if (ownsChallenge) transaction.delete(challenge);
    reserved.docs.forEach(({ ref }) => transaction.delete(ref));
  });
}

export async function runPendingAccountDeletion(uid) {
  requireDeletionEnabled();
  const { profile, job } = refs(uid);
  const [account, operation] = await Promise.all([profile.get(), job.get()]);
  const state = operation.get("state");
  if (state === "complete") return;
  if (!account.get("accountDeletionPending") || !["cleanup", "delete-auth"].includes(state)) {
    throw new Error("No pending account deletion");
  }

  const auth = getAuth();
  if (state === "cleanup") {
    await ignoreMissingAuthUser(() => auth.updateUser(uid, { disabled: true }));
    await ignoreMissingAuthUser(() => auth.revokeRefreshTokens(uid));
    await adminDB.recursiveDelete(profile.collection("bookmarks"));
    await clearUserEngagement(uid);
    await adminDB.recursiveDelete(profile.collection("notification_devices"));
    await removeAccountPushDevices(adminDB, uid);
    await clearNotificationRecords(adminDB.collection(NOTIFICATION_INBOX), uid);
    await clearNotificationRecords(adminDB.collectionGroup(NOTIFICATION_DELIVERIES), uid);
    await releaseRegistration(uid);
    await adminDB.runTransaction(async (transaction) => {
      if ((await transaction.get(job)).get("state") === "cleanup") transaction.update(job, { state: "delete-auth" });
    });
  }

  await ignoreMissingAuthUser(() => auth.deleteUser(uid));
  await adminDB.runTransaction(async (transaction) => {
    const current = await transaction.get(job);
    if (current.get("state") === "complete") return;
    transaction.delete(profile);
    transaction.update(job, { state: "complete", completedAt: FieldValue.serverTimestamp() });
  });
}
