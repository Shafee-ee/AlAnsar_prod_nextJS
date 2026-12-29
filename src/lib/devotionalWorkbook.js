import ExcelJS from "exceljs";
import { DEVOTIONAL_CATEGORIES } from "./devotionalCategories.js";
import { validateDevotionalEntry } from "./devotionalValidation.js";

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
export const DEVOTIONAL_IMPORT_MAX_BYTES = 10 * 1024 * 1024;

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

export async function writeDevotionalTemplateBuffer(options) {
  return makeDevotionalTemplate(options).xlsx.writeBuffer();
}

function cellValue(cell) {
  const value = cell?.value;
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  if (value?.richText) return value.richText.map((part) => part.text || "").join("");
  if (value?.formula || value?.sharedFormula) return { formula: true };
  return String(value);
}

function textValue(value) {
  if (value && typeof value === "object" && value.formula) return null;
  if (value === null || value === undefined) return "";
  return String(value);
}

function rowValues(sheet, rowNumber) {
  const row = sheet.getRow(rowNumber);
  return DEVOTIONAL_HEADERS.map((_, index) => cellValue(row.getCell(index + 1)));
}

function rowError(rowNumber, field, message) {
  return { row: rowNumber, field, message };
}

export async function readDevotionalWorkbook(buffer, { maxBytes = DEVOTIONAL_IMPORT_MAX_BYTES } = {}) {
  if (!buffer || typeof buffer.length !== "number" || buffer.length === 0) {
    return { valid: false, errors: [{ row: null, field: "file", message: "Upload a non-empty .xlsx workbook." }], rows: [] };
  }
  if (buffer.length > maxBytes) {
    return { valid: false, errors: [{ row: null, field: "file", message: `The workbook must be ${Math.floor(maxBytes / (1024 * 1024))} MB or smaller.` }], rows: [] };
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    return { valid: false, errors: [{ row: null, field: "file", message: "The file could not be read as an Excel .xlsx workbook." }], rows: [] };
  }

  const sheet = workbook.getWorksheet("Devotional Entries");
  if (!sheet) {
    return { valid: false, errors: [{ row: null, field: "sheet", message: "The workbook must contain a worksheet named Devotional Entries." }], rows: [] };
  }

  const errors = [];
  const headers = rowValues(sheet, 1).map((value) => textValue(value));
  DEVOTIONAL_HEADERS.forEach((header, index) => {
    if (headers[index] !== header) errors.push(rowError(1, "headers", `Column ${index + 1} must be “${header}”.`));
  });
  const extraHeader = sheet.getRow(1).cellCount > DEVOTIONAL_HEADERS.length
    && sheet.getRow(1).values.slice(DEVOTIONAL_HEADERS.length + 1).some((value) => value !== null && value !== undefined && value !== "");
  if (extraHeader) errors.push(rowError(1, "headers", "The workbook contains unsupported columns."));
  if (errors.length) return { valid: false, errors, rows: [] };

  const rows = [];
  const lastRow = Math.min(sheet.rowCount, DEVOTIONAL_TEMPLATE_MAX_ROWS + 1);
  for (let rowNumber = 2; rowNumber <= lastRow; rowNumber += 1) {
    const values = rowValues(sheet, rowNumber);
    if (values.every((value) => value === "" || value === null || value === undefined)) continue;
    const [category, headingEn, headingKn, textArabic, displayOrder, sourceReference] = values;
    const rowErrors = [];
    const addRequired = (field, value, label) => {
      if (value === null || (typeof value === "string" && value.trim() === "")) rowErrors.push(rowError(rowNumber, field, `${label} is required.`));
      if (value && typeof value === "object" && value.formula) rowErrors.push(rowError(rowNumber, field, `${label} must be plain text, not a formula.`));
    };
    addRequired("category", category, "Category");
    addRequired("headingEn", headingEn, "Heading English");
    addRequired("headingKn", headingKn, "Heading Kannada");
    addRequired("textArabic", textArabic, "Dua Arabic");
    addRequired("displayOrder", displayOrder, "Display Order");

    const categoryLabel = textValue(category);
    const categoryDefinition = categoryLabel === "Aurad"
      ? DEVOTIONAL_CATEGORIES.find((item) => item.id === "adkar")
      : DEVOTIONAL_CATEGORIES.find((item) => item.labelEn === categoryLabel);
    if (categoryLabel && !categoryDefinition) rowErrors.push(rowError(rowNumber, "category", `Unsupported category “${categoryLabel}”.`));
    const order = typeof displayOrder === "number" ? displayOrder : Number(textValue(displayOrder));
    if (!Number.isInteger(order) || order <= 0) rowErrors.push(rowError(rowNumber, "displayOrder", "Display Order must be a positive whole number."));
    const normalized = {
      categoryId: categoryDefinition?.id || "",
      headingEn: textValue(headingEn),
      headingKn: textValue(headingKn),
      textArabic: textValue(textArabic),
      displayOrder: order,
      sourceReference: textValue(sourceReference) || null,
    };
    if (normalized.textArabic && normalized.textArabic.length > DEVOTIONAL_EXCEL_CELL_LIMIT) {
      rowErrors.push(rowError(rowNumber, "textArabic", `Dua Arabic exceeds Excel’s ${DEVOTIONAL_EXCEL_CELL_LIMIT.toLocaleString("en-US")} character cell limit.`));
    }
    const validation = validateDevotionalEntry(normalized);
    validation.errors.forEach((message) => rowErrors.push(rowError(rowNumber, "entry", message)));
    rows.push({ rowNumber, values: normalized, errors: rowErrors, warnings: validation.warnings });
  }
  if (sheet.rowCount > DEVOTIONAL_TEMPLATE_MAX_ROWS + 1) {
    errors.push(rowError(null, "rows", `The workbook may contain at most ${DEVOTIONAL_TEMPLATE_MAX_ROWS} data rows.`));
  }
  return { valid: errors.length === 0 && rows.every((row) => row.errors.length === 0), errors, rows };
}
