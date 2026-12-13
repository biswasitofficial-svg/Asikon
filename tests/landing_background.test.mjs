import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const page=readFileSync(new URL("../docs/about.html",import.meta.url),"utf8"),style=page.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i)?.[1]||"";
test("the original layout uses the approved matte charcoal and white palettes",()=>{
 assert.match(style,/\.th-dark\{--bg:#202428;--bg2:#272E35;--card:#3D4854;--card-solid:#3D4854/);
 assert.match(style,/\.th-light\{--bg:#FFFFFF;--bg2:#F4F6FC;--card:#FFFFFF/);
 assert.match(style,/--accent:#8EA8FF/);assert.match(style,/--accent:#1F45D6/);
});
test("section hierarchy, box-arrow flow and motion accessibility are maintained",()=>{
 assert.match(style,/main\[lang\]>section:not\(:first-of-type\)\{border-top:1px solid var\(--line\)/);
 assert.match(style,/\.research-flow-row\{display:flex/);assert.match(style,/\.flow-arrow\{flex:0 0 18px/);
 assert.match(style,/@media\(prefers-reduced-motion:reduce\)/);assert.match(style,/\.landing-footer/);
});
