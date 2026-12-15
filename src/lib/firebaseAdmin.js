import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage"; // ✅ ADD THIS

let app;

const emulatorMode = process.env.FIREBASE_EMULATOR_MODE === "true";
if (emulatorMode) {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || "";
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || "";
  if (projectId !== "demo-stage5b" || !/^(127\.0\.0\.1|localhost):\d+$/.test(authHost)
    || !/^(127\.0\.0\.1|localhost):\d+$/.test(firestoreHost)) {
    throw new Error("Firebase emulator mode requires demo-stage5b with loopback Auth and Firestore emulators.");
  }
}

if (!getApps().length) {
  const raw = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
  const config = {
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT,
    storageBucket: emulatorMode ? "demo-stage5b.appspot.com" : "alansarweekly-a8d84.firebasestorage.app",
  };
  if (!emulatorMode) config.credential = cert(JSON.parse(raw));
  app = initializeApp(config);
} else {
  app = getApps()[0];
}

export const adminDB = getFirestore(app);
export const adminStorage = getStorage(app); // ✅ ADD THIS
