"""Local browser smoke test of the static Asikon research and student views."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(ROOT / "docs")))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", headless=True, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base)
    expect(page.get_by_role("heading", name="Study space")).to_be_visible()
    page.get_by_role("button", name="Start check-in").click()
    page.locator("#answer").fill("1/2")
    page.get_by_role("button", name="Send answer").click()
    expect(page.locator("#conversation")).to_contain_text("Try answering again.")
    page.get_by_role("link", name="Dashboard").click()
    expect(page.locator("#due-count")).to_have_text("1")
    page.get_by_role("link", name="Advanced research dashboard").click()
    expect(page.get_by_role("heading", name="Student dashboard", exact=True)).to_be_visible()
    expect(page.locator("#student-followup")).to_contain_text("Fraction addition")
    def nav(hash_, title):
        page.locator(f'#research-nav a[href="#{hash_}"]').click()
        expect(page.get_by_role("heading", name=title, exact=True)).to_be_visible()
    nav("overview", "Research overview")
    expect(page.locator("#overview-metrics")).to_contain_text("5,457")
    nav("kt", "Knowledge tracing")
    page.get_by_role("button", name="Incorrect response").click()
    expect(page.locator("#kt-state")).to_contain_text("1 simulated observations")
    nav("risk", "Academic risk")
    page.get_by_role("button", name="Use sample input").click()
    page.get_by_role("button", name="Run all models").click()
    expect(page.locator("#risk-status")).to_contain_text("All three trained estimates are ready.")
    expect(page.locator("#risk-outputs")).to_contain_text("Random Forest · Day 14")
    page.locator("#risk-window").select_option("28")
    page.get_by_role("button", name="Run all models").click()
    expect(page.locator("#risk-outputs")).to_contain_text("XGBoost · Day 28")
    page.locator("#select-model").select_option("forest")
    page.get_by_role("button", name="Add to profile").click()
    nav("feedback", "Personalized feedback")
    expect(page.locator("#feedback-report")).to_contain_text("Practice fraction addition")
    expect(page.locator("#feedback-report")).to_contain_text("Random Forest · Day 28")
    nav("checkin", "Daily learning check-in")
    page.get_by_role("button", name="Start timer").click()
    expect(page.get_by_role("button", name="Stop")).to_be_visible()
    page.locator('textarea[name="study"]').fill("Synthetic fraction practice")
    page.locator('textarea[name="challenge"]').fill("Common denominator")
    page.get_by_role("button", name="Save simulated check-in").click()
    expect(page.locator("#checkin-status")).to_contain_text("saved on this device")
    nav("progress", "Task and progress log")
    page.get_by_role("button", name="Add task to progress log").click()
    page.get_by_label("Task progress").select_option("Completed")
    expect(page.locator("#summary-log")).to_contain_text("Synthetic fraction practice")
    nav("teacher", "Teacher validation")
    for dropdown in page.locator("#rubric-fields select").all():
        dropdown.select_option("2")
    expect(page.locator("#rubric-total")).to_have_text("10")
    page.get_by_role("button", name="Save local test review").click()
    expect(page.locator("#review-count")).to_have_text("1 test records")
    expect(page.locator("#review-history")).to_contain_text("10/10")
    expect(page.locator("#review-history")).to_contain_text("not verified")
    nav("evaluation", "Evaluation results")
    page.locator("#metric-name").select_option("f1")
    expect(page.locator("#risk-chart .chart-row")).to_have_count(6)
    expect(page.locator("#risk-table tbody tr")).to_have_count(6)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Mobile horizontal overflow"
    page.set_viewport_size({"width": 1280, "height": 900})
    nav("overview", "Research overview")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Desktop horizontal overflow"
    assert not errors, errors
    browser.close()
server.shutdown()
print("PASS: 9 Research Workspace routes, student chat, 14/28-day all-model inference, feedback, timer, progress, review and responsive viewport.")
