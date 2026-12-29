import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ExcelJS from "exceljs";

import {
  DEVOTIONAL_CATEGORIES,
  DEVOTIONAL_CATEGORY_IDS,
} from "../src/lib/devotionalCategories.js";
import {
  DEVOTIONAL_EXCEL_CELL_LIMIT,
  DEVOTIONAL_HEADERS,
  makeDevotionalTemplate,
  readDevotionalWorkbook,
} from "../src/lib/devotionalWorkbook.js";

const templatePath = new URL("../docs/templates/SC-002-devotional-content-template.xlsx", import.meta.url);

function categoryListValues(workbook) {
  const name = workbook.definedNames.model.find(({ name: definedName }) => definedName === "DevotionalCategories");
  assert.ok(name, "DevotionalCategories defined name should exist");
  assert.deepEqual(name.ranges, ["'Category Lists'!$A$2:$A$12"]);
  const sheet = workbook.getWorksheet("Category Lists");
  return Array.from({ length: 11 }, (_, index) => sheet.getCell(index + 2, 1).value);
}

test("devotional category definitions contain exactly eleven stable categories", () => {
  assert.equal(DEVOTIONAL_CATEGORIES.length, 11);
  assert.equal(new Set(DEVOTIONAL_CATEGORY_IDS).size, 11);
  assert.deepEqual(DEVOTIONAL_CATEGORIES.map(({ order }) => order), [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(DEVOTIONAL_CATEGORIES.map(({ labelEn }) => labelEn), [
    "Adkar", "Dua", "Swalath", "Prayer", "Moulid", "Qasida / Baith",
    "Rathib / Mala", "Jalsa", "Hajj / Umrah", "Ramadan", "Zakat",
  ]);
  assert.deepEqual(DEVOTIONAL_CATEGORIES.slice(0, 3).map(({ labelKn }) => labelKn), ["ಅದ್‌ಕಾರ್", "ದುಆಗಳು", "ಸ್ವಲಾತ್"]);
  assert.equal(DEVOTIONAL_CATEGORIES.find(({ id }) => id === "ramadan").labelKn, "ರಮಳಾನ್");
  assert.ok(DEVOTIONAL_CATEGORIES.every(({ id, labelKn }) => id && labelKn));
});

test("generated workbook has the locked blank template structure and validations", async () => {
  const workbook = makeDevotionalTemplate({ maxRows: 4 });
  const entries = workbook.getWorksheet("Devotional Entries");
  const instructions = workbook.getWorksheet("Instructions");

  assert.deepEqual(entries.getRow(1).values.slice(1), DEVOTIONAL_HEADERS);
  assert.equal(entries.getRow(2).getCell(1).dataValidation.formulae[0], "=DevotionalCategories");
  assert.deepEqual(categoryListValues(workbook), DEVOTIONAL_CATEGORIES.map(({ labelEn }) => labelEn));
  assert.equal(entries.getRow(2).getCell(5).dataValidation.type, "whole");
  assert.deepEqual(entries.getRow(2).getCell(5).dataValidation.formulae, ["0"]);
  assert.equal(entries.getRow(2).getCell(4).alignment.wrapText, true);
  assert.equal(entries.getRow(2).getCell(3).alignment.wrapText, true);
  assert.equal(entries.views[0].state, "frozen");
  assert.equal(entries.views[0].ySplit, 1);
  assert.ok(instructions);
  assert.equal(entries.getRow(2).values.slice(1).every((value) => value == null), true);
  assert.equal(workbook.getWorksheet("Category Lists").state, "veryHidden");
});

test("generated workbook artifact opens and reads back with ExcelJS", async () => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await readFile(templatePath));
  const entries = workbook.getWorksheet("Devotional Entries");
  assert.deepEqual(entries.getRow(1).values.slice(1), DEVOTIONAL_HEADERS);
  assert.equal(entries.actualRowCount, 1);
  assert.equal(entries.getRow(2).getCell(1).dataValidation.formulae[0], "=DevotionalCategories");
  assert.deepEqual(categoryListValues(workbook), DEVOTIONAL_CATEGORIES.map(({ labelEn }) => labelEn));
  assert.equal(entries.getRow(2).getCell(5).dataValidation.type, "whole");
  assert.equal(workbook.getWorksheet("Instructions").actualRowCount > 1, true);
});

test("Arabic and Kannada Unicode survive an ExcelJS round trip without template examples", async () => {
  const workbook = makeDevotionalTemplate({ maxRows: 1 });
  const entries = workbook.getWorksheet("Devotional Entries");
  entries.addRow(["Dua", "Morning heading", "ಬೆಳಗಿನ ಶೀರ್ಷಿಕೆ", "اللَّهُمَّ\nرَبِّ اغْفِرْ لِي", 1, "Reference"]);
  const buffer = await workbook.xlsx.writeBuffer();
  const readBack = new ExcelJS.Workbook();
  await readBack.xlsx.load(buffer);
  const values = readBack.getWorksheet("Devotional Entries").getRow(3).values;
  assert.equal(values[3], "ಬೆಳಗಿನ ಶೀರ್ಷಿಕೆ");
  assert.equal(values[4], "اللَّهُمَّ\nرَبِّ اغْفِرْ لِي");
  assert.equal(DEVOTIONAL_EXCEL_CELL_LIMIT, 32_767);
  assert.equal(readBack.getWorksheet("Devotional Entries").getRow(2).values.slice(1).every((value) => value == null), true);
});

test("legacy Aurad workbook rows import under Adkar without changing their content", async () => {
  const workbook = makeDevotionalTemplate({ maxRows: 1 });
  workbook.getWorksheet("Devotional Entries").addRow(["Aurad", "Heading", "ಶೀರ್ಷಿಕೆ", "اللَّهُمَّ", 1, "Source"]);
  const result = await readDevotionalWorkbook(await workbook.xlsx.writeBuffer());
  assert.equal(result.valid, true, result.errors.map(({ message }) => message).join("; "));
  assert.equal(result.rows[0].values.categoryId, "adkar");
  assert.equal(result.rows[0].values.textArabic, "اللَّهُمَّ");
  assert.equal(result.rows[0].values.sourceReference, "Source");
});
