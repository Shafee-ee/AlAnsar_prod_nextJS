import ExcelJS from "exceljs";

import { HEADERS, TIME_KEYS } from "./namazColumns.js";
import { timetableMonthLengths } from "./namazTimetable.js";
import { normalizeExternalNamazWorkbook } from "./namazXlsxCompatibility.js";

const OPTIONAL = new Set(["AsrHanafi", "IshaHanafi"]);

const blank = (value) =>
  value == null || (typeof value === "string" && !value.trim());

function clock(value, date1904) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed) ? trimmed : null;
  }
  const serial =
    value instanceof Date
      ? (value.getTime() -
          (date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30))) /
        86400000
      : value;
  if (typeof serial !== "number" || serial < 0 || serial >= 1) return null;
  const minutes = Math.round(serial * 1440);
  if (
    !Number.isFinite(minutes) ||
    minutes >= 1440 ||
    Math.abs(minutes - serial * 1440) > 0.00002
  )
    return null;
  return [Math.floor(minutes / 60), minutes % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

async function loadWorkbook(buffer) {
  try {
    const workbook = new ExcelJS.Workbook();
    return await workbook.xlsx.load(buffer);
  } catch (error) {
    // ExcelJS 4.4 expects unprefixed spreadsheet tags and fixed paths for
    // worksheet comments. Retry with an import-only compatibility copy.
    const normalized = await normalizeExternalNamazWorkbook(buffer).catch(() => null);
    if (!normalized) throw error;
    return new ExcelJS.Workbook().xlsx.load(normalized);
  }
}

export async function readNamazWorkbook(buffer, year = null) {
  let workbook;
  try {
    workbook = await loadWorkbook(buffer);
  } catch (error) {
    console.error("Namaz workbook parsing failed:", error);

    return {
      errors: ["The file could not be read as an Excel .xlsx workbook."],
    };
  }
  if (workbook.worksheets.length !== 1)
    return { errors: ["Use exactly one worksheet."] };
  const sheet = workbook.worksheets[0];
  const header = sheet.getRow(1);
  if (
    header.cellCount > HEADERS.length ||
    HEADERS.some((name, index) => header.getCell(index + 1).value !== name)
  ) {
    return {
      errors: [
        "Row 1: Use the template column headings in their original order.",
      ],
    };
  }

  const ranges = [];
  const errors = [];
  const monthLengths = timetableMonthLengths(year);
  const covered = monthLengths.map((days) => Array(days + 1).fill(0));
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1 || errors.length >= 50) return;
    const values = HEADERS.map((_, i) => row.getCell(i + 1).value);
    let extra = false;
    row.eachCell((cell, column) => {
      if (column > HEADERS.length && !blank(cell.value)) extra = true;
    });
    if (!extra && values.every(blank)) return;
    if (extra)
      errors.push(`Row ${rowNumber}: Unexpected data after Isha Hanafi.`);
    const [month, fromDay, toDay] = values;
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      errors.push(`Row ${rowNumber}: Month must be a number from 1 to 12.`);
    } else if (
      !Number.isInteger(fromDay) ||
      !Number.isInteger(toDay) ||
      fromDay < 1 ||
      toDay < fromDay ||
      toDay > monthLengths[month - 1]
    ) {
      errors.push(
        `Row ${rowNumber}: Enter a valid inclusive day range within month ${month}.`,
      );
    } else {
      const previous = new Set();
      for (let day = fromDay; day <= toDay; day++) {
        const firstRow = covered[month - 1][day];
        if (firstRow) previous.add(firstRow);
        else covered[month - 1][day] = rowNumber;
      }
      if (previous.size)
        errors.push(
          `Row ${rowNumber}: Date range overlaps row(s) ${[...previous].join(", ")}.`,
        );
    }

    const timings = {};
    TIME_KEYS.forEach((key, index) => {
      const value = values[index + 3];
      if (OPTIONAL.has(key) && blank(value)) return;
      const normalized = clock(value, workbook.properties.date1904);
      if (normalized) timings[key] = normalized;
      else
        errors.push(
          `Row ${rowNumber}: ${HEADERS[index + 3]} must be a 24-hour HH:mm time.`,
        );
    });
    ranges.push({ month, fromDay, toDay, timings });
  });

  if (errors.length >= 50)
    return {
      errors: [
        ...errors.slice(0, 50),
        "Fix these errors and upload again to check the remaining rows.",
      ],
    };
  for (const [index, days] of covered.entries()) {
    const missing = days.slice(1).flatMap((row, day) => (row ? [] : [day + 1]));
    if (missing.length)
      errors.push(
        `Missing dates (no Excel row): month ${index + 1}, day(s) ${missing.join(", ")}.`,
      );
  }
  if (errors.length) return { errors };
  ranges.sort((a, b) => a.month - b.month || a.fromDay - b.fromDay);
  return { ranges };
}

export async function makeNamazTemplate(year = null) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Namaz Timetable", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = HEADERS.map((header, index) => ({
    header,
    width: Math.max(14, header.length + 2),
    style: { numFmt: index < 3 ? "0" : "hh:mm" },
  }));
  sheet.getRow(1).font = { bold: true };
  timetableMonthLengths(year).forEach((days, index) => sheet.addRow([index + 1, 1, days]));
  return workbook.xlsx.writeBuffer();
}
