import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { articleCategories } from "../src/lib/articleCategories.js";
import { FEATURED_LIMIT, carouselOrder, libraryOrder, safeImageUrl } from "../src/lib/mobileArticleData.js";
import { articleCarouselHref, articleDetailHref, articleLibraryHref, articleScrollKey } from "../src/app/app/features/articles/articleNavigation.js";

const date = (day) => new Date(Date.UTC(2026, 0, day));
const fixture = (id, day, category = "Fiqh") => ({
  id, slug: id, category, status: "published", isFeatured: true, createdAt: date(day).toISOString(),
});

test("featured uses publication date with legacy fallback and keeps a seven-item rotation", () => {
  const old = Array.from({ length: 8 }, (_, index) => fixture(`item-${index + 1}`, index + 1));
  const candidate = { ...fixture("new", 1), publishedAt: date(12).toISOString() };
  const draft = { ...fixture("draft", 13), status: "draft" };
  const unfeatured = { ...fixture("ordinary", 14), isFeatured: false };
  const hadees = { ...fixture("hadees", 15, "Hadith") };
  const featured = (rows) => carouselOrder(rows, "home-featured").slice(0, FEATURED_LIMIT);
  assert.deepEqual(featured([...old, draft, unfeatured, hadees]).map(({ id }) => id),
    ["item-8", "item-7", "item-6", "item-5", "item-4", "item-3", "item-2"]);
  assert.deepEqual(featured([...old, candidate, draft, unfeatured, hadees]).map(({ id }) => id),
    ["new", "item-8", "item-7", "item-6", "item-5", "item-4", "item-3"]);
  assert.deepEqual(featured([draft, unfeatured, hadees]), []);
});

test("mobile library shares published topic labels, interleaves All and prioritizes title prefixes", () => {
  const articles = [
    { ...fixture("h1", 4, "Hadith"), title: "A guide to prayer" },
    { ...fixture("h2", 3, "Hadith"), title: "Prayer and intention" },
    { ...fixture("f1", 2), title: "Prayer times" },
  ];
  assert.equal(articleCategories("kn").find(({ value }) => value === "Fiqh").label, "ಕರ್ಮ ಶಾಸ್ತ್ರ");
  assert.deepEqual(libraryOrder(articles, "All").map(({ id }) => id), ["h1", "f1", "h2"]);
  assert.deepEqual(libraryOrder(articles, "Fiqh").map(({ id }) => id), ["f1"]);
  assert.deepEqual(libraryOrder(articles, "All", "prayer").map(({ id }) => id), ["h2", "f1", "h1"]);
});

test("detail links preserve the library view across language changes", () => {
  const query = new URLSearchParams({ featured: "latest", category: "Hajj / Umrah", page: "2", search: "makkah", lang: "en" });
  const href = articleDetailHref("new story", query);
  assert.equal(articleCarouselHref("hadees story", "Hadith"), "/app/articles?featured=hadees+story&category=Hadith");
  assert.equal(articleCarouselHref(null, "Hadith"), "/app/articles?category=Hadith");
  assert.equal(href, "/app/articles/new%20story?featured=latest&category=Hajj+%2F+Umrah&page=2&search=makkah");
  assert.equal(articleLibraryHref(query), `/app/articles?${href.split("?")[1]}`);
  const key = articleScrollKey(query);
  query.set("lang", "kn");
  assert.equal(articleScrollKey(query), key);
  assert.equal(safeImageUrl("javascript:alert(1)"), null);
  assert.equal(safeImageUrl("/\\outside.example"), null);
  assert.equal(safeImageUrl("https://example.com/known.png"), "https://example.com/known.png");
});

