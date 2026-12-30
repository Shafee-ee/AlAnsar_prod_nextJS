import { DEVOTIONAL_STATUS } from "./devotionalValidation.js";

export function devotionalPublicationTargetStatus(action) {
  switch (action) {
    case "publish": return DEVOTIONAL_STATUS.PUBLISHED;
    case "unpublish": return DEVOTIONAL_STATUS.UNPUBLISHED;
    case "archive": return DEVOTIONAL_STATUS.ARCHIVED;
    default: return null;
  }
}
