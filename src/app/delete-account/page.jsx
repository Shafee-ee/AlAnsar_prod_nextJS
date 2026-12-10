import Link from "next/link";
import { isAccountDeletionEnabled } from "@/lib/accountDeletionAvailability";

export const dynamic = "force-dynamic";

export default function PublicDeleteAccountPage() {
  const enabled = isAccountDeletionEnabled();
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 leading-7">
      <h1 className="text-3xl font-bold">Account deletion / ಖಾತೆ ಅಳಿಸುವಿಕೆ</h1>
      <p className="mt-4">Sign in to request deletion of your Al Ansar Weekly account. The request requires recent authentication and typing <strong>DELETE</strong>.</p>
      <p className="mt-4" lang="kn">ನಿಮ್ಮ ಖಾತೆ ಅಳಿಸಲು ಮೊದಲು ಸೈನ್ ಇನ್ ಮಾಡಿ. ಇತ್ತೀಚಿನ ದೃಢೀಕರಣ ಮತ್ತು <strong>DELETE</strong> ಎಂದು ಟೈಪ್ ಮಾಡುವುದು ಅಗತ್ಯ.</p>
      <p className="mt-4">Deletion removes the account profile, bookmarks and in-app inbox after the protected cleanup job runs. Published Q&A, audit records, provider copies and other retained records are subject to the approved retention policy; no deletion promise is made here for those records.</p>
      <p className="mt-4" lang="kn">ಖಾತೆ ಅಳಿಸುವ ಕೆಲಸದಲ್ಲಿ ಪ್ರೊಫೈಲ್, ಉಳಿಸಿದ ವಿಷಯ ಮತ್ತು ಆ್ಯಪ್ ಇನ್‌ಬಾಕ್ಸ್ ತೆಗೆದುಹಾಕಲಾಗುತ್ತದೆ. ಪ್ರಕಟಿತ ಪ್ರಶ್ನೋತ್ತರ, ಆಡಿಟ್ ದಾಖಲೆಗಳು ಮತ್ತು ಇತರ ಪ್ರತಿಗಳು ಅನುಮೋದಿತ ಉಳಿಕೆ ನೀತಿಗೆ ಒಳಪಟ್ಟಿರುತ್ತವೆ; ಅವುಗಳ ಅಳಿಸುವಿಕೆಗೆ ಇಲ್ಲಿ ಭರವಸೆ ನೀಡಲಾಗುವುದಿಲ್ಲ.</p>
      {!enabled && <p className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4">Self-service deletion is currently unavailable while retention and support decisions are pending. / ಉಳಿಕೆ ಮತ್ತು ಬೆಂಬಲದ ನಿರ್ಧಾರಗಳು ಬಾಕಿ ಇರುವುದರಿಂದ ಸ್ವಯಂ-ಸೇವಾ ಖಾತೆ ಅಳಿಸುವಿಕೆ ಈಗ ಲಭ್ಯವಿಲ್ಲ.</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link className="rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white" href="/app/login?returnTo=%2Fapp%2Fdelete-account">Sign in / ಸೈನ್ ಇನ್</Link>
        <Link className="rounded-lg border border-gray-300 px-4 py-3 font-semibold" href="/privacy-policy">Privacy policy / ಗೌಪ್ಯತಾ ನೀತಿ</Link>
      </div>
    </main>
  );
}
