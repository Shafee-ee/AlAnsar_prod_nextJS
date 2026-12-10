export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { localizedQna, readReleasedQna } from "@/lib/releasedQna";

export async function POST(req) {
    const { id, lang = "kn", mobile } = await req.json();

    if (!id) {
        return NextResponse.json({ success: false });
    }

    const data = await readReleasedQna(id);
    if (!data) return NextResponse.json({ success: false }, { headers: { "Cache-Control": "no-store" } });

    const localized = mobile === true ? localizedQna(data, lang === "kn" ? "kn" : "en") : null;
    if (mobile === true && !localized) return NextResponse.json({ success: false }, { headers: { "Cache-Control": "no-store" } });
    return NextResponse.json({
        success: true,
        question: lang === "kn" ? data.question_kn : data.question_en,
        answer: lang === "kn" ? data.answer_kn : data.answer_en,
        id,
        ...(localized && {
            ...localized,
            source: { imamName: data.imam_name ?? null, sourceTitle: data.source_title ?? null, samputa: data.samputa ?? null, sanchike: data.sanchike ?? null },
        }),
    }, { headers: { "Cache-Control": "no-store" } });
}
