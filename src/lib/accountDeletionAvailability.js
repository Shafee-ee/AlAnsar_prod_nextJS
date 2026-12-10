export function isAccountDeletionEnabled(env = process.env) {
  const loopback = /^127\.0\.0\.1:\d+$/;
  const emulatorEnabled = env.ACCOUNT_DELETION_TEST_ENABLED === "true"
    && /^demo-[a-z0-9-]+$/.test(env.GCLOUD_PROJECT || "")
    && env.FIREBASE_PROJECT_ID === env.GCLOUD_PROJECT
    && loopback.test(env.FIREBASE_AUTH_EMULATOR_HOST || "")
    && loopback.test(env.FIRESTORE_EMULATOR_HOST || "");
  const productionEnabled = env.ACCOUNT_DELETION_ENABLED === "true"
    && env.ACCOUNT_DELETION_POLICY_APPROVED === "true";
  return emulatorEnabled || productionEnabled;
}
