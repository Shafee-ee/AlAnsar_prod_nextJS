import { adminDB } from "@/lib/firebaseAdmin";
import { withRequiredRole } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { createPublicContentNotification, publicContentNotification } from "@/lib/publicContentNotificationEvents";

async function handleRequest(request) {
  try {
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id : "";
    const status = body?.status;
    if (!id || !["draft", "published"].includes(status)) return Response.json({ error: "Invalid DigiPaper status update" }, { status: 400 });
    const ref = adminDB.collection("digipaper_issues").doc(id);
    const result = await adminDB.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      if (!snapshot.exists) return null;
      const issue = snapshot.data();
      const publishing = status === "published" && issue.status !== "published";
      const version = (Number.isSafeInteger(issue.publicationVersion) ? issue.publicationVersion : 0) + (publishing ? 1 : 0);
      tx.update(ref, {
        status,
        ...(publishing && {
          publishedAt: new Date(), publicationVersion: version,
          publicationNotificationId: publicContentNotification({
            collection: "digipaper_issues", contentId: ref.id, slug: issue.slug || ref.id,
            category: "digipaper", version,
          }).id,
        }),
      });
      if (publishing) createPublicContentNotification(tx, adminDB, publicContentNotification({
        collection: "digipaper_issues", contentId: ref.id, slug: issue.slug || ref.id,
        category: "digipaper", version,
      }));
      return { status };
    });
    return result ? Response.json({ success: true, ...result }) : Response.json({ error: "DigiPaper issue not found" }, { status: 404 });
  } catch (error) {
    console.error("DigiPaper status update failed", error);
    return Response.json({ error: "DigiPaper status update failed" }, { status: 500 });
  }
}

export const POST = withRequiredRole(ROLE.ADMIN, handleRequest);
