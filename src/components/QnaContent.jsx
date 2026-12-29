"use client";
import { useEffect, useState } from "react";
import QnaShareButton from "@/components/QnaShareButton";
import EditorialEngagement from "@/app/app/features/engagement/EditorialEngagement";
import RichTextContent from "@/components/rich-text/RichTextContent";

export default function QnaContent({ id, data, lang }) {
  const [relatedQuestions, setRelatedQuestions] = useState([]);
  const [relatedLoading, setRelatedLoading] = useState(true);
  const question = lang === "en" ? data.question_en : data.question_kn;
  const answer = lang === "en" ? data.answer_en : data.answer_kn;
  const editorNote = lang === "en" ? data.editor_note_en : data.editor_note_kn;

  const fallbackImage = "/default-image/default-image-qna.jpg";
  const hasImage = data.image_urls?.length > 0;
  const imageUrl = hasImage ? data.image_urls[0] : fallbackImage;
  const hasAttribution =
    Boolean(data.imam_name) ||
    Boolean(data.source_title) ||
    Number(data.samputa) > 0 ||
    Number(data.sanchike) > 0;

  useEffect(() => {
    const controller = new AbortController();

    async function loadRelatedQuestions() {
      setRelatedLoading(true);

      try {
        const response = await fetch(`/api/qna/${id}/related`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Failed to load related questions");
        }

        const result = await response.json();
        setRelatedQuestions(result.results || []);
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Related questions error:", error);
          setRelatedQuestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setRelatedLoading(false);
        }
      }
    }

    loadRelatedQuestions();

    return () => controller.abort();
  }, [id]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white py-16 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white/80 backdrop-blur-md rounded-2xl shadow-md border border-white/40 p-8">
          {/* IMAGE SECTION */}
          <div className="w-full mb-8">
            <div className="relative w-full h-[300px] md:h-[400px] rounded-xl overflow-hidden shadow">
              <img
                src={imageUrl}
                alt={question}
                className="absolute inset-0 w-full h-full object-cover"
              />

              {/* Dark overlay */}
              <div className="absolute inset-0 bg-black/20" />

              {/* Question overlay */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-center px-6">
                <h2 className="text-sm md:text-3xl font-medium max-w-3xl leading-snug">
                  {lang === "en" ? "Question:" : "ಪ್ರಶ್ನೆ:"}
                </h2>
                <RichTextContent
                  document={data[`rich_question_${lang}`]}
                  text={question}
                  language={lang}
                  className={`qna-rich-text font-semibold max-w-3xl leading-snug select-none ${
                    question.length > 250
                      ? "text-sm md:text-lg"
                      : question.length > 150
                        ? "text-base md:text-xl"
                        : "text-lg md:text-2xl"
                  }`}
                />
              </div>
            </div>
          </div>

          {/* FIqh Badge */}
          <div className="mb-3">
            <span className="inline-block border bg-blue-50 text-blue-600 border border-blue-100 text-xs font-semibold px-3 py-1 rounded-full tracking-wide">
              Shafi‘i Fiqh
            </span>
          </div>

          {/* ANSWER SOURCE */}
          <div className="mt-8 text-sm text-gray-600 border-l-4 border-green-300 pl-4 leading-relaxed select-none">
            <p className="font-semibold text-gray-800 mb-2">
              <span className="text-green-600">
                {lang === "en" ? "Answer Source" : "ಉತ್ತರದ ಮೂಲ"}
              </span>
            </p>
            {hasAttribution ? (
              <>
                {data.imam_name && (
                  <p>
                    {lang === "en" ? "Answered by: " : "ಉತ್ತರಿಸಿದವರು: "}
                    <strong>{data.imam_name}</strong>
                  </p>
                )}

                {data.source_title && (
                  <p>
                    {lang === "en" ? "Source: " : "ಮೂಲ: "}
                    <strong>{data.source_title}</strong>
                  </p>
                )}

                {(data.samputa !== null || data.sanchike !== null) && (
                  <p>
                    {data.samputa !== null && (
                      <span>
                        {lang === "en" ? "Samputa " : "ಸಂಪುಟ "}
                        {data.samputa}
                      </span>
                    )}
                    {data.samputa !== null && data.sanchike !== null && " · "}
                    {data.sanchike !== null && (
                      <span>
                        {lang === "en" ? "Sanchike " : "ಸಂಚಿಕೆ "}
                        {data.sanchike}
                      </span>
                    )}
                  </p>
                )}
              </>
            ) : (
              <>
                {lang === "en" ? (
                  <>
                    <p>
                      The answers published on this platform are sourced from
                      the official archives of Al Ansar Weekly, an Islamic
                      weekly in continuous publication since 1991.
                    </p>
                    <p>
                      These responses were originally issued in print under the
                      editorial supervision of Tajul Fuqah Bekal Ibrahim
                      Musliyar and S.P. Hamza Saqafi, and are now being
                      presented in digital format to ensure wider accessibility
                      while preserving their scholarly authenticity.
                    </p>
                    <p>
                      Some English answers are translated from Keli Nodi section
                      of Alansar Weekly.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      ಈ ವೆಬ್‌ಸೈಟ್‌ನಲ್ಲಿ ಪ್ರಕಟವಾಗುವ ಉತ್ತರಗಳು Al Ansar Weekly
                      ಪತ್ರಿಕೆಯ ಅಧಿಕೃತ ಆರ್ಕೈವ್‌ಗಳಿಂದ ಸಂಗ್ರಹಿಸಲ್ಪಟ್ಟಿವೆ.
                    </p>
                    <p>
                      ಮೂಲತಃ ಮುದ್ರಿತ ಆವೃತ್ತಿಯಲ್ಲಿ Tajul Fuqah Bekal Ibrahim
                      Musliyar ಹಾಗೂ S.P. Hamza Saqafi ಅವರ ಸಂಪಾದಕೀಯ
                      ಮೇಲ್ವಿಚಾರಣೆಯಡಿ ಪ್ರಕಟಗೊಂಡವು.
                    </p>
                  </>
                )}
              </>
            )}
          </div>

          {/* ANSWER LABEL */}
          <div className="mt-8 text-sm font-medium text-gray-500">
            {lang === "en" ? "Answer" : "ಉತ್ತರ"}
          </div>

          <RichTextContent
            document={data[`rich_answer_${lang}`]}
            text={answer}
            language={lang}
            className="qna-rich-text mt-2 text-lg md:text-xl font-medium text-blue-700 leading-relaxed whitespace-pre-line select-none"
          />

          {/* EDITOR NOTE */}
          {editorNote && (
            <div className="mt-6 p-4 bg-yellow-50 border-l-4 border-yellow-400 rounded text-sm text-gray-700 whitespace-pre-line select-none">
              <div className="font-semibold text-yellow-800 mb-1">
                Editor’s Note
              </div>
              <RichTextContent
                document={data[`rich_editor_note_${lang}`]}
                text={editorNote}
                language={lang}
                className="qna-rich-text"
              />
            </div>
          )}

          {/* SHARE */}
          <div className="mt-8 flex justify-center">
            <QnaShareButton id={id} lang={lang} />
          </div>
          <EditorialEngagement type="qna" id={id} language={lang} />

          {/* RELATED */}
          {(relatedLoading || relatedQuestions.length > 0) && (
            <div className="mt-16">
              <h3 className="text-xl text-gray-800 font-semibold mb-6">
                {lang === "en" ? "Related Questions" : "ಸಂಬಂಧಿತ ಪ್ರಶ್ನೆಗಳು"}
              </h3>

              <div className="overflow-x-auto">
                <div className="flex gap-6 min-w-full pb-4">
                  {relatedLoading
                    ? Array.from({ length: 3 }).map((_, index) => (
                        <div
                          key={index}
                          className="min-w-[300px] max-w-[300px] aspect-[1200/680] animate-pulse rounded-xl bg-gray-200"
                        />
                      ))
                    : relatedQuestions.map((item) => {
                        const qText =
                          lang === "kn" ? item.question_kn : item.question_en;

                        const cardImage =
                          item.image_urls?.length > 0
                            ? item.image_urls[0]
                            : fallbackImage;

                        return (
                          <a
                            key={item.id}
                            href={`/qna/${item.id}?lang=${lang}`}
                            className="min-w-[300px] max-w-[300px] aspect-[1200/680] relative rounded-xl overflow-hidden shadow hover:shadow-lg transition"
                          >
                            <img
                              src={cardImage}
                              alt={qText}
                              className="absolute inset-0 w-full h-full object-cover"
                            />

                            <div className="absolute inset-0 bg-black/40" />

                            <div className="absolute inset-0 flex items-center justify-center text-center px-4">
                              <p className="text-white font-medium text-sm line-clamp-4">
                                {qText}
                              </p>
                            </div>
                          </a>
                        );
                      })}
                </div>
              </div>
            </div>
          )}

          {/* KELI NODI CTA */}
          <div className="mt-10 pt-6 border-t">
            <div className="bg-blue-50 border-blue-100 rounded-xl p-5 text-center">
              <p className="font-semibold text-blue-900 mb-2">
                {lang === "en"
                  ? "Have any Islamic question?"
                  : "ನಿಮಗೆ ಯಾವುದೇ ಇಸ್ಲಾಮಿಕ್ ಪ್ರಶ್ನೆಯಿದೆಯೇ?"}
              </p>

              <p className="text-sm text-blue-700 mb-4">
                {lang === "en"
                  ? "Ask instantly through KELI NODI."
                  : "ಕೆಳಿ ನೋಡಿ ಮೂಲಕ ತಕ್ಷಣ ಕೇಳಿ."}
              </p>

              <a
                href={`/?lang=${lang}`}
                className="inline-block bg-blue-500 text-white px-6 py-2 rounded-full hover:bg-blue-600 transition"
              >
                {lang === "en" ? "Ask Now" : "ಈಗ ಕೇಳಿ"}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
