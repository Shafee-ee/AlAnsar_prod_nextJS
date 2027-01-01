import { devotionalCategoryById } from "./devotionalCategories.js";

const naturalCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

function entryId(entry) {
  return String(entry?.contentId ?? "");
}

function explicitOrder(entry) {
  return Number.isSafeInteger(entry?.displayOrder) && entry.displayOrder > 0
    ? entry.displayOrder
    : null;
}

function compareStableEntries(left, right) {
  const leftOrder = explicitOrder(left);
  const rightOrder = explicitOrder(right);
  if (leftOrder !== null && rightOrder !== null && leftOrder !== rightOrder) return leftOrder - rightOrder;
  if (leftOrder !== null && rightOrder === null) return -1;
  if (leftOrder === null && rightOrder !== null) return 1;
  const headingOrder = naturalCollator.compare(left?.headingEn || left?.headingKn || "", right?.headingEn || right?.headingKn || "");
  return headingOrder || entryId(left).localeCompare(entryId(right));
}

function numberedSeries(entry) {
  const match = String(entry?.headingEn || "").trim().match(/^(.*?)[\s\u00a0]*[-–—]?\s*(\d+)$/u);
  if (!match || !match[1].trim()) return null;
  return { key: match[1].trim().normalize("NFKC").toLocaleLowerCase("en-US"), number: Number(match[2]) };
}

export function sortDevotionalTopicEntries(entries = []) {
  const ordered = [...entries].sort(compareStableEntries);
  const series = new Map();
  for (const entry of ordered) {
    const parsed = numberedSeries(entry);
    if (!parsed) continue;
    if (!series.has(parsed.key)) series.set(parsed.key, []);
    series.get(parsed.key).push({ entry, number: parsed.number });
  }

  const emitted = new Set();
  const result = [];
  for (const entry of ordered) {
    const parsed = numberedSeries(entry);
    const members = parsed ? series.get(parsed.key) : null;
    if (!members || members.length < 2) {
      result.push(entry);
      continue;
    }
    if (emitted.has(parsed.key)) continue;
    emitted.add(parsed.key);
    result.push(...members
      .sort((left, right) => left.number - right.number || compareStableEntries(left.entry, right.entry))
      .map(({ entry: seriesEntry }) => seriesEntry));
  }
  return result;
}

export function getDevotionalTopicEntries(entries = [], entry) {
  if (!entry?.categoryId) return [];
  const matchingEntries = entries.filter((candidate) => candidate.categoryId === entry.categoryId
    && (entry.topicId ? candidate.topicId === entry.topicId : !candidate.topicId));
  return sortDevotionalTopicEntries(matchingEntries);
}

export function groupDevotionalEntriesByTopic(entries = [], topics = [], categoryId = null) {
  const activeTopics = topics
    .filter((topic) => topic.active !== false && (!categoryId || categoryId === "saved" || topic.categoryId === categoryId))
    .sort((left, right) => left.categoryId.localeCompare(right.categoryId)
      || (explicitOrder(left) ?? Number.MAX_SAFE_INTEGER) - (explicitOrder(right) ?? Number.MAX_SAFE_INTEGER)
      || left.topicId.localeCompare(right.topicId));
  const topicMap = new Map(activeTopics.map((topic) => [`${topic.categoryId}:${topic.topicId}`, topic]));
  const groups = new Map();

  for (const topic of activeTopics) {
    const key = `${topic.categoryId}:${topic.topicId}`;
    groups.set(key, { key, categoryId: topic.categoryId, topicId: topic.topicId, topic, entries: [] });
  }
  for (const entry of entries) {
    const topicKey = entry.topicId ? `${entry.categoryId}:${entry.topicId}` : "";
    const topic = topicKey ? topicMap.get(topicKey) : null;
    const key = topic ? topicKey : `${entry.categoryId}:uncategorized`;
    if (!groups.has(key)) groups.set(key, { key, categoryId: entry.categoryId, topicId: null, topic: null, entries: [] });
    groups.get(key).entries.push(entry);
  }

  return [...groups.values()]
    .map((group) => ({ ...group, entries: sortDevotionalTopicEntries(group.entries) }))
    .filter((group) => group.topic || group.entries.length > 0)
    .sort((left, right) => (devotionalCategoryById(left.categoryId)?.order ?? Number.MAX_SAFE_INTEGER)
      - (devotionalCategoryById(right.categoryId)?.order ?? Number.MAX_SAFE_INTEGER)
      || (explicitOrder(left.topic) ?? Number.MAX_SAFE_INTEGER) - (explicitOrder(right.topic) ?? Number.MAX_SAFE_INTEGER)
      || (left.topic ? 0 : 1) - (right.topic ? 0 : 1)
      || left.key.localeCompare(right.key));
}