test("mobile carousels exclude overlap, backfill translations and reflect publication without affecting the library", async (t) => {
  const storage = new Map(Array.from({ length: 8 }, (_, i) => {
    const data = fixture(`item-${i + 1}`, i + 1);
    return [data.id, data];
  }));
  storage.set("new", { ...fixture("new", 1), status: "draft" });
  for (let i = 1; i <= 8; i++) {
    storage.set(`hadees-${i}`, { ...fixture(`hadees-${i}`, 20 + i, "Hadith"), isFeatured: i === 8, coverImage: "/cover.webp" });
  }
  storage.set("new-hadees", { ...fixture("new-hadees", 1, "Hadith"), status: "draft", isFeatured: false });
  const translationReads = [];
  const reads = [];
  const notificationEvents = [];
  const makeDoc = (id, data) => ({ id, exists: Boolean(data), data: () => data });
  function query(filters = [], limit) {
    return {
      where: (key, _, value) => query([...filters, [key, value]], limit),
      select: () => query(filters, limit),
      limit: (value) => query(filters, value),
      get: async () => {
        reads.push({ filters, limit });
        const items = [...storage.values()].filter((row) => filters.every(([k, v]) => row[k] === v));
        const docs = items.slice(0, limit).map((row) => makeDoc(row.id, row));
        return { docs, empty: docs.length === 0 };
      },
      doc: (id) => ({ id, collection: () => {
        const ref = { doc: (lang) => ({ id: lang, article: id, parent: ref }) };
        return ref;
      } }),
    };
  }
  const DB = {
    collection(name) {
      if (name === "users") return { doc: (uid) => ({ get: async () => makeDoc(uid, {
        status: "active",
        role: uid === "fixture-user" ? "user" : "admin",
      }) }) };
      if (name === "admins") return { doc: () => ({ get: async () => makeDoc("fixture-admin") }) };
      return query();
    },
    async getAll(...refs) {
      refs.pop();
      translationReads.push(...refs.map(({ article, id }) => [article, id]));
      return refs.map(({ article, id }) => makeDoc(id, id === "en" && article === "item-8" ? { title: "Hidden", visibility: false } :
        {
          title: `${id} ${article}`,
          excerpt: article === "hadees-8" ? "" : "Summary",
          content: article === "hadees-8" ? "<p>A hadith &amp; its explanation.</p>" : "Full article.",
          author: article === "item-7" ? " Unknown " : "Author",
        }));
    },
    async runTransaction(callback) {
      return callback({
        get: async ({ id }) => makeDoc(id, storage.get(id)),
        update: ({ id }, updates) => storage.set(id, { ...storage.get(id), ...updates }),
        create: (ref, data) => notificationEvents.push({ id: ref.id, ...data }),
      });
    },
  };
  const key = Symbol.for("mobile-article-test-db");
  globalThis[key] = DB;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/firebaseAdmin") return {
        url: 'data:text/javascript,export const adminDB=globalThis[Symbol.for("mobile-article-test-db")]',
        shortCircuit: true,
      };
      if (specifier === "firebase-admin/auth") return {
        url: 'data:text/javascript,export const getAuth=()=>({verifyIdToken:async (uid)=>({uid,auth_time:1,email_verified:uid!=="fixture-unverified-admin"})})', shortCircuit: true,
      };
      if (specifier === "@/lib/authorization") return next(new URL("../src/lib/authorization.js?mobile-article-fixture", import.meta.url).href, context);
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      if (specifier === "next/server") return next("next/server.js", context);
      return next(specifier, context);
    },
  });
  t.after(() => { hooks.deregister(); delete globalThis[key]; });

  const mobile = await import("../src/app/api/articles/mobile/route.js");
  const publishing = await import("../src/app/api/articles/update-status/route.js");
  async function get(params) {
    const response = await mobile.GET(new Request(`http://example.test/api/articles/mobile?${params}`));
    assert.equal(response.status, 200);
    return response.json();
  }

  const first = await get("scope=home-featured&lang=en");
  assert.equal(first.articles.length, 7);
  assert.equal(first.articles[0].title, "kn item-8");
  assert.equal(first.articles[0].language, "kn");
  assert.ok(!first.articles[0].content);
  assert.equal(first.articles[0].author, "Author");
  assert.ok(!Object.hasOwn(first.articles[1], "author"));
  assert.equal(first.articles.at(-1).id, "item-2");
  assert.equal(reads[0].limit, undefined);
  assert.deepEqual(reads[0].filters, [["status", "published"], ["isFeatured", true]]);
  assert.equal(translationReads.length, 8);
  await get("scope=home-featured&lang=en");
  assert.equal(reads.length, 2, "recheck publication even when another request recently read the carousel");
  const hadees = await get("scope=hadees&lang=kn");
  assert.equal(hadees.articles.length, 7);
  assert.ok(hadees.articles.every(({ category, status }) => category === "Hadith" && status === "published"));
  assert.equal(hadees.articles[0].title, "kn hadees-8");
  assert.equal(hadees.articles[0].coverImage, "/cover.webp");
  assert.equal(hadees.articles[0].excerpt, "A hadith & its explanation.");
  assert.ok(!Object.hasOwn(hadees.articles[0], "content"));
  assert.equal(hadees.articles.at(-1).id, "hadees-2");
  assert.ok(hadees.articles.some(({ isFeatured }) => !isFeatured));
  assert.ok(first.articles.every(({ category }) => category !== "Hadith"));
  assert.equal((await get("scope=featured&lang=en")).articles[0].id, "hadees-8");
  const summary = await get("scope=summary&slug=hadees-7&lang=en");
  assert.equal(summary.article.title, "en hadees-7");
  assert.equal(summary.article.isFeatured, false);

  for (const actor of ["fixture-unverified-admin", "fixture-user"]) {
    const denied = await publishing.POST(new Request("http://example.test/publish", {
      method: "POST",
      headers: { Authorization: `Bearer ${actor}` },
      body: JSON.stringify({ articleId: "new", status: "published" }),
    }));
    assert.equal(denied.status, 403, `${actor} must not publish articles`);
    assert.equal(storage.get("new").status, "draft", `${actor} must not change publication state`);
  }

  const response = await publishing.POST(new Request("http://example.test/publish", {
    method: "POST", headers: { Authorization: "Bearer fixture-admin" }, body: JSON.stringify({ articleId: "new", status: "published" }),
  }));
  assert.equal(response.status, 200);
  assert.ok(storage.get("new").publishedAt instanceof Date);
  assert.equal(notificationEvents.length, 1);
  assert.equal(notificationEvents[0].type, "content.article-published");
  const second = await get("scope=home-featured&lang=en");
  assert.equal(second.articles[0].id, "new");
  assert.equal(second.articles.at(-1).id, "item-3");
  assert.ok(reads.at(-1).filters.some(([k, v]) => k === "isFeatured" && v === true));
  const publishHadees = await publishing.POST(new Request("http://example.test/publish", {
    method: "POST", headers: { Authorization: "Bearer fixture-admin" }, body: JSON.stringify({ articleId: "new-hadees", status: "published" }),
  }));
  assert.equal(publishHadees.status, 200);
  assert.equal(notificationEvents.length, 2);
  const refreshed = (await get("scope=hadees&lang=kn")).articles;
  assert.equal(refreshed.length, 7);
  assert.equal(refreshed[0].id, "new-hadees");
  assert.equal(refreshed.at(-1).id, "hadees-3");
  const hadeesLibrary = await get("category=Hadith&search=hadees-7&lang=en");
  assert.deepEqual(hadeesLibrary.articles.map(({ id }) => id), ["hadees-7"]);
  const library = await get("category=Fiqh&lang=en");
  assert.equal(library.articles.length, 9);
  assert.ok(library.articles.some(({ id }) => id === "item-2"));
  const detail = await get("slug=new-hadees&lang=kn");
  assert.equal(detail.article.content, "Full article.");
  assert.equal(detail.article.language, "kn");
  const missing = await mobile.GET(new Request("http://example.test/api/articles/mobile?slug=missing"));
  assert.equal(missing.status, 404);
});
