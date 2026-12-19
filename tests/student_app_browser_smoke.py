"""Real Chromium smoke test for the built Asikon student application."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import subprocess
import threading

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "docs" / "dist"
if not (DIST / "index.html").is_file():
    raise SystemExit("Production build is missing. Run npm run build first.")


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(DIST)))
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
base = f"http://127.0.0.1:{server.server_port}/"
browser = None

try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=os.getenv("ASIKON_CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1)
        page_errors = []
        failed_local_requests = []
        page.on("pageerror", lambda error: page_errors.append(str(error)))
        page.on(
            "requestfailed",
            lambda request: failed_local_requests.append(request.url)
            if request.url.startswith(base)
            else None,
        )

        page.route(
            "**/api/config",
            lambda route: route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps({
                    "configured": True,
                    "supabaseUrl": "https://example-project.supabase.co",
                    "supabaseKey": "sb_publishable_browser_test_only",
                }),
            ),
        )
        page.goto(base, wait_until="domcontentloaded")
        expect(page.get_by_role("heading", name="Welcome back.")).to_be_visible(timeout=20000)
        expect(page.get_by_label("Email")).to_be_visible()
        expect(page.get_by_label("Password")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Mobile layout overflows horizontally."

        page.get_by_role("button", name="Create an account").click()
        expect(page.get_by_role("heading", name="Create an account", exact=True)).to_be_visible()
        expect(page.get_by_label("Email")).to_be_visible()
        password = page.get_by_label("Password")
        expect(password).to_be_visible()
        assert password.get_attribute("minlength") == "10"

        page.get_by_role("button", name="Already have an account? Sign in").click()
        expect(page.get_by_role("heading", name="Welcome back.")).to_be_visible()
        page.get_by_role("button", name="Forgot password?").click()
        expect(page.get_by_role("heading", name="Reset your password")).to_be_visible()
        expect(page.get_by_label("Email")).to_be_visible()
        expect(page.get_by_label("Password")).to_have_count(0)
        page.get_by_role("button", name="Back to sign in").click()
        expect(page.get_by_role("heading", name="Welcome back.")).to_be_visible()

        page.set_viewport_size({"width": 1440, "height": 960})
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Desktop layout overflows horizontally."
        expect(page.locator("#app-root")).to_be_visible()
        assert not page_errors, f"Browser JavaScript errors: {page_errors}"
        assert not failed_local_requests, f"Failed local app assets: {failed_local_requests}"

        print("PASS: Chromium loaded the production bundle without browser errors.")
        print("PASS: sign-in, account creation and password-reset screens.")
        print("PASS: mobile (390px) and desktop (1440px) layout without horizontal overflow.")
        # Render the actual Explore view with one synthetic public course, not a real learner account.
        fixture = subprocess.run(
            ["node", "--input-type=module", "-e", """
