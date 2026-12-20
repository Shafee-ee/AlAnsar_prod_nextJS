const SKY_EVENT_STATES = Object.freeze({
  Fajr: "fajr",
  Sunrise: "sunrise",
  Dhuhr: "dhuhr",
  Asr: "asr",
  Maghrib: "maghrib",
  Isha: "isha",
});

function eventsFor(record) {
  if (!record?.occurrenceEpochs) return [];
  return Object.entries(SKY_EVENT_STATES)
    .map(([name, state]) => ({ at: record.occurrenceEpochs[name], state }))
    .filter(({ at }) => Number.isFinite(at));
}

/** Resolve a symbolic sky state from the effective, location-zoned timing records. */
export function resolveCelestialPrayerSky({ now, yesterday, today, tomorrow }) {
  if (!Number.isFinite(now) || !today?.occurrenceEpochs) return null;
  const events = [...eventsFor(yesterday), ...eventsFor(today), ...eventsFor(tomorrow)]
    .filter(({ at }) => at <= now)
    .sort((left, right) => right.at - left.at);
  if (events.length) return events[0].state;

  // When yesterday's record is unavailable, the interval before today's known Fajr
  // is still a night sky. This is visual state only; no missing prayer time is inferred.
  const todayFajr = today?.occurrenceEpochs?.Fajr;
  return Number.isFinite(todayFajr) && now < todayFajr ? "isha" : null;
}
