import { NextResponse } from "next/server";
import {
  authorizeRequest,
  authorizationErrorResponse,
  AuthorizationError,
} from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { adminDB } from "@/lib/firebaseAdmin";
import {
  getQuestionOfDay,
  setQuestionOfDay,
  serializeQuestionOfDay,
  eligibleQuestion,
  istDateKey,
} from "@/lib/questionOfDay";

function publicCandidate(doc) {
  const data = doc.data();
  return {
    id: doc.id,
    questionEn: data.question_en || "",
    questionKn: data.question_kn || data.question_en || "",
  };
}

export async function GET(request) {
  try {
    await authorizeRequest(request, {
      requiredRoles: [ROLE.ADMIN, ROLE.SUPERADMIN],
    });
    const params = new URL(request.url).searchParams;
    const date = params.get("date") || istDateKey();
    const search = (params.get("search") || "").trim().toLowerCase();
    const page = Math.max(
      1,
      Number.parseInt(params.get("page") || "1", 10) || 1,
    );
    const pageSize = Math.min(
      25,
      Math.max(1, Number.parseInt(params.get("pageSize") || "10", 10) || 10),
    );
    const current = await getQuestionOfDay({ dateKey: date });
    const snapshot = await adminDB
      .collection("qna_items")
      .where("status", "==", "published")
      .select(
        "question_en",
        "question_kn",
        "answer_en",
        "answer_kn",
        "visibility",
        "isPublished",
        "deletedAt",
        "createdAt",
        "status",
      )
      .get();
    const all = snapshot.docs
      .filter((doc) => eligibleQuestion(doc.data()))
      .filter((doc) => {
        if (!search) return true;
        const data = doc.data();
        return [data.question_en, data.question_kn, doc.id].some((value) =>
          String(value || "")
            .toLowerCase()
            .includes(search),
        );
      })
      .sort((a, b) =>
        String(b.data().createdAt?.toMillis?.() || 0).localeCompare(
          String(a.data().createdAt?.toMillis?.() || 0),
        ),
      );
    const start = (page - 1) * pageSize;
    return NextResponse.json({
      current: serializeQuestionOfDay(current),
      candidates: all.slice(start, start + pageSize).map(publicCandidate),
      pagination: {
        page,
        pageSize,
        totalCount: all.length,
        totalPages: Math.ceil(all.length / pageSize),
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError || error?.status)
      return authorizationErrorResponse(error);
    console.error("Question of the Day admin read failed", error);
    return NextResponse.json(
      { error: "Unable to load Question of the Day controls." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const identity = await authorizeRequest(request, {
      requiredRoles: [ROLE.ADMIN, ROLE.SUPERADMIN],
    });
    const body = await request.json();
    if (!["manual", "automatic"].includes(body.mode))
      throw new AuthorizationError("Invalid Question of the Day mode", 400);
    const result = await setQuestionOfDay({
      dateKey: body.date,
      mode: body.mode,
      qnaId: body.qnaId,
      actorUid: identity.uid,
    });
    return NextResponse.json({
      success: true,
      question: serializeQuestionOfDay(result),
    });
  } catch (error) {
    if (error instanceof AuthorizationError || error?.status)
      return authorizationErrorResponse(error);
    if (error?.message?.includes("published Q&A"))
      return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Question of the Day admin update failed", error);
    return NextResponse.json(
      { error: "Unable to update Question of the Day." },
      { status: 500 },
    );
  }
}
