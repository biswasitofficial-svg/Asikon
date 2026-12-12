import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const page = readFileSync(new URL("../docs/about.html", import.meta.url), "utf8");
const componentScript = page.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)?.[1];
const style = page.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i)?.[1] || "";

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
  assert.match(page, /@media\(max-width:600px\)\{\.hero-title\{font-size:clamp\(18px,5\.6vw,24px\)!important/);
  assert.match(page, /width:calc\(100% \+ 8px\);margin-inline:-4px/);
  assert.match(page, /\.mobile-title-break\{display:inline\}/);
});

test("hero title and intro are centered without forced hyphenated word breaks", () => {
  assert.equal((page.match(/class="rv hero-intro"/g) || []).length, 2);
  assert.match(page, /\.hero-title\{max-width:100%;text-align:center;text-wrap:balance\}/);
  assert.match(page, /\.hero-intro\{text-align:center;text-align-last:center;hyphens:none;overflow-wrap:normal\}/);
  assert.doesNotMatch(page, /text-align: justify; text-align-last: center; hyphens: (?:auto|manual); position: relative; font-size: 17px; color: var\(--ink2\)/);
});

test("tablet and desktop landing layouts expand and switch repeated cards to grids", () => {
  assert.equal((page.match(/class="landing-main"/g) || []).length, 2);
  assert.equal((page.match(/class="problem-cards"/g) || []).length, 2);
  assert.equal((page.match(/class="audience-cards"/g) || []).length, 2);
  assert.equal((page.match(/class="study-parts-grid"/g) || []).length, 2);
  assert.match(page, /\.landing-main\{width:100%;max-width:1080px!important/);
  assert.match(page, /@media\(min-width:700px\) and \(max-width:1099px\)/);
  assert.match(page, /\.problem-cards,\.audience-cards\{display:grid!important;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(page, /\.study-parts-grid>div\{display:grid!important;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(page, /\.study-parts-grid\+div\{display:none!important\}/);
  assert.match(page, /@media\(min-width:1100px\)/);
});

test("landing copy reports completed OULAD and CoMTA results without claiming unfinished validation", () => {
  assert.match(page, /What we <span[^>]*>have tested<\/span>/);
  assert.match(page, /Fixed BKT was evaluated on 151 usable CoMTA dialogues \(624 turns\); pooled ROC-AUC: 0\.615/);
  assert.match(page, /Six model\/window combinations were evaluated on 5,457 held-out OULAD enrolments\. Best ROC-AUC: 0\.684/);
  assert.match(page, /no completed teacher ratings are recorded yet/);
  assert.match(page, /Prospective student validation and real automated-call results are not claimed/);
  assert.match(page, /OULAD ও CoMTA-তে অফলাইন মূল্যায়ন সম্পন্ন/);
  assert.match(page, /CoMTA-এর ১৫১টি ব্যবহারযোগ্য সংলাপের ৬২৪টি টার্নে Fixed BKT মূল্যায়িত/);
  assert.match(page, /OULAD-এর ৫,৪৫৭টি held-out enrolment-এ ১৪ ও ২৮ দিনের ছয়টি model\/window combination মূল্যায়িত/);
  assert.match(page, /এখনো কোনো সম্পন্ন teacher rating নেই/);
  assert.doesNotMatch(page, /what we hope to show|What we expect to hand over|will deliver|চাইলে যা হাতে আসবে বলে আশা করছি/i);
  assert.doesNotMatch(page, /voice call already work|ভয়েস কল এখনই কাজ করছে/i);
});


test("English and Bangla hero sections share a responsive copy, preview and action layout", () => {
  assert.equal((page.match(/class="landing-hero"/g) || []).length, 2);
  assert.equal((page.match(/class="hero-copy"/g) || []).length, 2);
  assert.equal((page.match(/class="hero-preview"/g) || []).length, 2);
  assert.equal((page.match(/class="hero-actions"/g) || []).length, 2);
  assert.equal((page.match(/class="rv hero-tagline"/g) || []).length, 2);
  assert.equal((page.match(/class="hero-authors strip"/g) || []).length, 2);
  assert.equal((page.match(/class="hero-affiliation"/g) || []).length, 2);
  assert.ok(style.includes("@media(min-width:900px)"));
  assert.ok(style.includes('grid-template-areas:"copy preview" "actions preview"'));
  assert.ok(style.includes(".hero-copy .hero-title{text-align:left!important"));
  assert.ok(style.includes(".hero-actions a:first-child{background:linear-gradient"));
});

test("research, process, evidence and proof sections use responsive card grids", () => {
  for (const className of ["process-steps", "feature-grid", "research-questions", "evidence-grid", "proof-grid", "download-layout", "team-list", "faq-list", "cta-panel"]) {
    assert.equal((page.match(new RegExp('class="[^"]*' + className + '[^"]*"','g')) || []).length, 2, className + " must exist in both languages");
  }
  assert.ok(style.includes("@media(min-width:700px)"));
  assert.ok(style.includes("grid-template-columns:repeat(2,minmax(0,1fr))"));
  assert.ok(style.includes("@media(min-width:1100px)"));
  assert.ok(style.includes("grid-template-columns:repeat(4,minmax(0,1fr))"));
});

test("landing cards retain both themes, visible keyboard focus and reduced-motion support", () => {
  assert.ok(style.includes('.th-dark .landing-main [style*="background: var(--card)"]'));
  assert.ok(style.includes(".th-light .cta-panel"));
  assert.ok(style.includes(".landing-main a:focus-visible"));
  assert.ok(style.includes("prefers-reduced-motion"));
});
