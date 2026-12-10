export function hasPublicContentVisibility(data) {
  return data && [undefined, null, true, "public"].includes(data.visibility)
    && data.isPublished !== false && !data.deletedAt;
}
