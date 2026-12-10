import { adminDB } from "@/lib/firebaseAdmin";
import { hasPublicContentVisibility } from "@/lib/contentVisibility";
import { isContentId } from "@/lib/contentIdentifiers";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function EpaperViewer({ params }) {
  const { slug } = await params;

  const snap = isContentId(slug) ? await adminDB.collection("digipaper_issues").doc(slug).get() : null;
  const issue = snap?.data();
  if (!hasPublicContentVisibility(issue) || issue.status !== "published" || !issue.pdfUrl) notFound();

  return (
    <div className="relative h-screen ">
      <Link
        href="/digipaper"
        className="absolute left-5 top-4 z-50 text-white font-medium active:scale-95 transition-transform"
      >
        ← Back
      </Link>
      <iframe
        src={`/pdfjs/web/viewer.html?file=/api/pdf/${slug}#zoom=page-height`}
        className="w-full h-screen border-0"
        title={issue.title}
      />
    </div>
  );
}
