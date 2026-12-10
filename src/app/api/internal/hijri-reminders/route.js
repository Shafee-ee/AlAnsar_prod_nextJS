import { runHijriReminderScheduler } from "@/lib/hijriReminderScheduler";
import { notificationSchedulerRoute } from "@/lib/notificationSchedulerRoute";

export const POST = notificationSchedulerRoute({
  secret: "HIJRI_REMINDER_SECRET",
  label: "Hijri reminder",
  async run() {
    const { adminDB } = await import("@/lib/firebaseAdmin");
    return runHijriReminderScheduler(adminDB);
  },
});