import { renderCatalogPage } from './docs/student-app/src/course-catalog.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const c={id:'fixture',slug:'engineering-foundations',level:'beginner',language_mode:'both',visibility:'public',status:'published'};
console.log(renderCatalogPage({platform_courses:[c]}, {locale:'en'}, esc));
            """],
            cwd=ROOT, check=True, capture_output=True, text=True,
        ).stdout
        tabs = "".join(f'<button role="tab" aria-selected="{str(i == 0).lower()}">{label}</button>'
                       for i, label in enumerate(("Explore", "For You", "Resources", "eBooks", "Videos")))
        page.evaluate("""({fixture,tabs}) => {
          document.querySelector('#app-root').innerHTML =
            '<div class="shell"><main><section class="page learning-page"><div class="learning-primary-tabs"><nav role="tablist">' +
            tabs + '</nav></div><div class="learn-panel">' + fixture + '</div></section></main></div>';
        }""", {"fixture": fixture, "tabs": tabs})
        for width in (320, 390):
            page.set_viewport_size({"width": width, "height": 720})
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), f"Explore overflow at {width}px"
            assert page.locator(".learning-primary-tabs [role=tab]").count() == 5
            assert all(t.bounding_box()["height"] >= 44 for t in page.locator(".learning-primary-tabs [role=tab]").all()), "Explore tabs should have tap targets of at least 44 CSS px"
            assert page.locator(".compact-course-grid .course-catalog-card").count() == 1
            assert page.locator(".catalog-featured .course-catalog-card").count() == 0
            assert page.locator(".catalog-upcoming .course-catalog-card").count() == 1
            assert len(page.locator(".catalog-upcoming .compact-course-grid").evaluate("node => getComputedStyle(node).gridTemplateColumns").split()) == 2
            expect(page.get_by_role("button", name="Filter", exact=True)).to_be_visible()
        print("PASS: compact Explore at 320px and 390px, with one full-width section bar.")

        loader = subprocess.run(
            ["node", "--input-type=module", "-e",
             "import {loadingStatus} from './docs/student-app/src/loading-wave.js'; console.log(loadingStatus('Asikon is thinking…'));"],
            cwd=ROOT, check=True, capture_output=True, text=True,
        ).stdout
        page.evaluate("""loader => { document.querySelector('#app-root').innerHTML =
          '<div class="shell">' + loader + '</div>'; }""", loader)
        page.set_viewport_size({"width": 320, "height": 720})
        pending = page.get_by_role("status").filter(has_text="Asikon is thinking…")
        expect(pending).to_be_visible()
        dots = pending.locator(".asikon-loading-wave i")
        expect(dots).to_have_count(5)
        assert dots.first.evaluate("node => getComputedStyle(node).animationName") == "asikon-dot-wave"
        page.emulate_media(reduced_motion="reduce")
        assert dots.first.evaluate("node => getComputedStyle(node).animationName") == "none"
        expect(pending).to_be_visible()
        page.emulate_media(reduced_motion="no-preference")
        page.locator("#app-root .shell").evaluate("node => node.classList.add('asikon-reduced-motion')")
        assert dots.first.evaluate("node => getComputedStyle(node).animationName") == "none"
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        print("PASS: visible 5-dot loading wave and static fallback for both motion settings.")

        page.evaluate("""() => {
          document.querySelector('#app-root').innerHTML = `<div class="shell simple-chat-shell">
            <nav class="bottom-nav chat-composer-nav"><form class="composer bottom-chat-composer">
            <div class="chat-composer-input-row"><details class="chat-composer-plus chat-plus-menu">
            <summary class="chat-composer-icon chat-plus-trigger">+</summary></details>
            <textarea rows="1" id="ai-message" placeholder="Message Asikon"></textarea>
            <button type="button" class="chat-composer-icon chat-composer-mic">Mic</button>
            </div></form></nav></div>`;
        }""")
        for width in (320, 390):
            page.set_viewport_size({"width": width, "height": 720})
            field = page.locator("#ai-message")
            assert field.evaluate("node => getComputedStyle(node).backgroundColor") == "rgba(0, 0, 0, 0)"
            assert field.evaluate("node => getComputedStyle(node).textAlign") == "center"
            box = page.locator(".bottom-chat-composer")
            assert box.evaluate("node => getComputedStyle(node).borderTopLeftRadius") == "999px"
            border = box.evaluate("node => getComputedStyle(node).borderColor")
            field.focus()
            assert box.evaluate("node => getComputedStyle(node).borderColor") == border
            assert field.evaluate("node => getComputedStyle(node).outlineStyle") == "none"
            field.fill("Draft message")
            assert field.evaluate("node => getComputedStyle(node).textAlign") in ("left", "start")
            field.fill("")
            field.blur()
            plus = page.locator(".chat-plus-trigger").bounding_box()
            mic = page.locator(".chat-composer-mic").bounding_box()
            center = field.bounding_box()
            assert plus["x"] + plus["width"] <= center["x"] and center["x"] + center["width"] <= mic["x"]
            assert plus["height"] >= 44 and mic["height"] >= 44
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        print("PASS: Chat pill and inline plus/input/mic at 320px and 390px.")
        for height, offset in ((720, 286), (434, 0)):
            page.set_viewport_size({"width": 390, "height": height})
            page.locator("#ai-message").focus()
            page.evaluate("""offset => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
              document.documentElement.classList.add('chat-keyboard-open');
              document.documentElement.style.setProperty('--chat-keyboard-offset', offset + 'px');
              resolve();
            })))""", offset)
            nav = page.locator(".chat-composer-nav").bounding_box()
            assert abs((nav["y"] + nav["height"]) - 426) <= 1
        print("PASS: Chat dock sits 8px above the simulated keyboard in both viewport modes.")

        page.evaluate("""() => {
          document.documentElement.classList.remove('chat-keyboard-open');
          document.querySelector('#app-root').innerHTML = `<div class="shell"><main>
            <section class="page settings-page"><section class="settings-group">
            <h2>Personal information</h2><div class="settings-list">
            <button class="settings-row" type="button">Personal details</button>
            </div></section></section></main></div>`;
        }""")
        for width in (320,390):
            page.set_viewport_size({"width":width,"height":720})
            row = page.get_by_role("button", name="Personal details").bounding_box()
            assert width - 30 <= row["width"] <= width
            box = page.locator(".settings-list")
            assert box.evaluate("node => getComputedStyle(node).borderTopLeftRadius") == "19px"
            assert box.evaluate("node => getComputedStyle(node).backgroundColor") != "rgba(0, 0, 0, 0)"
            assert page.locator(".settings-group").evaluate("node => getComputedStyle(node).backgroundColor") == "rgba(0, 0, 0, 0)"
            assert page.get_by_role("button", name="Personal details").evaluate("node => parseFloat(getComputedStyle(node).paddingLeft)") >= 12
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        print("PASS: Rounded Settings boxes use the mobile width without a second group background.")

        onboarding_bundle = subprocess.run(
            ["node", str(ROOT / "tests/fixtures/student_mobile_bundle.mjs"), "--onboarding"],
            cwd=ROOT, check=True, capture_output=True, text=True,
        ).stdout
        first_run = browser.new_page(viewport={"width":320,"height":680}, is_mobile=True, has_touch=True,
                                     service_workers="block", device_scale_factor=1)
        first_run.route("**/phase1.js*", lambda route: route.fulfill(
            status=200, content_type="application/javascript", body=onboarding_bundle))
        first_run.goto(base + "#chat", wait_until="domcontentloaded")
        expect(first_run.get_by_role("heading", name="What department are you in?")).to_be_visible()
        assert first_run.locator("[name=course], [name=topic], [name=practice_key]").count() == 0
        for width in (320,390):
            first_run.set_viewport_size({"width":width,"height":680})
            for step in range(1,7):
                expect(first_run.locator("[data-onboarding-position]")).to_have_text(f"Step {step} of 6")
                expect(first_run.locator("[data-onboarding-step]:visible")).to_have_count(1)
                assert first_run.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                if step < 6:
                    answer = first_run.locator(".onboarding-input-bar:visible")
                    prompt = first_run.locator(".onboarding-prompt:visible")
                    expect(answer).to_be_visible()
                    assert answer.bounding_box()["width"] >= width - 48
                    assert answer.bounding_box()["y"] > prompt.bounding_box()["y"]
                    assert answer.bounding_box()["y"] > 680/2
                    next_step=first_run.get_by_role("button",name="Continue",exact=True)
                    bounds = next_step.bounding_box()
                    assert bounds["height"] >= 44
                    if step == 1:
                        assert 680 - (bounds["y"] + bounds["height"]) <= 40
                    next_step.click()
            expect(first_run.get_by_role("heading",name="Review and save")).to_be_visible()
            assert not first_run.get_by_role("checkbox").is_checked()
            for _ in range(5):
                first_run.get_by_role("button",name="Back",exact=True).click()
        first_run.close()
        print("PASS: New-student setup fits mobile, asks one question at a time and leaves consent unchecked.")

        signed_in_bundle = subprocess.run(
            ["node", str(ROOT / "tests/fixtures/student_mobile_bundle.mjs")],
            cwd=ROOT, check=True, capture_output=True, text=True,
        ).stdout
        phone = browser.new_page(viewport={"width":320,"height":720}, is_mobile=True, has_touch=True,
                                 service_workers="block", device_scale_factor=1)
        phone_errors = []
        phone.on("pageerror", lambda error: phone_errors.append(str(error)))
        phone.route("**/phase1.js*", lambda route: route.fulfill(
            status=200, content_type="application/javascript", body=signed_in_bundle))
        phone.route("**/api/ai-chat", lambda route: route.fulfill(
            status=200, content_type="application/json",
            body=json.dumps({"configured":True,"mode":"ai","remaining":20})))
        phone.goto(base, wait_until="domcontentloaded")
        expect(phone.locator("#app-root[data-view-route=home]")).to_be_visible()
        def assert_mobile_width(name):
            layout = phone.evaluate("""() => {
              const viewport = document.documentElement.clientWidth;
              const page = document.querySelector('main .page')?.getBoundingClientRect();
              window.scrollBy(300,0);
              return {viewport, doc:document.documentElement.scrollWidth,
                body:document.body.scrollWidth, x:window.scrollX,
                left:page?.left, right:page?.right};
            }""")
            assert layout["doc"] <= layout["viewport"] + 1, (name, layout)
            assert layout["body"] <= layout["viewport"] + 1 and layout["x"] == 0, (name, layout)
            assert layout["left"] >= -1 and layout["right"] <= layout["viewport"] + 1, (name, layout)
        routes = ("home","learn","course/fixture-course","library","chat","calls","home/progress","more","profile","search","settings")
        for width in (320,390):
            phone.set_viewport_size({"width":width,"height":720})
            for path in routes:
                phone.evaluate("name => { location.hash = name; }", path)
                expected = "dashboard" if path == "home/progress" else path.split("/")[0]
                expect(phone.locator(f"#app-root[data-view-route={expected}]")).to_be_visible()
                expect(phone.locator("main")).not_to_have_attribute("aria-busy", "true")
                assert_mobile_width(path)
                if expected == "settings":
                    buttons = phone.locator(".settings-topbar .settings-round-button")
                    expect(buttons).to_have_count(2)
                    for control in buttons.all():
                        bounds = control.bounding_box()
                        assert bounds["x"] >= 8 and bounds["x"] + bounds["width"] <= width - 8, (width, bounds)
                        assert bounds["width"] >= 44 and bounds["height"] >= 44
                    expect(phone.locator(".settings-hub-page .settings-list")).to_have_count(3)
                    expect(phone.locator(".settings-hub-page form")).to_have_count(0)
                    expect(phone.locator(".settings-search-shell")).to_have_css("border-top-left-radius","999px")
                    phone.locator('[data-action=settings-open][data-target=account]').click()
                    expect(phone.locator(".settings-account-page")).to_be_visible()
                    expect(phone.locator(".settings-account-email")).to_contain_text("mobile@example.test")
                    expect(phone.locator(".settings-account-page form")).to_have_count(0)
                    assert_mobile_width("Settings account")
                    phone.get_by_role("button",name="Edit profile picture").click()
                    expect(phone.locator('[data-change=profile-avatar]')).to_be_visible()
                    phone.get_by_role("button",name="Back to settings").click()
                    expect(phone.locator(".settings-account-page")).to_be_visible()
                    phone.get_by_role("button",name="Back to settings").click()
                    expect(phone.locator(".settings-hub-page")).to_be_visible()
            phone.evaluate("location.hash = 'learn'")
            expect(phone.locator("#app-root[data-view-route=learn]")).to_be_visible()
            phone.locator('[data-action=learn-tab][data-value=for-you]').click()
            rail = phone.locator(".learn-resource-rail")
            expect(rail).to_be_visible()
            assert rail.evaluate("node => {node.scrollLeft = node.scrollWidth; return node.scrollLeft > 0;}")
            assert_mobile_width("course/resource carousel")
            phone.evaluate("location.hash = 'chat'")
            expect(phone.locator("#app-root[data-view-route=chat]")).to_be_visible()
            phone.locator('[data-action=chat-menu]').click()
            expect(phone.locator("#asikon-menu[open]")).to_be_visible()
            phone.locator(".chat-drawer").evaluate("node => Promise.all(node.getAnimations().map(a => a.finished.catch(() => {})))")
            drawer = phone.locator(".chat-drawer").bounding_box()
            assert drawer["x"] >= -1 and drawer["x"] + drawer["width"] <= width + 1, (width, drawer)
            assert_mobile_width("Chat sidebar")
            phone.locator('[data-action=open-session][data-id=fixture-chat]').click()
            expect(phone.locator("#conversation .chat-code-card")).to_be_visible()
            assert_mobile_width("Chat with long text and a scrollable code block")
        assert not phone_errors, phone_errors
        phone.close()
        print("PASS: All signed-in student routes fit 320px and 390px; carousels and Chat drawer stay independent.")
        browser.close()
finally:
    server.shutdown()
    server.server_close()
