import ExcelJS from "exceljs";
import { DEVOTIONAL_CATEGORIES } from "./devotionalCategories.js";

export const DEVOTIONAL_HEADERS = Object.freeze([
  "Category",
  "Heading English",
  "Heading Kannada",
  "Dua Arabic",
  "Display Order",
  "Source Reference",
]);

export const DEVOTIONAL_TEMPLATE_MAX_ROWS = 1000;
export const DEVOTIONAL_EXCEL_CELL_LIMIT = 32_767;

const requiredHeaders = new Set(DEVOTIONAL_HEADERS.slice(0, 5));

function addInstructions(workbook) {
  const sheet = workbook.addWorksheet("Instructions");
  sheet.columns = [
    { key: "section", width: 24 },
    { key: "details", width: 110 },
  ];
  sheet.getRow(1).values = ["SC-002 Devotional Content Template", ""];
  sheet.mergeCells("A1:B1");
  sheet.getCell("A1").font = { bold: true, size: 14, color: { argb: "FFFFFFFF" } };
  sheet.getCell("A1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0C5598" } };
  sheet.getCell("A1").alignment = { vertical: "middle" };
  sheet.getRow(1).height = 24;

  const rows = [
    ["Purpose", "Use this workbook to prepare devotional entries for SC-002. Each non-empty row represents one entry."],
    ["Required fields", "Category, Heading English, Heading Kannada, Dua Arabic and Display Order are required."],
    ["Optional field", "Source Reference is optional. Include the original religious or publication reference when available."],
    ["Category", "Select one of the eleven approved devotional categories from the dropdown. Quran is managed separately and must not be entered here."],
    ["Display Order", "Enter a positive whole number for the reading sequence within the selected category. Repeated numbers may be reviewed as potential ordering conflicts."],
    ["Arabic text", "Preserve the supplied Arabic characters, diacritics, punctuation, paragraph breaks and line breaks. Do not use AI to generate, rewrite or correct religious text."],
    ["Separate files", "The two content managers may prepare separate copies of this template. Files do not need to contain all categories or all planned entries."],
    ["Import status", "This preparation workbook is not an importer and does not publish content. Future administration import will validate and create drafts for review."],
    ["Excel cell limit", `An Excel cell can contain at most ${DEVOTIONAL_EXCEL_CELL_LIMIT.toLocaleString("en-US")} characters. Exceptionally long passages must be entered later through the individual content editor.`],
    ["Blank template", "The Devotional Entries worksheet intentionally contains headers only and no example religious content."],
    ["Kannada labels", "Kannada category labels are provisional and must be confirmed by the content managers before publication."],
  ];
  rows.forEach((values) => sheet.addRow(values));
  sheet.getColumn(1).font = { bold: true };
  sheet.eachRow((row, index) => {
    if (index === 1) return;
    row.getCell(1).alignment = { vertical: "top", wrapText: true };
    row.getCell(2).alignment = { vertical: "top", wrapText: true };
    row.height = 34;
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  return sheet;
}

function addCategoryLists(workbook) {
  const sheet = workbook.addWorksheet("Category Lists");
  sheet.state = "veryHidden";
  sheet.getCell("A1").value = "Category";
  DEVOTIONAL_CATEGORIES.forEach((category, index) => {
    sheet.getCell(index + 2, 1).value = category.labelEn;
  });
  workbook.definedNames.add(
    "'Category Lists'!$A$2:$A$12",
    "DevotionalCategories",
  );
  return sheet;
}

function styleHeader(row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0C5598" } };
  row.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  row.height = 30;
  row.eachCell((cell, column) => {
    cell.note = requiredHeaders.has(DEVOTIONAL_HEADERS[column - 1]) ? "Required" : "Optional";
  });
}

export function makeDevotionalTemplate({ maxRows = DEVOTIONAL_TEMPLATE_MAX_ROWS } = {}) {
  if (!Number.isInteger(maxRows) || maxRows < 1) {
    throw new RangeError("maxRows must be a positive integer");
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Al Ansar Weekly";
  workbook.subject = "SC-002 devotional content preparation";
  workbook.title = "SC-002 Devotional Content Template";
  workbook.description = "Blank preparation template for the eleven SC-002 devotional categories.";

  addInstructions(workbook);
  addCategoryLists(workbook);

  const sheet = workbook.addWorksheet("Devotional Entries", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = [
    { header: DEVOTIONAL_HEADERS[0], key: "category", width: 22 },
    { header: DEVOTIONAL_HEADERS[1], key: "headingEnglish", width: 34 },
    { header: DEVOTIONAL_HEADERS[2], key: "headingKannada", width: 34 },
    { header: DEVOTIONAL_HEADERS[3], key: "duaArabic", width: 68 },
    { header: DEVOTIONAL_HEADERS[4], key: "displayOrder", width: 16 },
    { header: DEVOTIONAL_HEADERS[5], key: "sourceReference", width: 42 },
  ];
  styleHeader(sheet.getRow(1));
  sheet.autoFilter = { from: "A1", to: "F1" };

  for (let rowNumber = 2; rowNumber <= maxRows + 1; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    row.height = 42;
    row.alignment = { vertical: "top", wrapText: true };
    row.getCell(4).alignment = { vertical: "top", horizontal: "right", wrapText: true };
    row.getCell(5).numFmt = "0";
    row.getCell(1).dataValidation = {
      type: "list",
      allowBlank: false,
      formulae: ["=DevotionalCategories"],
      showErrorMessage: true,
      errorTitle: "Invalid category",
      error: "Select a category from the approved devotional category list.",
    };
    row.getCell(5).dataValidation = {
      type: "whole",
      operator: "greaterThan",
      allowBlank: false,
      formulae: ["0"],
      showErrorMessage: true,
      errorTitle: "Invalid display order",
      error: "Enter a positive whole number.",
    };
  }
  return workbook;
}

export async function writeDevotionalTemplate(filePath, options) {
  const workbook = makeDevotionalTemplate(options);
  await workbook.xlsx.writeFile(filePath);
}
