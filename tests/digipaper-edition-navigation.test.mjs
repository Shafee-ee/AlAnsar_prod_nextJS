import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

test("homepage edition destinations select each collection and retain supported filters", async (t) => {
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/digiPaperEditions") {
        return next(new URL("../src/lib/digiPaperEditions.js", import.meta.url).href, context);
      }
      return next(specifier, context);
    },
  });
  t.after(() => hooks.deregister());

  const { archiveEditionHref } = await import("../src/app/app/features/digipaper/digiPaperCopy.js");
  const current = "type=special&year=2025&month=4&page=3&lang=kn";
  assert.equal(archiveEditionHref("weekly", current, "en"), "/app/digipaper?type=weekly&year=2025&month=4&lang=kn");
  assert.equal(archiveEditionHref("monthly", current, "en"), "/app/digipaper?type=monthly&year=2025&month=4&lang=kn");
  assert.equal(archiveEditionHref("special", current, "en"), "/app/digipaper?type=special&year=2025&lang=kn");
  assert.equal(archiveEditionHref("weekly", "", "en", 2024), "/app/digipaper?type=weekly&year=2024&lang=en");
  assert.equal(archiveEditionHref("weekly", "year=2023&month=6", "en", 2024), "/app/digipaper?type=weekly&year=2023&month=6&lang=en");
});
