import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";
import { readRankedReleasedQna, readReleasedQna } from "@/lib/releasedQna";

let cachedItems = null;
let lastLoadTime = 0;

async function loadItems() {
  const now = Date.now();

  if (cachedItems && now - lastLoadTime < 10 * 60 * 1000) {
    return cachedItems;
  }

  const snapshot = await adminDB
    .collection("qna_items")
    .select("embedding")
    .get();

  cachedItems = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  lastLoadTime = now;
  return cachedItems;
}

function cosine(a = [], b = []) {
  let dot = 0;
  let na = 0;
  let nb = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }

  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

export async function GET(request, { params }) {
  try {
    const { id } = await params;

    const current = await readReleasedQna(id);
    if (!current) {
      return NextResponse.json(
        { success: false, reason: "not-found" },
        { status: 404 },
      );
    }

    const embedding = current.embedding || [];

    if (!embedding.length) {
      return NextResponse.json({ success: true, results: [] });
    }

    const items = await loadItems();

    const ranked = items
      .filter((item) => item.id !== id && item.embedding?.length)
      .map((item) => ({ id: item.id, score: cosine(embedding, item.embedding) }))
      .sort((a, b) => b.score - a.score);
    const entries = await readRankedReleasedQna(ranked, 10);
    const results = entries.map(({ candidate, data }) => ({
      id: candidate.id,
      question_en: data.question_en || "",
      question_kn: data.question_kn || "",
      image_urls: data.image_urls || [],
      score: candidate.score,
    }));

    return NextResponse.json({ success: true, results });
  } catch (error) {
    console.error("Related questions error:", error);

    return NextResponse.json(
      { success: false, reason: "server-error" },
      { status: 500 },
    );
  }
}
