import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const page = readFileSync(new URL("../docs/about.html", import.meta.url), "utf8");
const componentScript = page.match(/<script type="text\/x-dc"[^>]*>([\\s\\S]*?)<\\/script>/)?.[1];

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
  vm.runInNewContext(componentScript + "\\nglobalThis.Component = Component;", sandbox);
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
