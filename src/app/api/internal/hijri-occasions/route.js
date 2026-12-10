import { runHijriOccasionScheduler } from "@/lib/hijriOccasionScheduler";
import { notificationSchedulerRoute } from "@/lib/notificationSchedulerRoute";

export const POST = notificationSchedulerRoute({
  secret: "HIJRI_OCCASION_SECRET",
  label: "Hijri occasion",
  async run() {
    const { adminDB } = await import("@/lib/firebaseAdmin");
    return runHijriOccasionScheduler(adminDB);
  },
});
