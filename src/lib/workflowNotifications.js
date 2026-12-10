import { getAuth } from "firebase-admin/auth";
import { adminDB } from "@/lib/firebaseAdmin";
import { activeRoleRecipients } from "./notificationRecipients.js";

export function getWorkflowAdminRecipients() {
  return activeRoleRecipients(adminDB, getAuth());
}
