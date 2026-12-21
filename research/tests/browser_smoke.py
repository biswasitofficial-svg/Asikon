"""Check all Streamlit views and capture the working research prototype."""
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path="/usr/bin/chromium",
                                         args=["--no-sandbox", "--disable-dev-shm-usage"])
    page = browser.new_page(viewport={"width": 1440, "height": 960})
    page.goto("http://127.0.0.1:3000", wait_until="domcontentloaded")

    def navigate(name):
        page.get_by_text(name, exact=True).first.click()
        expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()
        expect(page.locator('[data-testid="stException"]')).to_have_count(0)

    expect(page.get_by_role("heading", name="Project Overview")).to_be_visible(timeout=20000)
    page.screenshot(path="figures/dashboard.png")
    for name in ("Student Dashboard", "Knowledge Tracing", "Academic Risk"):
        navigate(name)
    page.get_by_role("button", name="Use risk output in synthetic demo").click()
    expect(page.get_by_text("Risk output added")).to_be_visible()
    navigate("Daily Check-in")
    page.get_by_role("textbox").fill("1/2")
    page.get_by_role("button", name="Submit answer").click()
    expect(page.get_by_text("Rewrite both fractions", exact=False)).to_be_visible()
    page.screenshot(path="figures/check_in.png")
    navigate("Personalized Feedback")
    expect(page.get_by_role("heading", name="Fraction addition")).to_be_visible()
    navigate("Teacher Validation")
    expect(page.get_by_role("button", name="Save rubric review")).to_be_visible()
    navigate("Daily Check-in")
    page.get_by_role("textbox").fill("5/6")
    page.get_by_role("button", name="Submit answer").click()
    expect(page.get_by_text("This topic can leave", exact=False)).to_be_visible()
    navigate("Student Dashboard")
    expect(page.get_by_text("No topics currently shortlisted.")).to_be_visible()
    navigate("Evaluation Results")
    expect(page.get_by_text("OULAD grouped holdout")).to_be_visible()
    navigate("Knowledge Tracing")
    page.get_by_role("button", name="Add concept to synthetic check-in").click()
    expect(page.get_by_text("added from the CoMTA example", exact=False)).to_be_visible()
    navigate("Personalized Feedback")
    expect(page.get_by_role("heading", name="Decimal multiplication")).to_be_visible()
    browser.close()
print("All 8 Streamlit views and two-day check-in passed.")
