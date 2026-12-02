import { adminDB } from "@/lib/firebaseAdmin";
import DigiPaperReader from "../../features/digipaper/DigiPaperReader";

export const dynamic = "force-dynamic";

export default async function IssuePage({ params, searchParams }) {
  const [{ slug }, filters] = await Promise.all([params, searchParams]);
  const snapshot = slug.includes("/") ? null : await adminDB.collection("digipaper_issues").doc(slug).get();
  const issue = snapshot?.data();
  return (
    <DigiPaperReader
      slug={issue?.status === "published" && issue.pdfUrl ? slug : null}
      title={issue?.status === "published" ? issue.title : null}
      filters={filters}
    />
  );
}