export function devotionalEntryMatchesSearch(entry, query = "") {
  const needle = String(query).trim().toLocaleLowerCase();
  if (!needle) return true;
  return [entry?.headingEn, entry?.headingKn, entry?.textArabic, entry?.textEnglish, entry?.textKannada]
    .some((value) => String(value || "").toLocaleLowerCase().includes(needle));
}

export function searchDevotionalTopicGroups(groups = [], query = "", pinnedContentId = null) {
  const needle = String(query).trim().toLocaleLowerCase();
  return groups.map((group) => {
    const topicMatches = Boolean(needle && group.topic
      && `${group.topic.labelEn || ""} ${group.topic.labelKn || ""}`.toLocaleLowerCase().includes(needle));
    const matches = !needle || topicMatches ? group.entries : group.entries.filter((entry) => devotionalEntryMatchesSearch(entry, needle));
    const returnEntryMatch = Boolean(needle && pinnedContentId && group.entries.some((entry) => entry.contentId === pinnedContentId));
    const visibleEntries = returnEntryMatch && !matches.some((entry) => entry.contentId === pinnedContentId)
      ? [...matches, group.entries.find((entry) => entry.contentId === pinnedContentId)]
      : matches;
    return { ...group, visibleEntries, topicMatches, returnEntryMatch };
  }).filter((group) => !needle || group.visibleEntries.length > 0);
}

export function getExpandedDevotionalTopicKeys(expandedByCategory = {}, categoryId) {
  const keys = expandedByCategory?.[categoryId];
  return Array.isArray(keys) ? keys : [];
}

export function isDevotionalTopicGroupExpanded(group, expandedByCategory = {}) {
  if (group?.topicMatches || group?.returnEntryMatch) return true;
  return getExpandedDevotionalTopicKeys(expandedByCategory, group?.categoryId).includes(group?.key);
}

export function toggleDevotionalTopicExpansion(expandedByCategory = {}, categoryId, groupKeys = [], groupKey) {
  const current = getExpandedDevotionalTopicKeys(expandedByCategory, categoryId);
  const next = current.includes(groupKey)
    ? current.filter((key) => key !== groupKey)
    : [...current, groupKey];
  return { ...(expandedByCategory || {}), [categoryId]: next.filter((key) => groupKeys.includes(key)) };
}

export function getDevotionalCategoryReturnState(state = {}, categoryId) {
  const isReaderReturn = state.devotionalReaderReturn?.categoryId === categoryId;
  const categoryReturn = isReaderReturn ? state.libraryReturnByCategory?.[categoryId] || {} : {};
  const storedScroll = categoryReturn.libraryScrollY ?? 0;
  return {
    isReaderReturn,
    categorySearch: typeof categoryReturn.categorySearch === "string" ? categoryReturn.categorySearch : "",
    libraryScrollY: Number.isFinite(Number(storedScroll)) ? Math.max(0, Number(storedScroll)) : 0,
    savedOnly: isReaderReturn && Boolean(categoryReturn.savedOnly),
    lastViewedEntryId: isReaderReturn ? state.lastViewedEntryByCategory?.[categoryId] || null : null,
    expandedTopicKeys: isReaderReturn ? getExpandedDevotionalTopicKeys(state.expandedTopicSectionsByCategory, categoryId) : [],
  };
}
