import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";
import { PUBLIC_HIJRI_EVENTS, QNA_NOTIFICATION_EVENTS, STAFF_HIJRI_EVENTS } from "@/lib/notificationEvents";
import { inAppNotificationAdapter } from "@/lib/notificationInbox";
import { processNotificationEvents } from "@/lib/notificationProcessor";
import { notificationSchedulerRoute } from "@/lib/notificationSchedulerRoute";
import { fcmNotificationAdapter } from "@/lib/fcmNotificationAdapter";

export const maxDuration = 60;

export const POST = notificationSchedulerRoute({
  secret: "NOTIFICATION_PROCESSOR_SECRET",
  label: "Notification processor",
  enabled: () => process.env.NOTIFICATION_PROCESSOR_ENABLED === "true"
    && Number.isFinite(Date.parse(process.env.NOTIFICATION_PROCESSOR_FROM || "")),
  async run() {
    try {
      const { adminDB } = await import("@/lib/firebaseAdmin");
      const push = process.env.NATIVE_PUSH_DELIVERY_ENABLED === "true";
      return await processNotificationEvents(adminDB, getAuth(), {
        eventTypes: [...STAFF_HIJRI_EVENTS, ...PUBLIC_HIJRI_EVENTS, ...QNA_NOTIFICATION_EVENTS],
        from: Date.parse(process.env.NOTIFICATION_PROCESSOR_FROM),
        allowedChannels: push ? ["in-app", "fcm"] : ["in-app"],
        defaultChannels: push ? ["in-app", "fcm"] : ["in-app"],
        fcmInstallations: true,
        adapters: { "in-app": inAppNotificationAdapter(adminDB), ...(push && { fcm: fcmNotificationAdapter(adminDB, getMessaging()) }) },
      });
    } catch {
      throw new Error("Notification processing unavailable");
    }
  },
});
