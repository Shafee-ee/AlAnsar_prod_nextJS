import { isContentId } from "@/lib/contentIdentifiers";
import { hasPublicContentVisibility } from "@/lib/contentVisibility";
import { adminDB } from "@/lib/firebaseAdmin";
import DigiPaperReader from "../../features/digipaper/DigiPaperReader";

export const dynamic = "force-dynamic";

export default async function IssuePage({ params, searchParams }) {
  const [{ slug }, filters] = await Promise.all([params, searchParams]);
  const snapshot = isContentId(slug) ? await adminDB.collection("digipaper_issues").doc(slug).get() : null;
  const issue = snapshot?.data();
  const available = hasPublicContentVisibility(issue) && issue.status === "published" && Boolean(issue.pdfUrl);
  return (
    <DigiPaperReader
      slug={available ? slug : null}
      title={available ? issue.title : null}
      filters={filters}
    />
  );
}
