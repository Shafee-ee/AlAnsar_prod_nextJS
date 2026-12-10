import { readReleasedQna } from "@/lib/releasedQna";
import { notFound } from "next/navigation";
import QnaContent from "@/components/QnaContent";

async function getQnaById(id) {
  const data = await readReleasedQna(id);
  if (!data) return null;
  return {
    question_en: data.question_en || "", question_kn: data.question_kn || "",
    answer_en: data.answer_en || "", answer_kn: data.answer_kn || "",
    editor_note_en: data.editor_note_en || "", editor_note_kn: data.editor_note_kn || "",
    image_urls: Array.isArray(data.image_urls) ? data.image_urls : [],
    imam_name: data.imam_name || null, source_title: data.source_title || null,
    samputa: data.samputa ?? null, sanchike: data.sanchike ?? null,
  };
}

export async function generateMetadata(props) {
  const params = await props.params;
  const searchParams = await props.searchParams;

  const { id } = params;
  const lang = searchParams?.lang === "en" ? "en" : "kn";
  const data = await getQnaById(id);

  if (!data) return {};

  const rawQuestion =
    lang === "kn"
      ? data.question_kn || data.question_en
      : data.question_en || data.question_kn || "Al Ansar Weekly";

  const shortenedQuestion =
    rawQuestion.length > 60 ? rawQuestion.slice(0, 57) + "..." : rawQuestion;

  const rawAnswer =
    lang === "kn"
      ? data.answer_kn || data.answer_en
      : data.answer_en || data.answer_kn || "";

  const description = rawAnswer.replace(/\s+/g, " ").trim().slice(0, 155);

  const base =
    process.env.NEXT_PUBLIC_SITE_URL || "https://www.alansarweekly.com";

  const url = `${base}/qna/${id}/opengraph-image/${lang}`;

  return {
    title: `${shortenedQuestion} | Al Ansar Weekly`,
    description,
    openGraph: {
      title: `${shortenedQuestion} | Al Ansar Weekly`,
      description,
      url,
      siteName: "Al Ansar Weekly",
      images: [
        {
          url: `${base}/qna/${id}/opengraph-image/${lang}`,
          width: 1200,
          height: 630,
        },
      ],
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title: `${shortenedQuestion} | Al Ansar Weekly`,
      description,
      images: [`${base}/qna/${id}/opengraph-image?lang=${lang}`],
    },
  };
}

export default async function QnAPage(props) {
  const params = await props.params;
  const searchParams = await props.searchParams;

  const { id } = params;
  if (!id) notFound();

  const lang = searchParams?.lang === "en" ? "en" : "kn";
  const data = await getQnaById(id);
  if (!data) notFound();

  return <QnaContent id={id} data={data} relatedQuestions={[]} lang={lang} />;
}
