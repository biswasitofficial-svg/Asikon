import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const page = readFileSync(new URL("../docs/about.html", import.meta.url), "utf8");
const componentScript = page.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)?.[1];

assert.ok(componentScript, "landing page must contain its DC component");

function createLandingComponent() {
  class DCLogic {
    constructor(props) {
      this.props = props;
      this.state = {};
    }
    setState(update) {
      this.state = { ...this.state, ...update };
    }
  }

  const sandbox = {
    DCLogic,
    window: { scrollY: 0 },
  };
  vm.runInNewContext(componentScript + "\nglobalThis.Component = Component;", sandbox);
  return { component: new sandbox.Component({}), window: sandbox.window };
}

test("landing header hides while scrolling down", () => {
  const { component, window } = createLandingComponent();
  window.scrollY = 120;
  component.onScroll({ target: { scrollTop: 120 } });
  assert.equal(component.state.headerHidden, true);
});

test("landing header reappears while scrolling up", () => {
  const { component, window } = createLandingComponent();
  window.scrollY = 120;
  component.onScroll({ target: { scrollTop: 120 } });
  assert.equal(component.state.headerHidden, true);

  window.scrollY = 90;
  component.onScroll({ target: { scrollTop: 90 } });
  assert.equal(component.state.headerHidden, false);
});

test("landing header stays visible at the top of the page", () => {
  const { component, window } = createLandingComponent();
  window.scrollY = 120;
  component.onScroll({ target: { scrollTop: 120 } });
  window.scrollY = 0;
  component.onScroll({ target: { scrollTop: 0 } });
  assert.equal(component.state.headerHidden, false);
});

test("English and Bangla hero thesis titles use three mobile lines without truncating the text", () => {
  assert.match(page, /class="rv hero-title"[^>]*>Academic risk prediction<br class="mobile-title-break">and personalised feedback through<br class="mobile-title-break">conversational knowledge tracing<\/h1>/);
  assert.match(page, /class="rv hero-title"[^>]*>কথোপকথনভিত্তিক নলেজ ট্রেসিংয়ের<br class="mobile-title-break">মাধ্যমে একাডেমিক ঝুঁকি পূর্বাভাস<br class="mobile-title-break">ও ব্যক্তিগত ফিডব্যাক<\/h1>/);
  assert.equal((page.match(/class="mobile-title-break"/g) || []).length, 4);
  assert.match(page, /\.mobile-title-break\{display:none\}/);
  assert.match(page, /@media\(max-width:600px\)\{\.hero-title\{font-size:clamp\(18px,5vw,22px\)!important/);
  assert.match(page, /width:calc\(100% \+ 8px\);margin-inline:-4px/);
  assert.match(page, /\.mobile-title-break\{display:inline\}/);
});

test("hero intro copy is left-aligned and does not force hyphenated word breaks", () => {
  assert.equal((page.match(/class="rv hero-intro"/g) || []).length, 2);
  assert.match(page, /\.hero-title\{max-width:100%;text-align:center;text-wrap:balance\}/);\n  assert.match(page, /\.hero-intro\{text-align:center;text-align-last:center;hyphens:none;overflow-wrap:normal\}/);
  assert.doesNotMatch(page, /text-align: justify; text-align-last: center; hyphens: (?:auto|manual); position: relative; font-size: 17px; color: var\(--ink2\)/);
});
