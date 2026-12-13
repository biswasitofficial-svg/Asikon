import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const page=readFileSync(new URL("../docs/landing-page/index.html",import.meta.url),"utf8"),style=page.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i)?.[1]||"";
test("dark mode uses a deep matte palette with Asikon's original brand blue",()=>{
 assert.match(style,/\.th-dark\{color-scheme:dark;--bg:#0B1020;--bg2:#111A2B;--card:#172338;--card-solid:#172338/);
 assert.match(style,/--ink:#F8FAFC;--ink2:#E2E8F0;--body:#CBD5E1;--muted:#A8B3C4/);
 assert.match(style,/--accent:#1F45D6;--accent2:#1F45D6/);
 assert.match(style,/--brand-blue:#1F45D6/);
 assert.doesNotMatch(style,/--accent:#8EA8FF|--accent2:#B4C4FF/);
});
test("the white theme is retained and dark-theme text is kept high contrast",()=>{
 assert.match(style,/\.th-light\{color-scheme:light;--bg:#FFFFFF;--bg2:#F4F6FC;--card:#FFFFFF/);
 assert.match(style,/\.th-dark main\[lang\] h2 \[style\*="color: var\(--accent2\)"\]\{[\s\S]*?color:var\(--ink\)!important/);
 assert.match(style,/\.th-dark main\[lang\] a\[style\*="color: var\(--accent\)"\]/);
 assert.match(style,/\.th-dark \.tab-strip a\[aria-current\][\s\S]*?background:var\(--brand-blue\)!important/);
 assert.match(style,/\.th-dark \.flow-arrow[\s\S]*?background:var\(--brand-blue\)[\s\S]*?color:#fff!important/);
});
test("blue UI accents use the solid brand blue, not pale-blue gradients",()=>{
 assert.match(page,/background:var\(--brand-blue\)/);
 assert.doesNotMatch(page,/#8EA8FF|#B4C4FF|#B9C6FF|#8E9BFF|#6F7BFF|#2456E0|#08308B/);
 assert.match(style,/\.th-dark main\[lang\] \[style\*="background: var\(--card\)"\]/);
});
test("section hierarchy, box-arrow flow and motion accessibility are maintained",()=>{
 assert.match(style,/main\[lang\]>section:not\(:first-of-type\)\{border-top:1px solid var\(--line\)/);
 assert.match(style,/\.research-flow-row\{display:flex/);assert.match(style,/\.flow-arrow\{flex:0 0 18px/);
 assert.match(style,/@media\(prefers-reduced-motion:reduce\)/);assert.match(style,/\.landing-footer/);
});
