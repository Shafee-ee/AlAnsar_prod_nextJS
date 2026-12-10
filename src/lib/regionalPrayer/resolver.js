import { isGregorianDate } from "./gregorianDate.js";
import { jakim } from "./jakim.js";
import { muis } from "./muis.js";

const PROVIDERS = [muis, jakim];
const REFRESH_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 15 * 60 * 1000;

export function createRegionalPrayerResolver({ cache, now = Date.now, onError = console.warn }) {
  const pending = new Map();

  async function safeCache(operation) {
    try { return await operation(); }
    catch (error) { onError("Regional prayer cache unavailable:", error); }
  }

  async function loadYear(provider, year, key, zone) {
    const retryAt = (delay) => {
      const current = now();
      const deadline = provider.refreshDeadline?.(year);
      return deadline > current ? Math.min(current + delay, deadline) : current + delay;
    };
    const entry = await safeCache(() => cache.read(key));
    const cached = entry?.days || {};
    if (entry?.retryAfter > now()) return cached;

    let days;
    try {
      days = await provider.fetchYear(year, zone);
    } catch (error) {
      onError(`Could not refresh ${provider.id} prayer times:`, error);
      await safeCache(() => cache.merge(key, { retryAfter: retryAt(RETRY_MS) }));
      return cached;
    }

    // Keep previously validated dates if a later official response omits them.
    await safeCache(() => cache.merge(key, {
      ...(Object.keys(days).length ? { days } : {}),
      retryAfter: retryAt(REFRESH_MS),
    }));
    return { ...cached, ...days };
  }

  return async function resolveRegionalPrayerTimes(countryCode, date, location = {}) {
    const provider = PROVIDERS.find((entry) => entry.countryCode === countryCode);
    if (!provider || !isGregorianDate(date)) return null;
    const year = Number(date.slice(0, 4));
    // Today and tomorrow can cross into next year. Avoid unbounded cache
    // creation from arbitrary future date requests to the public endpoint.
    if (year < provider.firstYear || year > new Date(now()).getUTCFullYear() + 1) return null;
    const zone = provider.resolveZone?.(location, date);
    if (provider.resolveZone && !zone) return null;
    const key = zone ? `${provider.id}-${zone}-${year}` : `${provider.id}-${year}`;
    if (!pending.has(key)) {
      pending.set(key, loadYear(provider, year, key, zone).finally(() => pending.delete(key)));
    }
    const days = await pending.get(key);
    return days[date] ? {
      date, source: provider.id, timeZone: provider.timeZone, timings: days[date],
      ...(zone ? { zone } : {}),
    } : null;
  };
}

export function regionalPrayerCache(db) {
  const collection = db.collection("regional_prayer_cache");
  return {
    async read(key) { return (await collection.doc(key).get()).data(); },
    merge(key, changes) { return collection.doc(key).set(changes, { merge: true }); },
  };
}
