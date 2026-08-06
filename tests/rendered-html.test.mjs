import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

test("contains CivicAir production content and no starter preview", async () => {
  const [page, layout] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(layout, /CivicAir UK — Community odour reporting/);
  assert.match(page, /UK community odour map/);
  assert.match(page, /Report an unpleasant smell/);
  assert.match(page, /Your postcode is not retained/);
  assert.match(page, /privacy-grouped community reports/);
  assert.doesNotMatch(`${layout}\n${page}`, /codex-preview|Your site is taking shape/i);
});

test("produces the Cloudflare worker build", async () => {
  await access(new URL("../dist/server/index.js", import.meta.url));
  await access(new URL("../dist/client/.vite/manifest.json", import.meta.url));
  await access(new URL("../dist/.openai/hosting.json", import.meta.url));
});
