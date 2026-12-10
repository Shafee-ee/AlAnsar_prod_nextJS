import { adminDB } from "@/lib/firebaseAdmin";
import { AuthorizationError, authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { isContentId } from "@/lib/contentIdentifiers";
import { decodePersonalCursor, readPersonalPage } from "@/lib/personalPagination";
import { localizedQna, readReleasedQna } from "@/lib/releasedQna";

const headers = { "Cache-Control": "private, no-store" };

function publicStatus(data) {
  if (data.status === "published") return "answered";
  if (data.status === "rejected" && data.answer_status !== "rejected") return "closed";
  if (["approved", "assigned", "answer_submitted", "revision_requested", "rejected"].includes(data.status)) return "in_progress";
  return "received";
}

function submissionSummary(id, data) {
  const date = data.createdAt?.toDate?.() ?? new Date(data.createdAt ?? NaN);
  return {
    id,
    question: [data.question_original_exact, data.question_original, data.question_en, data.question_kn]
      .find((value) => typeof value === "string" && value.trim()) || "",
    createdAt: Number.isFinite(date.getTime()) ? date.toISOString() : null,
    status: publicStatus(data),
  };
}

export async function GET(request) {
  try {
    const { uid } = await authorizeRequest(request);
    const params = new URL(request.url).searchParams;
    const submissions = adminDB.collection("qna_submissions");
    if (params.has("id")) {
      const id = params.get("id");
      if (!isContentId(id)) return Response.json({ error: "Invalid submission" }, { status: 400, headers });
      const data = (await submissions.doc(id).get()).data();
      if (data?.userId !== uid) return Response.json({ error: "Submission not found" }, { status: 404, headers });

      const lang = params.get("lang") === "kn" ? "kn" : "en";
      const released = data.status === "published"
        ? await readReleasedQna(data.promoted_qna_id, { submission: { id, data } })
        : null;
      const answer = localizedQna(released, lang);
      return Response.json({ submission: {
        ...submissionSummary(id, data),
        answer: answer ? { text: answer.answer, language: answer.language } : null,
      } }, { headers });
    }

    const cursor = decodePersonalCursor(params.get("cursor"));
    if (params.has("cursor") && !cursor) return Response.json({ error: "Invalid cursor" }, { status: 400, headers });
    const query = submissions.where("userId", "==", uid)
      .select("question_original_exact", "question_original", "question_en", "question_kn", "createdAt", "status", "answer_status");
    const { items, nextCursor } = await readPersonalPage(query, cursor);
    return Response.json({ submissions: items.map((doc) => submissionSummary(doc.id, doc.data())), nextCursor }, { headers });
  } catch (error) {
    if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
    console.error("Personal submissions could not be loaded", error);
    return Response.json({ error: "Unable to load submissions" }, { status: 500, headers });
  }
}
