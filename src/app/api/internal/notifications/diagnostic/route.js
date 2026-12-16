import { getAuth } from "firebase-admin/auth";
import { getApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { PUBLIC_HIJRI_EVENTS, QNA_NOTIFICATION_EVENTS, STAFF_HIJRI_EVENTS } from "@/lib/notificationEvents";

export const maxDuration = 30;

function safeError(error) {
  const clean = (value) => String(value || "unknown")
    .replace(/(private[_ -]?key|access[_ -]?token|authorization|bearer|secret|credential|token)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
    .replace(/\s+/g, " ")
    .slice(0, 240);
  return { name: clean(error?.name), code: clean(error?.code), message: clean(error?.message) };
}

async function check(label, action) {
  try {
    await action();
    return { label, ok: true };
  } catch (error) {
    return { label, ok: false, error: safeError(error) };
  }
}

export async function POST(request) {
  if (process.env.VERCEL_ENV !== "preview" || !request.headers.get("x-vercel-protection-bypass")) {
    return Response.json({ error: "Preview diagnostic unavailable." }, { status: 404 });
  }
  try {
    const checks = [];
    let adminDB;
    let auth;
    try {
      const admin = await import("@/lib/firebaseAdmin");
      adminDB = admin.adminDB;
      auth = getAuth();
      const app = getApp();
      checks.push({
        label: "firebase-initialization",
        ok: true,
        projectId: app.options.projectId || null,
        storageBucket: app.options.storageBucket || null,
      });
    } catch (error) {
      checks.push({ label: "firebase-initialization", ok: false, error: safeError(error) });
    }

    checks.push({
      label: "notification-configuration",
      ok: true,
      processorEnabled: process.env.NOTIFICATION_PROCESSOR_ENABLED === "true",
      processorFrom: process.env.NOTIFICATION_PROCESSOR_FROM || null,
      processorFromValid: Number.isFinite(Date.parse(process.env.NOTIFICATION_PROCESSOR_FROM || "")),
      pushDeliveryEnabled: process.env.NATIVE_PUSH_DELIVERY_ENABLED === "true",
      credentialsJsonPresent: Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON),
    });

    if (adminDB) {
      checks.push(await check("firestore-notification-events-read", async () => {
        await adminDB.collection("notification_events").limit(1).get();
      }));
      const eventTypes = [...STAFF_HIJRI_EVENTS, ...PUBLIC_HIJRI_EVENTS, ...QNA_NOTIFICATION_EVENTS];
      const now = Date.now();
      checks.push(await check("processor-pending-discovery-read", async () => {
        await adminDB.collection("notification_events").where("type", "in", eventTypes)
          .where("status", "==", "pending").where("scheduledAt", ">=", 0)
          .where("scheduledAt", "<=", now).orderBy("scheduledAt").limit(5).get();
      }));
      checks.push(await check("processor-retry-discovery-read", async () => {
        await adminDB.collection("notification_events").where("type", "in", eventTypes)
          .where("status", "==", "processing").where("nextAttemptAt", "<=", now)
          .orderBy("nextAttemptAt").limit(5).get();
      }));
      checks.push(await check("firestore-users-read", async () => {
        await adminDB.collection("users").limit(1).get();
      }));
      checks.push(await check("firebase-messaging-initialization", async () => {
        getMessaging();
      }));
    } else {
      checks.push({ label: "firestore-notification-events-read", ok: false, error: { name: "Skipped", code: "firebase-init-failed", message: "Firebase initialization failed" } });
      checks.push({ label: "processor-pending-discovery-read", ok: false, error: { name: "Skipped", code: "firebase-init-failed", message: "Firebase initialization failed" } });
      checks.push({ label: "processor-retry-discovery-read", ok: false, error: { name: "Skipped", code: "firebase-init-failed", message: "Firebase initialization failed" } });
      checks.push({ label: "firestore-users-read", ok: false, error: { name: "Skipped", code: "firebase-init-failed", message: "Firebase initialization failed" } });
      checks.push({ label: "firebase-messaging-initialization", ok: false, error: { name: "Skipped", code: "firebase-init-failed", message: "Firebase initialization failed" } });
    }
    if (auth) {
      checks.push(await check("firebase-auth-read", async () => {
        await auth.listUsers(1);
      }));
    } else {
      checks.push({ label: "firebase-auth-read", ok: false, error: { name: "Skipped", code: "firebase-init-failed", message: "Firebase initialization failed" } });
    }

    return Response.json({ checked: true, readOnly: true, fcmSendAttempted: false,
      failures: checks.filter((checkResult) => !checkResult.ok), checks });
  } catch (error) {
    return Response.json({ checked: true, readOnly: true, fcmSendAttempted: false,
      failures: [{ label: "diagnostic-runtime", ok: false, error: safeError(error) }] }, { status: 503 });
  }
}
