import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import vm from "node:vm";

const sourceDir = new URL("../public/quran/source/", import.meta.url);
const output = new URL("../public/quran/quran.json", import.meta.url);
const textPath = new URL("./tanzil-quran-uthmani-v1.1.txt", sourceDir);
const metadataPath = new URL("./tanzil-quran-data.js", sourceDir);
const text = await readFile(textPath, "utf8");
const metadataSource = await readFile(metadataPath, "utf8");
const context = { QuranData: {} };
vm.runInNewContext(`${metadataSource}\nthis.result = QuranData;`, context, { timeout: 1000 });
const data = context.result;
const lines = text.split("\n").slice(0, 6236);
if (lines.length !== 6236 || lines.some((line) => !line)) throw new Error("Tanzil text does not contain exactly 6,236 non-empty source lines");
const surahs = data.Sura.slice(1, -1).map(([start, ayas, order, rukus, nameAr, nameTransliterated, nameEn, type], index) => ({
  number: index + 1, nameAr, nameTransliterated, nameEn, type, ayahCount: ayas, order, rukus,
  ayahs: lines.slice(start, start + ayas).map((textValue, offset) => ({ number: offset + 1, text: textValue, globalIndex: start + offset + 1 })),
}));
const juz = data.Juz.slice(1, 31).map(([surah, ayah], index) => ({ number: index + 1, surah, ayah }));
if (surahs.length !== 114 || surahs.reduce((total, surah) => total + surah.ayahs.length, 0) !== 6236 || juz.length !== 30) throw new Error("Tanzil metadata completeness check failed");
const sourceSha256 = createHash("sha256").update(text, "utf8").digest("hex");
const metadataSha256 = createHash("sha256").update(metadataSource, "utf8").digest("hex");
await mkdir(new URL("../public/quran/", import.meta.url), { recursive: true });
await writeFile(output, JSON.stringify({
  schemaVersion: 1,
  source: { name: "Tanzil Quran Text (Uthmani, Version 1.1)", url: "https://tanzil.net/download/", updatesUrl: "https://tanzil.net/updates/", license: "Creative Commons Attribution 3.0", sourceSha256, metadataSha256, textLineCount: lines.length },
  surahs, juz,
}, null, 0));
console.log(JSON.stringify({ surahs: surahs.length, ayahs: lines.length, juz: juz.length, sourceSha256, metadataSha256 }));
