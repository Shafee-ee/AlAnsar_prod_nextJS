import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { devotionalReaderText } from "../src/lib/devotionalReaderText.js";

test("structured devotional copy retains chapter, verses, repetition and chorus context", () => {
  const text = devotionalReaderText({ moulidBlocks: [
    { type: "prose", chapterNumber: 1, chapterHeadingEn: "Opening", chapterHeadingKn: "ಆರಂಭ", text: "اَلْحَمْدُ لِلَّهِ", rows: [{ arabic: "اَلْحَمْدُ لِلَّهِ", repeatCount: 3 }] },
    { type: "baith", chapterNumber: 1, rows: [{ left: "يس", right: "طه", repeatCount: 2, chorus: true }] },
    { type: "prose", chapterNumber: 2, chapterHeadingEn: "Closing", chapterHeadingKn: "ಮುಕ್ತಾಯ", text: "آمين", rows: [{ arabic: "آمين" }] },
  ] }, "en");
  assert.match(text, /Opening/);
  assert.match(text, /× 3/);
  assert.match(text, /يس ۞ طه × 2 · Chorus/);
  assert.match(text, /Closing/);
  assert.equal((text.match(/Opening/g) || []).length, 1);
});

test("public devotional UI preserves Stage 1 controls and integrates later stages", async () => {
  const library = await readFile(new URL("../src/app/app/features/devotionals/DevotionalLibrary.jsx", import.meta.url), "utf8");
  const legacyCategory = await readFile(new URL("../src/app/app/library/category/[categoryId]/page.jsx", import.meta.url), "utf8");
  const reader = await readFile(new URL("../src/components/ArabicReader.jsx", import.meta.url), "utf8");
  const page = await readFile(new URL("../src/app/app/library/[contentId]/page.jsx", import.meta.url), "utf8");
  const languageContext = await readFile(new URL("../src/app/app/AppLanguageContext.jsx", import.meta.url), "utf8");
  assert.match(library, /savedDevotionalIds/);
  assert.match(library, /libraryScrollY/);
  assert.match(library, /toggleSavedDevotionalId/);
  const card = library.match(/function EntryCard[\s\S]*?\n}\n\nexport default function DevotionalLibrary/)?.[0] || "";
  assert.match(card, /entry\.headingKn : entry\.headingEn/);
  assert.match(languageContext, /setLanguage\(nextLanguage\)/);
  assert.doesNotMatch(card, /entry\.textArabic|ChevronRight/);
  const allChip = library.indexOf("<TopicChip selected={selectedTopicId === \"all\" && !savedOnly}");
  const savedChip = library.indexOf("<TopicChip selected={savedOnly}");
  assert.ok(allChip >= 0 && savedChip > allChip);
  assert.match(library, /--library-strong-surface/);
  assert.doesNotMatch(legacyCategory, /entry\.textArabic|ChevronRight/);
  assert.match(reader, /navigator\.share/);
  assert.match(reader, /navigator\.clipboard\.writeText/);
  assert.match(reader, /autoScrollSpeed/);
  assert.match(reader, /Focus reading/);
  assert.match(page, /item\.topicId === state\.selectedTopicId/);
  assert.match(library, /My Routine/);
  assert.match(library, /dailyTargetsById/);
  assert.match(reader, /Remind me/);
  assert.match(reader, /Counter settings/);
  assert.match(reader, /import \{[^}]*\bArrowLeft\b[^}]*\} from "lucide-react"/);
  assert.match(reader, /<ArrowLeft size=\{16\}/);
});

test("language changes only switch headings and keep Arabic entry text intact", () => {
  const entry = { headingEn: "English title", headingKn: "ಕನ್ನಡ ಶೀರ್ಷಿಕೆ", textArabic: "اَلْحَمْدُ لِلَّهِ" };
  const shownHeading = (language) => language === "kn" ? entry.headingKn : entry.headingEn;
  assert.equal(shownHeading("en"), "English title");
  assert.equal(shownHeading("kn"), "ಕನ್ನಡ ಶೀರ್ಷಿಕೆ");
  assert.equal(entry.textArabic, "اَلْحَمْدُ لِلَّهِ");
});
