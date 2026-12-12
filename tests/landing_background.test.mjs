import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../docs/about.html", import.meta.url), "utf8");
const style = page.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i)?.[1];

test("dark landing theme uses a solid dark charcoal page background", () => {
  assert.ok(style, "landing page must include its theme styles");
  const darkTheme = style.match(/\.th-dark\{([^}]+)\}/)?.[1] || "";
  assert.match(darkTheme, /--bg:#202428/);
  assert.match(darkTheme, /--bg2:#272E35/);
  assert.match(darkTheme, /--card:#3D4854/);
  assert.match(darkTheme, /--card-solid:#3D4854/);
  assert.ok(darkTheme.includes("--line:rgba(255,255,255,0.14)"));
  assert.ok(darkTheme.includes("--line-strong:rgba(255,255,255,0.23)"));
  assert.ok(darkTheme.includes("--glass:rgba(32,36,40,0.94)"));
  assert.match(darkTheme, /--glow:0/);
  assert.match(style, /body\{margin:0;background:#202428\}/);
  assert.ok(style.includes('.th-dark [style*="background: var(--card)"]{box-shadow:'));
  assert.ok(style.includes('.th-dark [style*="background: var(--card-solid)"]{box-shadow:'));
  assert.equal((page.match(/<section id="problem"[^>]*background: var\(--bg\)/g) || []).length, 2,
    "English and Bangla problem sections must use the solid page background");
});

test("large landing-page panels use solid charcoal surfaces instead of blue gradients", () => {
  assert.equal((page.match(/data-picture-slot="contain" style="[^"]*background: var\(--card-solid\)/g) || []).length, 2,
    "English and Bangla video placeholders must use a solid charcoal card");
  assert.equal((page.match(/class="rv cta-panel" style="position: relative; overflow: hidden;[^"]*background: var\(--card-solid\)/g) || []).length, 2,
    "English and Bangla call-to-action panels must use a solid charcoal card");
  assert.ok(style.includes('.th-dark .landing-main .evidence-grid,.th-light .landing-main .evidence-grid{background:transparent!important'));
  assert.ok(style.includes('.th-dark .landing-main .cta-panel{background:linear-gradient'));

  assert.doesNotMatch(page, /background: radial-gradient\(130% 80% at 50% 0%/);
  assert.doesNotMatch(page, /background: radial-gradient\(120% 120% at 0% 0%/);
  assert.doesNotMatch(page, /background: radial-gradient\(120% 120% at 100% 0%/);
});

test("brand accent gradients remain available on buttons and small UI elements", () => {
  assert.match(page, /background: linear-gradient\(135deg, #08308B 0%, #2456E0 55%, #6F7BFF 100%\)/);
});
