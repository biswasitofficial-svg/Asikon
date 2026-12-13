import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const page=readFileSync(new URL("../docs/about.html",import.meta.url),"utf8"),style=page.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i)?.[1]||"";
test("the approved matte charcoal and white palettes remain intact",()=>{
 assert.match(style,/--bg:#202428/);assert.match(style,/--bg2:#272E35/);assert.match(style,/--card:#3D4854/);assert.match(style,/--bg:#FFFFFF/);assert.match(style,/--accent:#1F45D6/);
 assert.match(style,/border-top:1px solid var\(--line\)!important/);
});
test("section hierarchy, responsive cards and motion accessibility are maintained",()=>{
 assert.match(style,/font-size:clamp\(23px,3\.1vw,34px\)!important/);assert.match(style,/\.source-grid,.prototype-grid,.consent-grid/);
 assert.match(style,/@media\(prefers-reduced-motion:reduce\)/);assert.match(style,/\.landing-footer/);
});
