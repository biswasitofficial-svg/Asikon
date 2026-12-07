"""Exercise the hosted pilot UI using disposable synthetic enrollment."""
from playwright.sync_api import expect, sync_playwright

from pilot.server import provision
import secrets


def main():
    alias = "TEST-" + secrets.token_hex(4)
    teacher = secrets.token_urlsafe(32)
    invite = provision(alias, teacher)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.goto("http://127.0.0.1:3000")
        page.locator("#invite").fill(invite)
        page.locator("#consent").check()
        page.locator("#enroll button").click()
        expect(page.locator("#alias")).to_have_text(alias)
        page.locator("#practice-link").click()
        page.locator("#answer").fill("1/2")
        page.locator("#practice button").click()
        expect(page.locator("#practice-result")).to_contain_text("sixths")
        page.locator('[data-tab="settings"]').click()
        page.locator("#sharing").check()
        expect(page.locator("#sharing")).to_be_checked()
        teacher_tab = browser.new_page(viewport={"width": 840, "height": 800})
        teacher_tab.goto("http://127.0.0.1:3000/teacher.html")
        teacher_tab.locator("#key").fill(teacher)
        teacher_tab.locator("#teacher button").click()
        expect(teacher_tab.locator("#roster")).to_contain_text(alias + " · Fraction addition")
        page.locator('[data-tab="questions"]').click()
        expect(page.locator("#topic option").first).to_contain_text("ফলো-আপ")
        page.locator("#answer").fill("5/6")
        page.locator("#practice button").click()
        expect(page.locator("#practice-result")).to_have_text("সঠিক উত্তর।")
        page.locator('[data-tab="risk"]').click()
        for field, value in {"clicks": "42", "active_days": "6", "sites": "8", "submitted": "1",
                             "last_submission_day": "12"}.items():
            page.locator(f'[name="{field}"]').fill(value)
        page.locator("#predict button").click()
        expect(page.locator("#risk-result")).to_contain_text("XGBoost")
        page.locator('[data-tab="progress"]').click()
        page.locator("#summary").fill("Synthetic test: practice fractions.")
        page.locator("#save-summary button").click()
        expect(page.locator("#history")).to_contain_text("Synthetic test")
        page.locator('[data-tab="settings"]').click()
        page.once("dialog", lambda dialog: dialog.accept())
        page.locator("#withdraw").click()
        expect(page.locator("#enroll")).to_be_visible()
        browser.close()
    print("Mobile viewport: enrollment, follow-up, consent, teacher shortlist, inference, summary and withdrawal passed.")


if __name__ == "__main__":
    main()
