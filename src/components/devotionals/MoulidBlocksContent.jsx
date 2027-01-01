import RichTextContent from "@/components/rich-text/RichTextContent";
import { resolveBaithBackgroundColor } from "@/lib/moulidColors";

function RepeatMark({ count, language }) {
  return <span className="ms-2 inline-flex align-middle rounded-full bg-current/10 px-2 py-0.5 font-sans text-[0.55em] font-semibold leading-5">× {count}{language === "kn" ? " ಬಾರಿ" : ""}</span>;
}

export default function MoulidBlocksContent({ blocks = [], language = "en", fontSize, className = "" }) {
  let previousChapter = null;
  return <div className={`mx-auto w-full max-w-none space-y-9 break-words [overflow-wrap:anywhere] ${className}`} style={fontSize ? { fontSize: `${fontSize}px` } : undefined}>
    {blocks.map((block, index) => {
      const showChapter = block.chapterNumber !== undefined && block.chapterNumber !== previousChapter;
      if (block.chapterNumber !== undefined) previousChapter = block.chapterNumber;
      const chapterHeading = language === "kn" ? block.chapterHeadingKn : block.chapterHeadingEn;
      return <section key={`${block.chapterNumber ?? "block"}-${block.sectionId ?? index}-${index}`} className="space-y-5">
        {showChapter && <h2 className="mb-7 border-b border-current/15 pb-3 text-center font-serif text-[0.8em] font-semibold">{chapterHeading || (language === "kn" ? `ಅಧ್ಯಾಯ ${block.chapterNumber}` : `Chapter ${block.chapterNumber}`)}</h2>}
        {block.type === "prose" && block.role === "heading" ? <div role="heading" aria-level="3" dir="rtl" lang="ar" className="quran-arabic text-center font-semibold leading-[2.1]">{block.richText ? <RichTextContent document={block.richText} text={block.text} direction="rtl" language="ar" /> : block.text}</div>
          : block.type === "prose" ? <div className="space-y-4">{(block.rows || []).some((row) => row.arabic)
          ? block.rows.filter((row) => row.arabic).map((row, rowIndex) => <p key={row.sourceRowId || rowIndex} dir="rtl" lang="ar" className="quran-arabic whitespace-pre-wrap text-right leading-[2.35]">{row.arabic}{row.repeatCount > 1 && <RepeatMark count={row.repeatCount} language={language} />}</p>)
          : block.richText ? <RichTextContent document={block.richText} text={block.text} direction="rtl" language="ar" className="quran-arabic text-right leading-[2.35]" />
            : <p dir="rtl" lang="ar" className="quran-arabic whitespace-pre-wrap text-right leading-[2.35]">{block.text}</p>}</div>
          : <div className="space-y-3">{block.rows.map((row, rowIndex) => <div key={row.sourceRowId || rowIndex} className={`grid grid-cols-1 gap-x-5 gap-y-1 py-2 text-right leading-[2.65] sm:grid-cols-2 ${row.chorus ? "my-3 border-y border-current/15 py-3" : ""}`}>
            <div dir="rtl" lang="ar" className="quran-arabic min-w-0 whitespace-pre-wrap px-1 sm:col-start-2" style={{ backgroundColor: resolveBaithBackgroundColor(row, "right") }}>{row.richTextRight ? <RichTextContent document={row.richTextRight} text={row.right} direction="rtl" language="ar" /> : row.right}</div>
            <div dir="rtl" lang="ar" className="quran-arabic min-w-0 whitespace-pre-wrap px-1 sm:col-start-1 sm:row-start-1" style={{ backgroundColor: resolveBaithBackgroundColor(row, "left") }}>{row.richTextLeft ? <RichTextContent document={row.richTextLeft} text={row.left} direction="rtl" language="ar" /> : row.left}</div>
            {(row.repeatCount > 1 || row.chorus) && <span className="flex justify-start gap-2 text-xs font-sans sm:col-span-2">{row.repeatCount > 1 && <RepeatMark count={row.repeatCount} language={language} />}{row.chorus && <span className="rounded-full bg-current/10 px-2 py-0.5">{language === "kn" ? "ಪಲ್ಲವಿ" : "Chorus"}</span>}</span>}
          </div>)}</div>}
      </section>;
    })}
  </div>;
}
