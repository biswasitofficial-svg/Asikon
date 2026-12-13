import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

test("landing page uses solid charcoal surfaces and a light theme", () => {
  const css = readFileSync(new URL("../docs/about-static/landing.css", import.meta.url), "utf8");
  assert.match(css, /--page:#121417/);
  assert.match(css, /--band:#1a1d21/);
  assert.match(css, /--card:#24282e/);
  assert.match(css, /data-theme="light"/);
  assert.match(css, /background:var\(--page\)/);
});
