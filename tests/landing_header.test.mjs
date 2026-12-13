import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {JSDOM} from "../docs/node_modules/jsdom/lib/api.js";

test("landing header hides on downward scroll, reveals on upward scroll and at the top", () => {
  const dom = new JSDOM(readFileSync(new URL("../docs/about.html", import.meta.url), "utf8"), {runScripts:"outside-only"});
  const {window} = dom;
  try {
    window.eval(readFileSync(new URL("../docs/about-static/landing.js", import.meta.url), "utf8"));
    for (const [position, hidden] of [[120,true],[90,false],[150,true],[0,false]]) {
      window.scrollY = position;
      window.dispatchEvent(new window.Event("scroll"));
      assert.equal(window.document.querySelector("header").classList.contains("is-hidden"), hidden);
    }
  } finally {
    window.close();
  }
});
