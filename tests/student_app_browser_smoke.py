"""Real Chromium smoke test for the built Asikon student application."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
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
        browser = playwright.chromium.launch(headless=True)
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
finally:
    if browser:
        browser.close()
    server.shutdown()
    server.server_close()
