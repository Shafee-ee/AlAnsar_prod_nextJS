#!/usr/bin/env node
import fs from "node:fs";

const inputPath = process.argv[2];
if (!inputPath || process.argv.includes("--apply")) {
  console.error("Usage: node scripts/plan-legacy-account-migration.mjs <redacted-inventory.json>");
  console.error("This command is read-only and never applies account changes.");
  process.exit(2);
}

const snapshot = JSON.parse(fs.readFileSync(inputPath, "utf8"));
const profiles = new Map((snapshot.profiles || []).map((profile) => [profile.uid, profile]));
const authUsers = new Map((snapshot.authUsers || []).map((user) => [user.uid, user]));
const adminUids = new Set(snapshot.adminUids || []);
const superadminUids = new Set(snapshot.superadminUids || []);
const uids = new Set([...profiles.keys(), ...authUsers.keys(), ...adminUids, ...superadminUids]);
const rows = [];

for (const uid of [...uids].sort()) {
  const profile = profiles.get(uid) || {};
  const auth = authUsers.get(uid) || {};
  const grants = [];
  if (adminUids.has(uid)) grants.push("admins");
  if (superadminUids.has(uid)) grants.push("SUPERADMIN_UIDS");
  if (auth.customClaims?.admin === true || auth.customClaims?.isAdmin === true) grants.push("admin-claim");
  if (auth.customClaims?.superadmin === true || auth.customClaims?.isSuperAdmin === true) grants.push("superadmin-claim");
  const reasons = [];
  if (!authUsers.has(uid)) reasons.push("missing-auth-user");
  if (!profiles.has(uid)) reasons.push("missing-profile");
  if (grants.includes("SUPERADMIN_UIDS") || grants.includes("superadmin-claim")) reasons.push("protected-superadmin-review");
  if (auth.disabled || profile.status === "inactive") reasons.push("inactive-or-disabled");
  rows.push({ uid, profileRole: profile.role || null, profileStatus: profile.status || null, authDisabled: Boolean(auth.disabled), legacyGrants: grants, action: reasons.length ? "hold-for-review" : "reconcile-profile", reasons });
}

const activeSuperadmins = rows.filter((row) => row.profileRole === "superadmin" && row.profileStatus === "active" && !row.authDisabled);
const output = {
  readOnly: true,
  generatedAt: new Date().toISOString(),
  safeToApply: false,
  lockoutCheck: { activeSuperadminCandidates: activeSuperadmins.map(({ uid }) => uid), requiresIndependentRecoveryPath: true },
  rows,
};
process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
