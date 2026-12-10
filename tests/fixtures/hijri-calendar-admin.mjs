import assert from "node:assert/strict";

export function fixtureStore() {
  const records = new Map();
  let id = 0;
  let queue = Promise.resolve();
  function collection(path, filter = (rows) => rows) {
    return {
      path, filter,
      get: async () => lookupCollection(collection(path, filter)),
      doc: (key = `audit-${++id}`) => ({
        id: key, path: `${path}/${key}`, collection: (name) => collection(`${path}/${key}/${name}`),
        get: async () => lookup({ id: key, path: `${path}/${key}` }),
      }),
      where: (field, operator, value) => {
        assert.equal(field, "coverage.radiusKm");
        assert.equal(operator, ">");
        return collection(path, (rows) => filter(rows).filter((doc) => doc.data().coverage?.radiusKm > value));
      },
      orderBy: (name) => collection(path, (rows) => rows.sort((a, b) => b.data()[name] - a.data()[name] || b.id.localeCompare(a.id))),
      limit: (count) => ({
        ...collection(path, (rows) => filter(rows).slice(0, count)),
        startAfter: (cursor) => collection(path, (rows) => {
          const sorted = filter(rows);
          return sorted.slice(sorted.findIndex((row) => row.id === cursor.id) + 1).slice(0, count);
        }),
      }),
    };
  }
  function lookup(ref) {
    const data = records.get(ref.path);
    return { id: ref.id, ref, exists: data !== undefined, data: () => structuredClone(data) };
  }
  function lookupCollection(ref) {
    const prefix = `${ref.path}/`;
    const docs = ref.filter([...records.keys()].filter((path) => path.startsWith(prefix))
      .map((path) => path.slice(prefix.length)).filter((key) => !key.includes("/"))
      .map((key) => lookup(ref.doc(key))));
    return { docs, size: docs.length };
  }
  return {
    collection,
    runTransaction(operation) {
      const pending = queue.then(async () => {
        const writes = [];
        const result = await operation({
          get(ref) {
            assert.equal(writes.length, 0, "Firestore requires every read before any write");
            if (ref.id) return lookup(ref);
            return lookupCollection(ref);
          },
          create(ref, data) {
            assert.ok(!records.has(ref.path), `${ref.path} already exists`);
            writes.push(() => records.set(ref.path, data));
          },
          set: (ref, data) => writes.push(() => records.set(ref.path, data)),
          update: (ref, data) => writes.push(() => records.set(ref.path, { ...records.get(ref.path), ...data })),
          delete: (ref) => writes.push(() => records.delete(ref.path)),
        });
        writes.forEach((write) => write());
        return result;
      });
      queue = pending.catch(() => {});
      return pending;
    },
  };
}

export const calendarId = "fixture-authority";
export const configuration = {
  action: "configure", calendarId, revision: 0, authorityName: "Fixture Authority",
  timeZone: "Etc/UTC", rollover: { kind: "fixed", time: "00:00" },
  anchor: { hijriYear: 1448, hijriMonth: 12, civilDate: "2024-02-01", source: "Isolated fixture" },
  reason: "Verified fixture starting date",
};
