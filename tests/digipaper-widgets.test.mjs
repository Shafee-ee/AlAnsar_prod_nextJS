import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

test("homepage skips unusable covers across batches, restricts reads to published editions and omits empty editions", async (t) => {
  const album = (type, count) => Array.from({ length: count }, (_, i) => {
    const row = {
      type, slug: `${type}-${i}`, title: type, publishDate: { toDate: () => new Date(Date.UTC(2026, 0, count - i)) },
      coverImageUrl: `https://firebasestorage.googleapis.com/${type}-${i}`,
    };
    return { id: row.slug, get: (field) => row[field], data: () => row };
  });
  const editions = { weekly: album("weekly", 9), monthly: album("monthly", 1), special: album("special", 1) };
  const cursors = [];
  function query(edition, offset = 0) {
    return {
      where(field, op, type) {
        assert.deepEqual([field, op], ["type", "=="]);
        return query(type);
      },
      orderBy(field, order) { assert.deepEqual([field, order], ["publishDate", "desc"]); return this; },
      select(...fields) { assert.ok(!fields.includes("pdfUrl")); return this; },
      limit(size) { assert.equal(size, 8); return this; },
      startAfter(doc) {
        cursors.push(doc.id);
        return query(edition, editions[edition].indexOf(doc) + 1);
      },
      async get() {
        const docs = editions[edition].slice(offset, offset + 8);
        return { docs, size: docs.length, empty: !docs.length };
      },
    };
  }

  globalThis.digiPaperTestDB = { collection(name) {
    assert.equal(name, "digipaper_issues");
    return { where(...args) {
      assert.deepEqual(args, ["status", "==", "published"]);
      return query();
    } };
  } };
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (specifier === "./firebaseAdmin") return {
      url: "data:text/javascript,export const adminDB = globalThis.digiPaperTestDB", shortCircuit: true,
    };
    if (["./mobileArticleData", "./digiPaperEditions"].includes(specifier)) return next(specifier + ".js", context);
    return next(specifier, context);
  } });
  t.after(() => { hooks.deregister(); delete globalThis.digiPaperTestDB; });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.method, "HEAD");
    if (url.pathname === "/weekly-0") return new Response(null, { status: 404 });
    const compatible = ["/weekly-7", "/weekly-8", "/monthly-0"].includes(url.pathname);
    return new Response(null, { headers: { "Content-Type": compatible ? "image/jpeg" : "image/tiff" } });
  });
  const { getLatestDigiPapers } = await import("../src/lib/digiPaper.js");
  const issues = await getLatestDigiPapers();
  assert.deepEqual(issues.map((issue) => issue.slug), ["weekly-7", "weekly-8", "monthly-0"]);
  assert.deepEqual(cursors, ["weekly-7"]);
});
