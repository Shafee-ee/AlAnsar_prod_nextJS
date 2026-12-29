"use client";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { storage } from "@/lib/firebaseClient";
import { useState, useEffect, useRef, useCallback } from "react";
import { toast } from "react-hot-toast";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import RichTextEditor from "@/components/rich-text/RichTextEditor";
import { plainTextToRichTextDocument } from "@/lib/richText";

const QNA_KEYWORDS = [
  "Namaz",
  "Zakat",
  "Wudu",
  "Dua",
  "Fasting",
  "Hajj and Umrah",
  "Qiyamah",
  "Festivals",
  "Marriage",
  "Birth",
  "Inheritance",
  "Transactions",
  "Death",
  "Vows",
  "Dress and Adornment",
  "Children",
  "Thwalakh",
  "Mayyith",
  "Bathing and Menstruation",
];

export default function SingleUpload() {
  const { user } = useAuth();
  const [questionEn, setQuestionEn] = useState("");
  const [questionKn, setQuestionKn] = useState("");
  const [answerEn, setAnswerEn] = useState("");
  const [answerKn, setAnswerKn] = useState("");
  const [keywords, setKeywords] = useState([]);
  const [showKeywordList, setShowKeywordList] = useState(false);
  const keywordRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [editorNoteEn, setEditorNoteEn] = useState("");
  const [editorNoteKn, setEditorNoteKn] = useState("");
  const [imamName, setImamName] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [samputa, setSamputa] = useState("");
  const [sanchike, setSanchike] = useState("");
  const [imageUrl, setImageUrl] = useState(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [translating, setTranslating] = useState(null);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [richDocuments, setRichDocuments] = useState({});

  function setRichValue(field, setPlain, change) {
    setPlain(change.text);
    setRichDocuments((current) => ({ ...current, [field]: change.document }));
  }

  function setTranslatedValue(field, setPlain, text) {
    setPlain(text);
    setRichDocuments((current) => ({ ...current, [field]: plainTextToRichTextDocument(text) }));
  }

  //check duplicate
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);

  //prefill QnA from submissions
  const searchParams = useSearchParams();
  const fromSubmission = searchParams.get("fromSubmission");
  const submissionId = searchParams.get("submissionId");

  //ResponseId
  const responseId = searchParams.get("responseId");
  const authHeaders = useCallback(async (json = true) => {
    const token = await user?.getIdToken();
    return { ...(json ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  }, [user]);

  //deleted the duplicate line
  const questionFromUrl = searchParams.get("question");
  const answerFromUrl = searchParams.get("answer");

  async function translateText(text, targetLang) {
    const res = await fetch("/api/qna/single", {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({
        action: "translate",
        text: text.trim(),
        targetLang,
      }),
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      throw new Error(data.reason || "Translation failed");
    }

    return data.translation;
  }
  useEffect(() => {
    if (fromSubmission !== "true") return;

    if (questionFromUrl) {
      const question = decodeURIComponent(questionFromUrl);

      if (/[\u0C80-\u0CFF]/.test(question)) {
        setQuestionKn(question);
      } else {
        setQuestionEn(question);
      }
    }

    if (answerFromUrl) {
      const answer = decodeURIComponent(answerFromUrl);

      if (/[\u0C80-\u0CFF]/.test(answer)) {
        setAnswerKn(answer);
      } else {
        setAnswerEn(answer);
      }
    }

    if (submissionId) {
      authHeaders(false).then((headers) => fetch(
        `/api/qna/submission-contact?id=${encodeURIComponent(submissionId)}`,
        { headers },
      ))
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            setEmail(data.email || "");
            setPhone(data.phone || "");
          }
        })
        .catch((error) => {
          console.error("Failed to load submission contact:", error);
        });
    }
  }, [fromSubmission, submissionId, questionFromUrl, answerFromUrl, authHeaders]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (keywordRef.current && !keywordRef.current.contains(event.target)) {
        setShowKeywordList(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);
  async function handleTranslateAll() {
    const jobs = [];

    // Question: fill whichever language is empty
    if (!questionEn.trim() && questionKn.trim()) {
      jobs.push(
        translateText(questionKn, "en").then((translation) => {
          setTranslatedValue("rich_question_en", setQuestionEn, translation);
        }),
      );
    }

    if (!questionKn.trim() && questionEn.trim()) {
      jobs.push(
        translateText(questionEn, "kn").then((translation) => {
          setTranslatedValue("rich_question_kn", setQuestionKn, translation);
        }),
      );
    }

    // Answer: fill whichever language is empty
    if (!answerEn.trim() && answerKn.trim()) {
      jobs.push(
        translateText(answerKn, "en").then((translation) => {
          setTranslatedValue("rich_answer_en", setAnswerEn, translation);
        }),
      );
    }

    if (!answerKn.trim() && answerEn.trim()) {
      jobs.push(
        translateText(answerEn, "kn").then((translation) => {
          setTranslatedValue("rich_answer_kn", setAnswerKn, translation);
        }),
      );
    }

    if (jobs.length === 0) {
      toast("Nothing to translate");
      return;
    }

    setTranslating("all");

    try {
      await Promise.all(jobs);
      toast.success("Translation completed");
    } catch (error) {
      console.error("Translation error:", error);
      toast.error("Translation failed");
    } finally {
      setTranslating(null);
    }
  }
  // for image upload
  async function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Only JPG, PNG or WEBP images allowed");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5MB");
      return;
    }

    setUploadingImage(true);

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = async () => {
      const targetWidth = 1200;
      const targetHeight = 675; // 16:9

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");

      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const originalRatio = img.width / img.height;
      const targetRatio = 16 / 9;

      let sx, sy, sWidth, sHeight;

      if (originalRatio > targetRatio) {
        // Image is wider → crop sides
        sHeight = img.height;
        sWidth = img.height * targetRatio;
        sx = (img.width - sWidth) / 2;
        sy = 0;
      } else {
        // Image is taller → crop top/bottom
        sWidth = img.width;
        sHeight = img.width / targetRatio;
        sx = 0;
        sy = (img.height - sHeight) / 2;
      }

      ctx.drawImage(
        img,
        sx,
        sy,
        sWidth,
        sHeight,
        0,
        0,
        targetWidth,
        targetHeight,
      );

      canvas.toBlob(
        async (blob) => {
          if (!blob) {
            toast.error("Image processing failed");
            setUploadingImage(false);
            return;
          }

          try {
            const storageRef = ref(storage, `qna-images/${Date.now()}.jpg`);

            await uploadBytes(storageRef, blob);
            const url = await getDownloadURL(storageRef);

            setImageUrl(url);
          } catch (err) {
            toast.error("Upload failed");
          }

          setUploadingImage(false);
          URL.revokeObjectURL(objectUrl);
        },
        "image/jpeg",
        0.85,
      ); // compress to 85%
    };

    img.onerror = () => {
      toast.error("Invalid image file");
      setUploadingImage(false);
      URL.revokeObjectURL(objectUrl);
    };

    img.src = objectUrl;
  }

  //keywords
  function toggleKeyword(keyword) {
    setKeywords((current) =>
      current.includes(keyword)
        ? current.filter((item) => item !== keyword)
        : [...current, keyword],
    );
  }

  async function handleCheckDuplicate() {
    if (!questionEn.trim() && !questionKn.trim()) {
      toast.error("Enter a question first.");
      return;
    }

    setCheckingDuplicate(true);

    try {
      const res = await fetch("/api/qna/single", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          action: "check-duplicate",
          question_en: questionEn,
          question_kn: questionKn,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error("Could not check the question.");
        return;
      }

      if (data.duplicate) {
        if (data.matches.includes("en") && data.matches.includes("kn")) {
          toast.error("This question already exists in English and Kannada");
        } else if (data.matches.includes("en")) {
          toast.error("This question already exists in English");
        } else {
          toast.error("This question already exists in Kannada");
        }

        return;
      }

      toast.success("No matching question found ");
    } catch (error) {
      console.error("Duplicate Check failed:", error);
      toast.error("Could not check the question.");
    } finally {
      setCheckingDuplicate(false);
    }
  }

  // handle submit function
  async function handleSubmit(e) {
    e.preventDefault();

    if (uploadingImage) {
      toast.error("Please wait for image upload to finish");
      return;
    }

    if (
      !questionEn.trim() ||
      !questionKn.trim() ||
      !answerEn.trim() ||
      !answerKn.trim()
    ) {
      toast.error("Please fill all four fields before saving.");
      return;
    }

    setLoading(true);

    const res = await fetch("/api/qna/single", {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({
        question_en: questionEn,
        question_kn: questionKn,
        answer_en: answerEn,
        answer_kn: answerKn,
        keywords,
        editor_note_en: editorNoteEn,
        editor_note_kn: editorNoteKn,
        imam_name: imamName,
        source_title: sourceTitle,
        email,
        phone,
        samputa,
        sanchike,
        image_urls: imageUrl ? [imageUrl] : [],
        ...richDocuments,
        submissionId: submissionId || null,
        responseId: responseId || null,
      }),
    });

    if (res.status === 409) {
      const data = await res.json();

      if (data.reason === "already-promoted") {
        toast.error("Already promoted");
      } else {
        toast.error("Request already processed");
      }

      setLoading(false);
      return;
    }

    if (!res.ok) {
      toast.error("Server error");
      setLoading(false);
      return;
    }

    const data = await res.json();
    setLoading(false);

    if (data.success) {
      toast.success("QnA uploaded successfully!");
      setQuestionEn("");
      setQuestionKn("");
      setAnswerEn("");
      setAnswerKn("");
      setKeywords([]);
      setEditorNoteEn("");
      setEditorNoteKn("");
      setRichDocuments({});
      setImamName("");
      setSourceTitle("");
      setSamputa("");
      setSanchike("");
      setImageUrl(null);
    } else {
      toast.error("Upload failed: " + (data.reason || "Unknown error"));
    }
  }

  return (
    <div className="space-y-4 relative">
      <h2 className="text-xl font-bold text-[#1D3F9A]">Add Single QnA</h2>

      {/* Question */}
      {/* Question */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="font-medium">Question</label>

          <button
            type="button"
            onClick={handleTranslateAll}
            disabled={translating === "all"}
            className="text-sm text-[#1D3F9A] font-medium hover:underline disabled:opacity-50"
          >
            {translating === "all" ? "Translating..." : "Translate →"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <div className="text-sm text-gray-500 mb-1">English</div>

            <RichTextEditor label="Question (English)" value={questionEn} document={richDocuments.rich_question_en} onChange={(change) => setRichValue("rich_question_en", setQuestionEn, change)} minHeight="min-h-24" />
          </div>

          <div>
            <div className="text-sm text-gray-500 mb-1">Kannada</div>

            <RichTextEditor label="Question (Kannada)" value={questionKn} document={richDocuments.rich_question_kn} onChange={(change) => setRichValue("rich_question_kn", setQuestionKn, change)} minHeight="min-h-24" />
          </div>
        </div>
      </div>

      {/* Answer */}
      {/* Answer */}
      <div className="space-y-3">
        <label className="font-medium">Answer</label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <div className="text-sm text-gray-500 mb-1">English</div>

            <RichTextEditor label="Answer (English)" value={answerEn} document={richDocuments.rich_answer_en} onChange={(change) => setRichValue("rich_answer_en", setAnswerEn, change)} minHeight="min-h-36" />
          </div>

          <div>
            <div className="text-sm text-gray-500 mb-1">Kannada</div>

            <RichTextEditor label="Answer (Kannada)" value={answerKn} document={richDocuments.rich_answer_kn} onChange={(change) => setRichValue("rich_answer_kn", setAnswerKn, change)} minHeight="min-h-36" />
          </div>
        </div>
      </div>

      {/* Check duplicate question */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={handleCheckDuplicate}
          disabled={checkingDuplicate}
          className="px-5 py-2 border border-[#1D3F9A] text-[#1D3F9A] rounded-lg hover:bg-[#1D3F9A] hover:text-white transition disabled:opacity-50"
        >
          {checkingDuplicate ? "Checking..." : "Check Question"}
        </button>
      </div>

      {/* Keywords */}
      <div ref={keywordRef} className="space-y-2">
        <label className="font-medium">Keywords</label>

        <div className="relative">
          {/* Selected keywords / input */}
          <button
            type="button"
            onClick={() => setShowKeywordList((open) => !open)}
            className="w-full min-h-[52px] p-2 border border-gray-300 rounded-lg bg-white text-left hover:border-[#1D3F9A] transition"
          >
            {keywords.length === 0 ? (
              <span className="text-gray-500 px-1">Add keywords...</span>
            ) : (
              <div className="flex flex-wrap gap-2">
                {keywords.map((keyword) => (
                  <span
                    key={keyword}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-100 border border-gray-300 text-sm text-gray-700"
                  >
                    {keyword}

                    <span
                      role="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleKeyword(keyword);
                      }}
                      className="text-gray-500 hover:text-red-600 font-medium cursor-pointer"
                    >
                      ×
                    </span>
                  </span>
                ))}
              </div>
            )}
          </button>

          {/* Keyword dropdown */}
          {showKeywordList && (
            <div className="absolute z-30 mt-1 w-full bg-white border border-gray-300 rounded-lg shadow-lg p-2">
              <div className="flex flex-wrap gap-2">
                {QNA_KEYWORDS.map((keyword) => {
                  const selected = keywords.includes(keyword);

                  return (
                    <button
                      key={keyword}
                      type="button"
                      onClick={() => toggleKeyword(keyword)}
                      className={`inline-flex items-center px-3 py-2 rounded-lg border text-sm transition ${
                        selected
                          ? "bg-[#1D3F9A] text-white border-[#1D3F9A]"
                          : "bg-white text-gray-700 border-gray-300 hover:border-[#1D3F9A]"
                      }`}
                    >
                      {keyword}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Editor Note (English) */}
      <div className="space-y-2">
        <label className="font-medium">Editor Note (English)</label>
        <RichTextEditor label="Editor Note (English)" value={editorNoteEn} document={richDocuments.rich_editor_note_en} onChange={(change) => setRichValue("rich_editor_note_en", setEditorNoteEn, change)} minHeight="min-h-24" />
      </div>

      {/* Editor Note (Kannada) */}
      <div className="space-y-2">
        <label className="font-medium">Editor Note (Kannada)</label>
        <RichTextEditor label="Editor Note (Kannada)" value={editorNoteKn} document={richDocuments.rich_editor_note_kn} onChange={(change) => setRichValue("rich_editor_note_kn", setEditorNoteKn, change)} minHeight="min-h-24" />
      </div>

      {loading && (
        <div className="mt-3 h-[3px] w-full bg-blue-200 overflow-hidden rounded">
          <div className="h-full bg-blue-600 animate-progress"></div>
        </div>
      )}

      <div className="space-y-2">
        <label className="font-medium">Answered by (optional)</label>
        <input
          type="text"
          value={imamName}
          onChange={(e) => setImamName(e.target.value)}
          className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D3F9A]"
          placeholder="Enter imam name"
        />
      </div>

      <div className="space-y-2">
        <label className="font-medium">Source Title (optional)</label>
        <input
          type="text"
          value={sourceTitle}
          onChange={(e) => setSourceTitle(e.target.value)}
          className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D3F9A]"
          placeholder="Enter source title"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="font-medium">Samputa</label>
          <input
            type="text"
            value={samputa}
            onChange={(e) => setSamputa(e.target.value)}
            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D3F9A]"
            placeholder="Volume"
          />
        </div>

        <div className="space-y-2">
          <label className="font-medium">Sanchike</label>
          <input
            type="text"
            value={sanchike}
            onChange={(e) => setSanchike(e.target.value)}
            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D3F9A]"
            placeholder="Issue"
          />
        </div>
      </div>

      {/* Contact Information */}
      <div className="space-y-3">
        <label className="font-medium">Questioner Contact</label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-sm text-gray-500">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D3F9A]"
              placeholder="Email address"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm text-gray-500">Phone Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D3F9A]"
              placeholder="Phone number"
            />
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <label className="font-medium">
          Upload image (16:9 will be auto-cropped)
        </label>

        <div className="flex items-center gap-4">
          <label className="cursor-pointer bg-gray-200 hover:bg-gray-300 text-gray-800 px-4 py-2 rounded-lg transition">
            {uploadingImage ? "Processing..." : "Select Image"}
            <input
              type="file"
              accept="image/png, image/jpeg, image/webp"
              onChange={handleImageUpload}
              className="hidden"
            />
          </label>

          {uploadingImage && (
            <div className="w-5 h-5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
          )}

          {!uploadingImage && imageUrl && (
            <span className="text-sm text-green-600 font-medium">
              Image ready
            </span>
          )}
        </div>
      </div>

      <button
        disabled={loading || uploadingImage || translating === "all"}
        onClick={handleSubmit}
        className="bg-[#1D3F9A] text-white font-semibold px-6 py-3 rounded-lg shadow hover:bg-[#132B6A] transition disabled:opacity-50"
      >
        {loading ? "Uploading..." : "Submit QnA"}
      </button>
    </div>
  );
}
