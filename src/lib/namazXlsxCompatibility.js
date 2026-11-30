import JSZip from "jszip";
import { SaxesParser } from "saxes";

const SPREADSHEET_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const DOCUMENT_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const COMMENT_REL_TYPES = new Set([DOCUMENT_REL_NS + "/comments", DOCUMENT_REL_NS + "/vmlDrawing"]);

function normalizePart(xml, relationships) {
  const parser = new SaxesParser({ xmlns: true });
  const edits = [];
  const commentStarts = new Map();

  parser.on("opentag", (tag) => {
    const start = xml.lastIndexOf("<", parser.position - 1);
    if (relationships) {
      if (tag.uri === PACKAGE_REL_NS && tag.local === "Relationship" &&
          COMMENT_REL_TYPES.has(tag.attributes.Type?.value)) {
        commentStarts.set(tag, start);
      }
    } else if (tag.uri === SPREADSHEET_NS && tag.prefix) {
      edits.push([start + 1, start + 2 + tag.prefix.length]);
    }
  });
  parser.on("closetag", (tag) => {
    if (commentStarts.has(tag)) {
      edits.push([commentStarts.get(tag), parser.position]);
      commentStarts.delete(tag);
    } else if (!relationships && tag.uri === SPREADSHEET_NS && tag.prefix && !tag.isSelfClosing) {
      const start = xml.lastIndexOf("<", parser.position - 1);
      edits.push([start + 2, start + 3 + tag.prefix.length]);
    }
  });
  parser.write(xml).close();
  // Patch only tag names and unused comment relationships. Cell text, types,
  // styles and values are carried over to ExcelJS verbatim.
  let end = 0;
  const parts = [];
  for (const [start, next] of edits) {
    parts.push(xml.slice(end, start));
    end = next;
  }
  return parts.join("") + xml.slice(end);
}

export async function normalizeExternalNamazWorkbook(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  let changed = false;
  for (const file of Object.values(zip.files)) {
    const name = file.name.replace(/^\//, "");
    const relationships = /^xl\/worksheets\/_rels\/sheet\d+\.xml\.rels$/.test(name);
    if (!relationships && !/^xl\/(workbook|styles|sharedStrings|worksheets\/sheet\d+)\.xml$/.test(name)) continue;
    const xml = await file.async("string");
    const normalized = normalizePart(xml, relationships);
    if (normalized !== xml) {
      zip.file(file.name, normalized);
      changed = true;
    }
  }
  return changed ? zip.generateAsync({ type: "nodebuffer" }) : null;
}
