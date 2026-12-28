const SOURCE_ID_PATTERN = /^pdf_[0-9a-f-]{36}$/i;

function isValidPageNumber(value) {
  return Number.isSafeInteger(value) && value >= 1;
}

export function isValidDevotionalPdfSourceMetadata(metadata) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return false;
  if (metadata.source !== "pdf-import"
    || typeof metadata.sourceId !== "string" || !SOURCE_ID_PATTERN.test(metadata.sourceId)
    || typeof metadata.sourcePdfName !== "string" || !metadata.sourcePdfName.trim() || metadata.sourcePdfName.length > 255
    || typeof metadata.itemId !== "string" || !metadata.itemId.trim() || metadata.itemId.length > 100) return false;

  if (metadata.sourcePdfPath !== undefined
    && metadata.sourcePdfPath !== `devotional-import-sources/${metadata.sourceId}/original.pdf`
    && metadata.sourcePdfPath !== `devotional-originals/${metadata.contentId}/original.pdf`) return false;

  const hasSinglePage = isValidPageNumber(metadata.sourcePage);
  const hasPageList = Array.isArray(metadata.sourcePages)
    && metadata.sourcePages.length > 0
    && metadata.sourcePages.length <= 1000
    && metadata.sourcePages.every(isValidPageNumber);
  return hasSinglePage || hasPageList;
}
