import { getAuth } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "/home/shafee-ee/Projects/AlAnsarWeekly/src/lib/firebaseAdmin.js";
import {
  createDevotionalDraft,
  initializeDevotionalCategories,
  updateDevotionalEntry,
} from "/home/shafee-ee/Projects/AlAnsarWeekly/src/lib/devotionalDatabase.js";
import {
  archiveDevotionalEntry,
  generateDevotionalPublicationRelease,
  publishDevotionalRevision,
  rollbackDevotionalRelease,
  unpublishDevotionalEntry,
} from "/home/shafee-ee/Projects/AlAnsarWeekly/src/lib/devotionalPublication.js";

const adminActor = { uid: "stage5h-admin", role: "admin" };
const superadminActor = { uid: "stage5h-superadmin", role: "superadmin" };
const password = "Stage5H-local-only-2026!";

async function account(uid, email, role) {
  const auth = getAuth();
  try { await auth.deleteUser(uid); } catch (error) { if (error.code !== "auth/user-not-found") throw error; }
  await auth.createUser({ uid, email, password, emailVerified: true, displayName: role });
  await adminDB.collection("users").doc(uid).set({
    uid, email, displayName: role, phoneNumber: "", role, status: "active",
    sessionsValidAfter: 0, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  });
}

async function entry(headingEn, categoryId, displayOrder) {
  const created = await createDevotionalDraft(undefined, {
    categoryId, headingEn, headingKn: `${headingEn} Kannada`,
    textArabic: "  اللَّهُمَّ\r\nرَبِّ اغْفِرْ لِي  ",
    sourceReference: "Stage 5H isolated fixture", displayOrder,
  }, adminActor);
  return created.contentId;
}

async function savedRevision(contentId) {
  return (await adminDB.collection("devotionals").doc(contentId).get()).data().contentRevision;
}

await initializeDevotionalCategories();
await account(adminActor.uid, "stage5h-admin@example.test", "admin");
await account(superadminActor.uid, "stage5h-superadmin@example.test", "superadmin");

const released = await entry("Stage 5H released baseline", "jalsa", 1);
const second = await entry("Stage 5H second approved entry", "adkar", 2);
const awaiting = await entry("Stage 5H approved awaiting release", "dua", 3);
const unpublished = await entry("Stage 5H unpublished exclusion", "prayer", 4);
const archived = await entry("Stage 5H archived exclusion", "moulid", 5);

for (const contentId of [released, second, awaiting, unpublished]) {
  await publishDevotionalRevision(undefined, contentId, { actor: adminActor, expectedContentRevision: await savedRevision(contentId) });
}
await archiveDevotionalEntry(undefined, archived, { actor: adminActor, expectedContentRevision: await savedRevision(archived) });
await unpublishDevotionalEntry(undefined, unpublished, { actor: adminActor, expectedContentRevision: await savedRevision(unpublished) });

const releaseOne = await generateDevotionalPublicationRelease(undefined, { actor: adminActor, operationId: "stage5h-release-one" });
await updateDevotionalEntry(undefined, released, { headingEn: "Stage 5H unapproved edit" }, { actor: adminActor, expectedContentRevision: await savedRevision(released) });
const releaseTwo = await generateDevotionalPublicationRelease(undefined, { actor: adminActor, operationId: "stage5h-release-two" });
try {
  await generateDevotionalPublicationRelease(undefined, { actor: adminActor, operationId: "stage5h-failed-release", failAfterItems: 1 });
} catch (error) {
  if (error.code !== "FORCED_RELEASE_FAILURE") throw error;
}
const rollback = await rollbackDevotionalRelease(undefined, releaseOne.releaseId, {
  actor: superadminActor, operationId: "stage5h-rollback", reason: "Verify isolated rollback and rebase controls",
});

console.log(JSON.stringify({
  project: process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT,
  accounts: {
    admin: { email: "stage5h-admin@example.test", password },
    superadmin: { email: "stage5h-superadmin@example.test", password },
  },
  entries: { released, second, awaiting, unpublished, archived },
  releases: { releaseOne: releaseOne.releaseId, releaseTwo: releaseTwo.releaseId, rollback: rollback.releaseId },
  failedOperationId: "stage5h-failed-release",
  rollbackLock: true,
}, null, 2));
