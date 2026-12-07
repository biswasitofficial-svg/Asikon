import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROUTES } from "../docs/src/core.js";
const html = readFileSync(
  new URL("../docs/index.html", import.meta.url),
  "utf8",
);
const app = readFileSync(
  new URL("../docs/src/main.js", import.meta.url),
  "utf8",
);
const api = readFileSync(
  new URL("../docs/api/ai-chat.js", import.meta.url),
  "utf8",
);
assert.match(html, /id="app-root"/);
assert.match(html, /src="\/phase1.js/);
assert.deepEqual(ROUTES, ["home", "learn", "chat", "insight", "profile"]);
for (const name of ["home", "learn", "chat", "insight", "profile"])
  assert.match(app, new RegExp("function " + name + "\\("));
assert.match(app, /function checkinView\(/);
assert.match(app, /data-form="ai"/);
assert.match(api, /authenticate\(req\)/);
assert.match(api, /process\.env\.OPENAI_API_KEY/);
assert.doesNotMatch(api, /sk-[A-Za-z0-9]{20,}/);
console.log(
  "Phase 1 five-tab navigation and authenticated AI endpoint checks passed.",
);
