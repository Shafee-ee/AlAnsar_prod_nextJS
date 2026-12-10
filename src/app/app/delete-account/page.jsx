import { isAccountDeletionEnabled } from "@/lib/accountDeletionAvailability";
import MobileDeleteAccount from "../features/account/MobileDeleteAccount";

export const dynamic = "force-dynamic";

export default function Page() {
  return <MobileDeleteAccount enabled={isAccountDeletionEnabled()} />;
}
