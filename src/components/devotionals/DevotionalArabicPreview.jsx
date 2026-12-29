import RichTextContent from "@/components/rich-text/RichTextContent";

export default function DevotionalArabicPreview({ headingEn = "", headingKn = "", textArabic = "", richTextArabic, textEnglish = "", textKannada = "", richTextEnglish, richTextKannada, headingId = "devotional-preview-heading", label = "Live preview", title = "Reader-facing content preview", statusLabel = "Not published" }) {
  const hasArabic = textArabic.length > 0;

  return (
    <section className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 shadow-sm sm:p-6" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sky-200 pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-sky-700">{label}</p>
          <h2 id={headingId} className="mt-1 text-xl font-semibold text-slate-900">{title}</h2>
        </div>
        <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">{statusLabel}</span>
      </div>

      <div className="mt-5 min-w-0 space-y-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">English heading</p>
          <p className="mt-1 break-words text-lg font-semibold text-slate-900">{headingEn || "Untitled English heading"}</p>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Kannada heading</p>
          <p className="mt-1 break-words text-lg font-semibold text-slate-900" lang="kn">{headingKn || "Untitled Kannada heading"}</p>
        </div>
        <div className="min-w-0 rounded-lg border border-white/80 bg-white px-4 py-5 sm:px-6 sm:py-7">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Arabic content</p>
          {hasArabic ? (
            <RichTextContent document={richTextArabic} text={textArabic} direction="rtl" className="mt-4 max-w-full break-words text-2xl text-slate-950 [overflow-wrap:anywhere] sm:text-3xl" style={{ fontFamily: '"Noto Naskh Arabic", "Noto Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif' }} />
          ) : (
            <p className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600" role="status">
              Arabic content will appear here as you type.
            </p>
          )}
          {textEnglish && <><p className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">English translation</p><RichTextContent document={richTextEnglish} text={textEnglish} direction="ltr" className="mt-2 max-w-full break-words text-base text-slate-900 [overflow-wrap:anywhere]" /></>}
          {textKannada && <><p className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Kannada translation</p><RichTextContent document={richTextKannada} text={textKannada} direction="ltr" className="mt-2 max-w-full break-words text-base text-slate-900 [overflow-wrap:anywhere]" /></>}
        </div>
      </div>
    </section>
  );
}
