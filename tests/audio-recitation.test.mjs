import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { canonicalSurahName } from "../src/lib/quranSurahMetadata.js";

function resolveLibAlias(specifier, context, next) {
  if (specifier.startsWith("@/lib/")) return { url: new URL(`../../../../lib/${specifier.slice(6)}.js`, context.parentURL).href, shortCircuit: true };
  return next(specifier, context);
}

test("recitation route resolves validated Surahs through the current MP3Quran API", async (t) => {
  const requested = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requested.push({ url: String(url), options });
    const surah = Number(String(url).match(/surahs\/(\d+)$/)?.[1]);
    return Response.json({ data: { files: { original: {
      url: `https://server8.mp3quran.net/afs/${String(surah).padStart(3, "0")}.mp3`, duration_ms: 52000,
    } } } });
  });
  const hooks = registerHooks({ resolve(specifier, context, next) {
    return resolveLibAlias(specifier, context, next);
  } });
  t.after(() => hooks.deregister());
  const { GET } = await import(`../src/app/api/audio/recitation/route.js?test=${Date.now()}`);

  for (const surah of [1, 2, 36, 114]) {
    const response = await GET(new Request(`https://local.test/api/audio/recitation?surah=${surah}`));
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.surah, surah);
    assert.equal(body.title, `Mishary Alafasy · ${canonicalSurahName(surah)}`);
    assert.equal(body.url, `https://server8.mp3quran.net/afs/${String(surah).padStart(3, "0")}.mp3`);
    assert.equal(body.durationMs, 52000);
    assert.equal(body.source, "https://www.mp3quran.net/");
    assert.equal(new URL(body.url).protocol, "https:");
    assert.equal(response.headers.get("cache-control"), "public, max-age=86400");
  }

  assert.equal(requested.length, 4);
  for (const item of requested) {
    assert.match(item.url, /\/v4\/recitations\/mishary-alafasy\/r1\/surahs\/\d+$/);
    assert.doesNotMatch(item.url, /locale=/);
    assert.equal(item.options.next.revalidate, 86400);
  }
});

test("recitation route rejects invalid Surahs, upstream failures, and untrusted stream hosts", async (t) => {
  const hooks = registerHooks({ resolve(specifier, context, next) {
    return resolveLibAlias(specifier, context, next);
  } });
  t.after(() => hooks.deregister());
  const { GET } = await import(`../src/app/api/audio/recitation/route.js?negative=${Date.now()}`);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls += 1;
    return calls === 1 ? new Response("unavailable", { status: 503 }) : Response.json({ data: { files: { original: { url: "https://evil.example/audio.mp3" } } } });
  });

  assert.equal((await GET(new Request("https://local.test/api/audio/recitation?surah=0"))).status, 400);
  assert.equal(calls, 0);
  assert.equal((await GET(new Request("https://local.test/api/audio/recitation?surah=1"))).status, 502);
  assert.equal((await GET(new Request("https://local.test/api/audio/recitation?surah=114"))).status, 502);
});
