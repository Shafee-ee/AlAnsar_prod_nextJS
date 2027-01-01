export function quranMarkerBoundary(lastFragment, nextFragment, fontSize) {
  if (!lastFragment || !Number.isFinite(lastFragment.top) || !Number.isFinite(lastFragment.bottom)) return null;
  const size = Number.isFinite(fontSize) ? fontSize : 28;
  const separateLine = Boolean(nextFragment && Number.isFinite(nextFragment.top)
    && nextFragment.top > lastFragment.top + Math.max(8, size * 0.6));
  const top = separateLine
    ? (lastFragment.bottom + nextFragment.top) / 2
    : lastFragment.top + Math.min(lastFragment.height || 0, size * 1.35);
  return { top, spanning: separateLine };
}
