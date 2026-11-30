import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";
import { generateEmbedding } from "@/lib/vertexEmbedding";
import { geminiTranslate } from "@/lib/geminiTranslate";

let cachedItems = null;
let lastLoadTime = 0;
let cachedCount = null;
let lastCountCheck = 0;

const embeddingCache = new Map();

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
    .select("embedding", "question_en", "question_kn", "answer_en", "answer_kn")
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
export async function POST(req) {
  console.time("TOTAL");
  const { query, lang = "en", excludeId, mode, selectedId } = await req.json();
  if (!query?.trim()) {
    console.timeEnd("TOTAL");
    return NextResponse.json({ success: false });
  }

  let embeddingText = expandIslamicTerms(query);
  function isKannada(text = "") {
    return /[\u0C80-\u0CFF]/.test(text);
  }

  console.time("TRANSLATE");

  if (isKannada(query)) {
    const cleanedQuery = query.replace(/[“”‘’]/g, "").trim();
    const translated = await geminiTranslate(cleanedQuery, "en");

    if (translated) {
      embeddingText = translated;
    } else {
      embeddingText = cleanedQuery; // fallback
    }
  }
  console.timeEnd("TRANSLATE");

  embeddingText = expandIslamicTerms(embeddingText);

  embeddingText = expandIslamicTerms(embeddingText);

  const qNorm = normalize(embeddingText); //added just now
  const isKeywordQuery = normalize(query).split(" ").length === 1;
  const isLongQuery = qNorm.length > 80;

  // Intent gate ONLY for English full questions
  if (lang === "en" && !isKeywordQuery && !hasValidIntent(query)) {
    console.timeEnd("TOTAL");
    return NextResponse.json({
      success: true,
      noMatch: true,
      reason: "invalid_intent",
    });
  }

  // exact DB match — whitespace/case insensitive
  console.time("EXACT_DB");

  const items = await loadEmbeddingsIfNeeded();

  const exactMatchItem = items.find(
    (item) => normalize(item.question_en || "") === qNorm,
  );

  console.timeEnd("EXACT_DB");

  if (exactMatchItem && selectedId) {
    const fullDoc = await adminDB
      .collection("qna_items")
      .doc(exactMatchItem.id)
      .get();

    const data = fullDoc.data();

    console.timeEnd("TOTAL");

    return NextResponse.json({
      success: true,
      bestMatch: {
        id: exactMatchItem.id,
        question: lang === "kn" ? data.question_kn : data.question_en,
        answer: lang === "kn" ? data.answer_kn : data.answer_en,
        score: 1,
        editor_note_en: data.editor_note_en || "",
        editor_note_kn: data.editor_note_kn || "",
      },
      related: [],
    });
  }

  console.time("EMBED");

  const cacheKey = normalize(embeddingText);

  let queryEmbedding;

  if (embeddingCache.has(cacheKey)) {
    queryEmbedding = embeddingCache.get(cacheKey);
  } else {
    queryEmbedding = await generateEmbedding(embeddingText);
    embeddingCache.set(cacheKey, queryEmbedding);
  }

  console.timeEnd("EMBED");

  if (!queryEmbedding.length) {
    console.timeEnd("TOTAL");

    return NextResponse.json({ success: false });
  }

  console.time("SIMILARITY");
  const scored = items.map((item) => {
    const question = item.question_en;

    if (!question || !item.embedding) {
      return { ...item, rankScore: 0, confidenceScore: 0 };
    }

    const itemNorm = normalize(question);

    const confidenceScore = cosine(queryEmbedding, item.embedding);

    if (item.id === "T82sDYunkXXTW5BtXDff") {
      console.log("TARGET SEARCH DEBUG:", {
        embeddingText,
        confidenceScore,
        question: item.question_en,
      });
    }
    const lexicalScore = tokenOverlapScore(itemNorm, qNorm);

    const rankScore = confidenceScore;

    return {
      ...item,
      rankScore,
      confidenceScore,
      lexicalScore,
    };
  });

  console.timeEnd("SIMILARITY");

  scored.sort((a, b) => b.rankScore - a.rankScore);

  // Initial search: return suggestions instead of opening an answer.
  // The full Q&A is retrieved now so expanding a suggestion
  // does not require another QA search.

  if (!selectedId) {
    if (isKeywordQuery) {
      const results = scored
        .filter((item) => item.confidenceScore > 0.25)
        .slice(0, 10)
        .map((item) => ({
          id: item.id,
          question: lang === "kn" ? item.question_kn : item.question_en,
        }));

      console.timeEnd("TOTAL");
      return NextResponse.json({ success: true, mode: "explore", results });
    }

    const suggestions = await Promise.all(
      scored
        .filter((item) => item.question_en && item.confidenceScore >= 0.5)
        .slice(0, 5)
        .map(async (item, index) => {
          const doc = await adminDB.collection("qna_items").doc(item.id).get();

          const data = doc.data();

          return {
            id: item.id,
            question: lang === "kn" ? data.question_kn : data.question_en,
            answer: lang === "kn" ? data.answer_kn : data.answer_en,
            score: item.confidenceScore,
            rank: index,

            imamName: data.imam_name || "",
            samputa: data.samputa || "",
            sanchike: data.sanchike || "",
            sourceTitle: data.source_title || "",
          };
        }),
    );

    const targetDebug = scored.find(
      (item) => item.id === "T82sDYunkXXTW5BtXDff",
    );

    console.log("TARGET SCORE:", targetDebug?.confidenceScore);

    if (suggestions.length === 0) {
      console.timeEnd("TOTAL");

      return NextResponse.json({
        success: true,
        noMatch: true,
      });
    }

    return NextResponse.json({
      success: true,
      mode: "suggestions",
      suggestions,
      targetDebug: (() => {
        const target = scored.find(
          (item) => item.id === "T82sDYunkXXTW5BtXDff",
        );

        return target
          ? {
              id: target.id,
              question: target.question_en,
              confidence: target.confidenceScore,
              lexical: target.lexicalScore,
            }
          : null;
      })(),
    });
  }

  console.log(
    "TOP SEARCH RESULTS:",
    scored.slice(0, 5).map((item) => ({
      id: item.id,
      question: item.question_en,
      confidence: item.confidenceScore,
      rank: item.rankScore,
    })),
  );

  const best = scored[0];
  const secondBest = scored[1];

  const semanticGap = secondBest
    ? best.confidenceScore - secondBest.confidenceScore
    : 0;

  const CONFIDENCE_THRESHOLD = isLongQuery ? 0.23 : 0.25;

  if (
    !isKeywordQuery &&
    (!best ||
      best.confidenceScore < CONFIDENCE_THRESHOLD ||
      (best.confidenceScore < 0.32 && semanticGap < 0.03))
  ) {
    const fuzzyMatchItem = items.find((item) => {
      const qEN = normalize(item.question_en || "");
      const qKN = normalize(item.question_kn || "");

      const enScore = tokenOverlapScore(qEN, qNorm);
      const knScore = tokenOverlapScore(qKN, normalize(query));

      return enScore >= 0.7 || knScore >= 0.7;
    });

    if (fuzzyMatchItem) {
      console.timeEnd("TOTAL");

      const fullDoc = await adminDB
        .collection("qna_items")
        .doc(fuzzyMatchItem.id)
        .get();

      const data = fullDoc.data();

      return NextResponse.json({
        success: true,
        bestMatch: {
          id: fuzzyMatchItem.id,
          question: lang === "kn" ? data.question_kn : data.question_en,
          answer: lang === "kn" ? data.answer_kn : data.answer_en,
          score: 0.75,
          editor_note_en: data.editor_note_en || "",
          editor_note_kn: data.editor_note_kn || "",
        },
        related: [],
      });
    }

    console.timeEnd("TOTAL");

    return NextResponse.json({
      success: true,
      noMatch: true,
      reason: "low_confidence",
      debug: scored.slice(0, 10).map((item) => ({
        id: item.id,
        question: item.question_en,
        confidence: item.confidenceScore,
        lexical: item.lexicalScore,
        rank: item.rankScore,
      })),
    });
  }

  const seen = new Set();
  seen.add(best.id);
  if (excludeId) seen.add(excludeId);

  const related = [];

  for (const item of scored) {
    if (related.length === 3) break;
    if (item.confidenceScore < 0.5) continue;
    if (seen.has(item.id)) continue;

    const qText = lang === "kn" ? item.question_kn : item.question_en;

    if (!qText) continue;

    seen.add(item.id);

    related.push({
      id: item.id,
      question: qText,
    });
  }

  // ---------- EXPLORE MODE (keyword search) ----------
  if (isKeywordQuery) {
    const results = scored
      .filter((i) => i.confidenceScore > 0.25)
      .slice(0, 10)
      .map((i) => ({
        id: i.id,
        question: lang === "kn" ? i.question_kn : i.question_en,
      }));

    return NextResponse.json({
      success: true,
      mode: "explore",
      results,
    });
  }
  console.timeEnd("TOTAL");
  const bestDoc = await adminDB.collection("qna_items").doc(best.id).get();

  const bestData = bestDoc.data();

  return NextResponse.json({
    success: true,
    bestMatch: {
      id: best.id,
      question: lang === "kn" ? bestData.question_kn : bestData.question_en,
      answer: lang === "kn" ? bestData.answer_kn : bestData.answer_en,
      score: best.confidenceScore,
      editor_note_en: bestData.editor_note_en || "",
      editor_note_kn: bestData.editor_note_kn || "",
    },
    related,

    debug: scored.slice(0, 5).map((item) => ({
      id: item.id,
      question: item.question_en,
      confidence: item.confidenceScore,
      rank: item.rankScore,
    })),
  });
}
