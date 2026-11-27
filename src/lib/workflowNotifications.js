import { getAuth } from "firebase-admin/auth";
import { adminDB } from "@/lib/firebaseAdmin";
import { resolveUserRole } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";

const adminRoles = [ROLE.ADMIN, ROLE.SUPERADMIN];

export async function getWorkflowAdminRecipients() {
  const [users, legacy] = await Promise.all([
    adminDB.collection("users").get(),
    adminDB.collection("admins").get(),
  ]);
  const recipients = new Set([
    ...legacy.docs.map((doc) => doc.id),
    ...(process.env.ADMIN_UIDS || "").split(","),
    ...(process.env.SUPERADMIN_UIDS || "").split(","),
  ].map((uid) => uid.trim()).filter(Boolean));
  await Promise.all(users.docs.map(async (doc) => {
    const profile = doc.data();
    if (profile.status !== "active") return;
    if (adminRoles.includes(profile.role)) { recipients.add(doc.id); return; }
    try {
      const authUser = await getAuth().getUser(doc.id);
      const role = await resolveUserRole(doc.id, { uid: doc.id, ...(authUser.customClaims || {}) }, profile);
      if (adminRoles.includes(role)) recipients.add(doc.id);
    } catch { /* Stale profiles do not receive workflow notifications. */ }
  }));
  return [...recipients];
}
