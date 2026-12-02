const cache = new Map();
const TTL = 60_000;

export function cachedMobileArticles(key, load) {
  const now = Date.now();
  const previous = cache.get(key);
  if (previous && previous.expires > now) return previous.value;
  const value = Promise.resolve().then(load);
  const entry = { value, expires: now + TTL };
  cache.set(key, entry);
  value.catch(() => {
    if (cache.get(key) === entry) cache.delete(key);
  });
  // Bound the cache even when readers request many distinct article slugs.
  if (cache.size > 256) cache.delete(cache.keys().next().value);
  return value;
}

export function invalidateMobileArticleCache() {
  cache.clear();
}
