import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";
import { generateEmbedding } from "@/lib/vertexEmbedding";
import { geminiTranslate } from "@/lib/geminiTranslate";
import { readRankedReleasedQna } from "@/lib/releasedQna";
import { createQnaSearchReceipt } from "@/lib/qnaSearchReceipt";

let cachedItems = null;
let lastLoadTime = 0;
let cachedCount = null;
let lastCountCheck = 0;

const embeddingCache = new Map();

function searchResponse(data, query) {
  try {
    return NextResponse.json({ ...data, searchReceipt: createQnaSearchReceipt(query) });
  } catch (error) {
    console.error("Q&A search completed but submission proof could not be issued:", error?.message);
    return NextResponse.json({ ...data, searchReceipt: null });
  }
}

async function loadEmbeddingsIfNeeded() {
  const now = Date.now();

  // Check the database count only every 30 seconds.
  if (!cachedItems || now - lastCountCheck >= 30 * 1000) {
    const countSnap = await adminDB.collection("qna_items").count().get();

    cachedCount = countSnap.data().count;
    lastCountCheck = now;
  }

  // Cache is still valid.
  if (
    cachedItems &&
    cachedItems.length === cachedCount &&
    now - lastLoadTime < 10 * 60 * 1000
  ) {
    return cachedItems;
  }

  // Reload embeddings.
  const snap = await adminDB
    .collection("qna_items")
    .select("embedding", "question_en", "question_kn")
    .get();

  cachedItems = snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  }));

  cachedCount = cachedItems.length;
  lastLoadTime = now;

  return cachedItems;
}

function normalize(s = "") {
  return s
    .toLowerCase()
    .replace(/[“”‘’]/g, "")
    .replace(/[.,!?;:]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function expandIslamicTerms(query = "") {
  return query
    .replace(/\bniyyat\b/gi, "niyyat intention")
    .replace(/\bniyyah\b/gi, "niyyah intention")
    .replace(/\bqala\b/gi, "qala qada missed")
    .replace(/\bqada\b/gi, "qada missed")
    .replace(/\bqadha\b/gi, "qadha qada missed");
}

function hasValidIntent(query = "") {
  const q = normalize(query);

  if (q.length < 8) return false;

  const words = q.split(" ");
  if (words.length < 2) return false;

  return true;
}

function cosine(a = [], b = []) {
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

function tokenOverlapScore(question = "", query = "") {
  const stopWords = new Set([
    "what",
    "is",
    "the",
    "a",
    "an",
    "of",
    "to",
    "and",
    "or",
    "in",
    "on",
    "for",
    "by",
    "with",
    "how",
    "when",
    "where",
    "who",
    "why",
  ]);

  const questionTokens = new Set(
    normalize(question)
      .split(" ")
      .filter((word) => word && !stopWords.has(word)),
  );

  const queryTokens = new Set(
    normalize(query)
      .split(" ")
      .filter((word) => word && !stopWords.has(word)),
  );

  let overlap = 0;

  for (const word of queryTokens) {
    if (questionTokens.has(word)) overlap++;
  }

  return overlap / Math.max(queryTokens.size, 1);
}
function publicResult({ candidate, data }, lang) {
  return { id: candidate.id, question: data[`question_${lang}`] || "" };
}

function bestMatch(row, lang, score) {
  return {
    ...publicResult(row, lang),
    answer: row.data[`answer_${lang}`],
    score,
    editor_note_en: row.data.editor_note_en || "",
    editor_note_kn: row.data.editor_note_kn || "",
  };
}

export async function POST(req) {
  const { query, lang: requestedLang, excludeId, selectedId } = await req.json();
  if (typeof query !== "string" || !query.trim()) {
    return NextResponse.json({ success: false });
  }

  const lang = requestedLang === "kn" ? "kn" : "en";
  let embeddingText = query;
  if (/[\u0C80-\u0CFF]/.test(query)) {
    const cleanedQuery = query.replace(/[“”‘’]/g, "").trim();
    embeddingText = (await geminiTranslate(cleanedQuery, "en")) || cleanedQuery;
  }
  embeddingText = expandIslamicTerms(embeddingText);
  const qNorm = normalize(embeddingText);
  const isKeywordQuery = normalize(query).split(" ").length === 1;

  if (lang === "en" && !isKeywordQuery && !hasValidIntent(query)) {
    return searchResponse({ success: true, noMatch: true, reason: "invalid_intent" }, query);
  }

  const items = await loadEmbeddingsIfNeeded();
  if (selectedId) {
    const exact = items.filter((item) => normalize(item.question_en || "") === qNorm);
    const [match] = await readRankedReleasedQna(exact, 1);
    if (match) return searchResponse({ success: true, bestMatch: bestMatch(match, lang, 1), related: [] }, query);
  }

  let queryEmbedding = embeddingCache.get(qNorm);
  if (!queryEmbedding) {
    queryEmbedding = await generateEmbedding(embeddingText);
    if (queryEmbedding.length) embeddingCache.set(qNorm, queryEmbedding);
  }
  if (!queryEmbedding.length) return NextResponse.json({ success: false });

  const scored = items
    .map((item) => ({
      ...item,
      score: item.question_en && item.embedding ? cosine(queryEmbedding, item.embedding) : 0,
    }))
    .sort((a, b) => b.score - a.score);

  if (isKeywordQuery) {
    const rows = await readRankedReleasedQna(scored.filter((item) => item.score > 0.25), 10);
    return searchResponse({ success: true, mode: "explore", results: rows.map((row) => publicResult(row, lang)) }, query);
  }

  if (!selectedId) {
    const rows = await readRankedReleasedQna(scored.filter((item) => item.score >= 0.5), 5);
    if (!rows.length) return searchResponse({ success: true, noMatch: true }, query);
    const suggestions = rows.map((row, rank) => ({
      ...publicResult(row, lang),
      answer: row.data[`answer_${lang}`],
      score: row.candidate.score,
      rank,
      imamName: row.data.imam_name || "",
      samputa: row.data.samputa || "",
      sanchike: row.data.sanchike || "",
      sourceTitle: row.data.source_title || "",
    }));
    return searchResponse({ success: true, mode: "suggestions", suggestions }, query);
  }

  const threshold = qNorm.length > 80 ? 0.23 : 0.25;
  const rows = await readRankedReleasedQna(scored.filter((item) => item.score >= threshold), 5);
  const [best, second] = rows;
  const score = best?.candidate.score;
  const gap = second ? score - second.candidate.score : 0;
  if (!best || (score < 0.32 && gap < 0.03)) {
    const normalizedQuery = normalize(query);
    const fuzzy = items.filter((item) =>
      tokenOverlapScore(item.question_en || "", qNorm) >= 0.7
      || tokenOverlapScore(item.question_kn || "", normalizedQuery) >= 0.7,
    );
    const [match] = await readRankedReleasedQna(fuzzy, 1);
    if (match) return searchResponse({ success: true, bestMatch: bestMatch(match, lang, 0.75), related: [] }, query);
    return searchResponse({ success: true, noMatch: true, reason: "low_confidence" }, query);
  }

  const related = rows.slice(1)
    .filter((row) => row.candidate.id !== excludeId && row.candidate.score >= 0.5)
    .map((row) => publicResult(row, lang))
    .filter((row) => row.question)
    .slice(0, 3);
  return searchResponse({ success: true, bestMatch: bestMatch(best, lang, score), related }, query);
}
