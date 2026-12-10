import { registerHooks } from "node:module";
import { isAccountDeletionEnabled } from "../src/lib/accountDeletionAvailability.js";

const uid = process.argv[2];
if (!isAccountDeletionEnabled() || !uid || process.argv.length !== 3 || uid.includes("/") || /^\.{1,2}$/.test(uid)) {
  throw new Error("Use the loopback demo emulator environment and supply one pending account UID.");
}
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
    return next(specifier, context);
  },
});
try {
  const { runPendingAccountDeletion } = await import("../src/lib/accountDeletion.js");
  await runPendingAccountDeletion(uid);
  console.log("Account deletion completed.");
} finally {
  const { adminDB } = await import("../src/lib/firebaseAdmin.js");
  await adminDB.terminate();
  hooks.deregister();
}
