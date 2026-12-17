import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { hasPublicContentVisibility } from "@/lib/contentVisibility";
import { readReleasedQna } from "@/lib/releasedQna";

export const EDITORIAL_TYPES = Object.freeze(["qna", "article", "digipaper"]);

export function engagementKey(type, id) { return createHash("sha256").update(`${type}:${id}`).digest("hex"); }

export async function resolveEditorialTarget(type, id) {
  if (!EDITORIAL_TYPES.includes(type) || typeof id !== "string" || !/^[^/]{1,240}$/.test(id)) return null;
  if (type === "qna") return (await readReleasedQna(id)) ? { type, id } : null;
  const collection = type === "article" ? "articles" : "digipaper_issues";
  const data = (await adminDB.collection(collection).doc(id).get()).data();
  return data && hasPublicContentVisibility(data) && data.status === "published" ? { type, id } : null;
}

export function engagementRef(type, id) { return adminDB.collection("content_engagement").doc(engagementKey(type, id)); }
export { FieldValue };
