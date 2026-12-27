export function createDevotionalCounterProgress() {
  return { count: 0, target: null, undoCount: null, undoDate: null, dailyCounts: {}, hapticsEnabled: true };
}

export function normalizeDevotionalCounterProgress(value) {
  const source = value && typeof value === "object" ? value : {};
  const dailyCounts = source.dailyCounts && typeof source.dailyCounts === "object" && !Array.isArray(source.dailyCounts)
    ? Object.fromEntries(Object.entries(source.dailyCounts).filter(([date, count]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isSafeInteger(count) && count >= 0))
    : {};
  return {
    count: Number.isSafeInteger(source.count) && source.count >= 0 ? source.count : 0,
    target: source.target === null || source.target === undefined ? null : Number.isSafeInteger(source.target) && source.target > 0 ? source.target : null,
    undoCount: Number.isSafeInteger(source.undoCount) && source.undoCount >= 0 ? source.undoCount : null,
    undoDate: typeof source.undoDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(source.undoDate) ? source.undoDate : null,
    dailyCounts,
    hapticsEnabled: typeof source.hapticsEnabled === "boolean" ? source.hapticsEnabled : true,
  };
}

export function getDevotionalCounterProgress(progressById, contentId) {
  return normalizeDevotionalCounterProgress(progressById?.[contentId]);
}

export function setDevotionalCounterTarget(progressById, contentId, target) {
  if (typeof contentId !== "string" || !contentId || (target !== null && (!Number.isSafeInteger(target) || target <= 0))) return progressById || {};
  const current = getDevotionalCounterProgress(progressById, contentId);
  return { ...(progressById || {}), [contentId]: { ...current, target } };
}

export function clearDevotionalCounterTarget(progressById, contentId) {
  return setDevotionalCounterTarget(progressById, contentId, null);
}

export function incrementDevotionalCounter(progressById, contentId, dateKey) {
  if (typeof contentId !== "string" || !contentId || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return progressById || {};
  const current = getDevotionalCounterProgress(progressById, contentId);
  return { ...(progressById || {}), [contentId]: {
    ...current,
    count: current.count + 1,
    undoCount: current.count,
    undoDate: dateKey,
    dailyCounts: { ...current.dailyCounts, [dateKey]: (current.dailyCounts[dateKey] || 0) + 1 },
  } };
}

export function undoDevotionalCounter(progressById, contentId) {
  const current = getDevotionalCounterProgress(progressById, contentId);
  if (current.undoCount === null || !current.undoDate) return progressById || {};
  const dailyCounts = { ...current.dailyCounts };
  const dailyCount = dailyCounts[current.undoDate] || 0;
  if (dailyCount <= 1) delete dailyCounts[current.undoDate];
  else dailyCounts[current.undoDate] = dailyCount - 1;
  return { ...(progressById || {}), [contentId]: { ...current, count: current.undoCount, undoCount: null, undoDate: null, dailyCounts } };
}

export function resetDevotionalCounter(progressById, contentId) {
  if (typeof contentId !== "string" || !contentId) return progressById || {};
  const current = getDevotionalCounterProgress(progressById, contentId);
  return { ...(progressById || {}), [contentId]: { ...current, count: 0, undoCount: null, undoDate: null, dailyCounts: {} } };
}

export function setDevotionalCounterHaptics(progressById, contentId, enabled) {
  if (typeof contentId !== "string" || !contentId || typeof enabled !== "boolean") return progressById || {};
  const current = getDevotionalCounterProgress(progressById, contentId);
  return { ...(progressById || {}), [contentId]: { ...current, hapticsEnabled: enabled } };
}

export function getVerifiedRepetitionCounts(entry) {
  const counts = new Set();
  for (const block of Array.isArray(entry?.moulidBlocks) ? entry.moulidBlocks : []) {
    for (const row of Array.isArray(block?.rows) ? block.rows : []) {
      if (Number.isSafeInteger(row?.repeatCount) && row.repeatCount > 0) counts.add(row.repeatCount);
    }
  }
  return [...counts].sort((a, b) => a - b);
}
