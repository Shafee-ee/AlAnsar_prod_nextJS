import { initializeApp, getApps } from "firebase/app";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectStorageEmulator, getStorage } from "firebase/storage";
import { connectAuthEmulator, getAuth, indexedDBLocalPersistence, initializeAuth } from "firebase/auth";
import { Capacitor } from "@capacitor/core";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];

export const db = getFirestore(app);
export const storage = getStorage(app);
export const auth = Capacitor.isNativePlatform()
  ? (() => {
      try {
        return initializeAuth(app, { persistence: indexedDBLocalPersistence });
      } catch {
        return getAuth(app);
      }
    })()
  : getAuth(app);

const emulatorMode = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_MODE === "true";
const emulatorHost = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_HOST || "127.0.0.1";
const emulatorProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
if (emulatorMode) {
  if (emulatorProject !== "demo-stage5b" || !/^(127\.0\.0\.1|localhost)$/.test(emulatorHost)) {
    throw new Error("Firebase emulator mode requires demo-stage5b and a loopback emulator host.");
  }
  connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, 8080);
  connectStorageEmulator(storage, emulatorHost, 9199);
}

export default app;
