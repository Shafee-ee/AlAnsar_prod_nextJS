import assert from "node:assert/strict";
import test from "node:test";
import { validateDevotionalSnapshot, normalizeLegacyDevotionalSnapshot, DEVOTIONAL_LOCAL_DB, toggleSavedDevotionalId } from "../src/lib/devotionalLocalStore.js";

function snapshot(overrides = {}) {
  const categories = Array.from({ length: 11 }, (_, index) => ({ categoryId: index === 0 ? "moulid" : `category-${index}`, labelEn: `Category ${index}`, labelKn: `ವರ್ಗ ${index}`, displayOrder: index + 1, active: true }));
  const entries = [{ contentId: "dv_one", approvedRevision: "rev_one", categoryId: "moulid", headingEn: "Heading", headingKn: "ಶೀರ್ಷಿಕೆ", textArabic: "اَلْحَمْدُ لِلَّهِ", displayOrder: 1 }];
  return { schemaVersion: 1, releaseId: "release_one", releaseNumber: 1, contentCount: 1, contentDigest: "sha256:fixture", categories, entries, ...overrides };
}

test("published devotional snapshots validate their categories, IDs, ordering and counts", () => {
  assert.equal(validateDevotionalSnapshot(snapshot()).releaseId, "release_one");
  assert.equal(validateDevotionalSnapshot(snapshot({ topics: [{ topicId: "morning", categoryId: "moulid", labelEn: "Morning", labelKn: "ಬೆಳಗ್ಗೆ", displayOrder: 1, active: true }] })).topics[0].labelKn, "ಬೆಳಗ್ಗೆ");
  assert.equal(DEVOTIONAL_LOCAL_DB, "alansar-devotional-library");
});

test("rich Dua snapshots retain synchronized companions while legacy plain entries remain valid", () => {
  const richTextArabic = { type: "doc", content: [{ type: "paragraph", attrs: { direction: "rtl" }, content: [{ type: "text", text: "اللَّهُمَّ" }] }] };
  const rich = snapshot({ entries: [{ ...snapshot().entries[0], textArabic: "اللَّهُمَّ", richTextArabic, textEnglish: "O Allah", richTextEnglish: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "O Allah" }] }] } }] });
  assert.equal(validateDevotionalSnapshot(rich).entries[0].textEnglish, "O Allah");
  const richOnly = snapshot({ entries: [{ ...snapshot().entries[0], richTextEnglish: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "O Allah" }] }] } }] });
  assert.throws(() => validateDevotionalSnapshot(richOnly), /rich devotional entry/);
  assert.equal(validateDevotionalSnapshot(snapshot()).entries[0].textArabic, "اَلْحَمْدُ لِلَّهِ");
  assert.throws(() => validateDevotionalSnapshot({ ...rich, entries: [{ ...rich.entries[0], textArabic: "altered" }] }), /rich devotional entry/);
});

test("offline snapshots preserve Baith colors and accept old colorless records", () => {
  const moulidBlocks = [{ type: "baith", rows: [{ right: "يمين", left: "يسار", chorus: true, backgroundColorRight: "#E0F2FE", backgroundColorLeft: "#DCFCE7" }] }];
  const colored = snapshot({ entries: [{ ...snapshot().entries[0], moulidBlocks }] });
  assert.deepEqual(validateDevotionalSnapshot(colored).entries[0].moulidBlocks, moulidBlocks);
  assert.equal(validateDevotionalSnapshot(snapshot({ entries: [{ ...snapshot().entries[0], moulidBlocks: [{ type: "baith", rows: [{ right: "يمين", left: "يسار" }] }] }] })).entries[0].moulidBlocks[0].rows[0].backgroundColorRight, undefined);
});

test("invalid snapshots are rejected before local activation", () => {
  assert.throws(() => validateDevotionalSnapshot(snapshot({ contentCount: 2 })), /metadata/);
  assert.throws(() => validateDevotionalSnapshot(snapshot({ entries: [{ ...snapshot().entries[0], categoryId: "unknown" }] })), /entries/);
  assert.throws(() => validateDevotionalSnapshot(snapshot({ categories: snapshot().categories.slice(0, 10) })), /invalid/);
  assert.throws(() => validateDevotionalSnapshot(snapshot({ topics: [{ topicId: "bad", categoryId: "unknown", labelEn: "Bad", labelKn: "ತಪ್ಪು", displayOrder: 1 }] })), /topics/);
});

test("local devotional bookmarks toggle by stable content ID without disturbing other saved IDs", () => {
  const saved = ["dv_one", "dv_two"];
  assert.deepEqual(toggleSavedDevotionalId(saved, "dv_one"), ["dv_two"]);
  assert.deepEqual(toggleSavedDevotionalId(saved, "dv_three"), ["dv_one", "dv_two", "dv_three"]);
  assert.deepEqual(toggleSavedDevotionalId(null, "dv_one"), ["dv_one"]);
  assert.deepEqual(toggleSavedDevotionalId(saved, ""), saved);
});

test("legacy Aurad snapshots normalize to Adkar while preserving content and bookmark IDs", () => {
  const legacy = {
    schemaVersion: 1,
    releaseId: "release_legacy",
    releaseNumber: 1,
    contentCount: 1,
    contentDigest: "legacy-digest",
    categories: [{ categoryId: "aurad", labelEn: "Aurad", labelKn: "ಔರಾದ್", displayOrder: 4, active: true }, ...Array.from({ length: 10 }, (_, index) => ({ categoryId: `other-${index}`, labelEn: `Other ${index}`, labelKn: `ಇತರೆ ${index}`, displayOrder: index + 5, active: true }))],
    entries: [{ contentId: "dv_aurad", approvedRevision: "rev_aurad", categoryId: "aurad", headingEn: "Entry", headingKn: "ಬರಹ", textArabic: "اللَّهُمَّ", displayOrder: 1, moulidBlocks: [{ type: "prose", text: "اللَّهُمَّ" }] }],
    topics: [{ topicId: "quranic", categoryId: "dua", labelEn: "Quranic duas", labelKn: "ಕುರ್‌ಆನಿನ ದುವಾಗಳು", displayOrder: 1, active: true }],
  };
  const normalized = normalizeLegacyDevotionalSnapshot(legacy);
  assert.equal(normalized.entries[0].contentId, "dv_aurad");
  assert.equal(normalized.entries[0].categoryId, "adkar");
  assert.deepEqual(normalized.entries[0].moulidBlocks, legacy.entries[0].moulidBlocks);
  assert.equal(normalized.topics[0].labelKn, "ಕುರ್‌ಆನಿನ ದುಆಗಳು");
  assert.equal(normalized.categories.length, 11);
  assert.equal(normalized.categoryCounts.adkar, 1);
});
