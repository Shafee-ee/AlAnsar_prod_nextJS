import { NextResponse } from "next/server";
import { getQuestionOfDay, serializeQuestionOfDay } from "@/lib/questionOfDay";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const language =
      new URL(request.url).searchParams.get("lang") === "kn" ? "kn" : "en";
    const result = await getQuestionOfDay();
    if (!result)
      return NextResponse.json(
        { available: false, question: null },
        {
          headers: {
            "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
          },
        },
      );
    return NextResponse.json(
      { available: true, question: serializeQuestionOfDay(result, language) },
      {
        headers: {
          "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
        },
      },
    );
  } catch (error) {
    console.error("Question of the Day read failed", error);
    return NextResponse.json(
      { available: false, error: "Question of the Day is unavailable." },
      { status: 503 },
    );
  }
}
