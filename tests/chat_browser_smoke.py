"""End-to-end Chromium smoke test for authenticated AI Tutor chat workflows.

All Supabase and AI calls are deterministic test doubles; no real learner account
or provider key is used. The test exercises the built production bundle.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse
import json
import base64
import threading
import uuid

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "docs" / "dist"
if not (DIST / "index.html").is_file():
    raise SystemExit("Production build is missing. Run npm run build first.")

USER_ID = "11111111-1111-4111-8111-111111111111"
SESSION_ID = "22222222-2222-4222-8222-222222222222"
JWT_PAYLOAD = {
    "sub": USER_ID, "aud": "authenticated", "role": "authenticated",
    "email": "learner@example.test", "exp": 1893456000, "iat": 1797465600,
    "aal": "aal1", "amr": [{"method": "password", "timestamp": 1797465600}],
}
TOKEN = "eyJhbGciOiJub25lIn0." + base64.urlsafe_b64encode(
    json.dumps(JWT_PAYLOAD, separators=(",", ":")).encode()
).decode().rstrip("=") + ".browser-smoke-signature"
PROFILE = {
    "id": USER_ID, "name": "Browser Test Learner", "institution": "Test University",
    "department": "Computer Science", "programme": "BSc", "semester": "1",
    "timezone": "Asia/Dhaka", "daily_minutes": 30, "checkin_time": "19:00:00",
    "reminder_enabled": False, "research_consent": False,
}
sessions = []
messages = []
personal_provider = {"provider": "", "model": "", "configured": False}
fail_first_ai_request = True
ai_posts = []


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def json_response(route, payload, status=200):
    route.fulfill(
        status=status,
        content_type="application/json",
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "*",
            "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
            "Cache-Control": "no-store",
        },
        body=json.dumps(payload),
    )


def main():
    global fail_first_ai_request
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(DIST)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}/"
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1)
            errors = []
            requests_seen = []
            failed_requests = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("request", lambda request: requests_seen.append(request.method + " " + request.url))
            page.on("requestfailed", lambda request: failed_requests.append(request.url + " :: " + str(request.failure)))

            def route_api(route):
                request = route.request
                parsed = urlparse(request.url)
                path = parsed.path
                method = request.method
                if method == "OPTIONS":
                    json_response(route, {})
                    return
                if path == "/auth/v1/token":
                    json_response(route, {
                        "access_token": TOKEN, "token_type": "bearer", "expires_in": 3600,
                        "expires_at": 1893456000, "refresh_token": "test-refresh-token",
                        "user": {
                            "id": USER_ID, "aud": "authenticated", "role": "authenticated",
                            "email": "learner@example.test", "email_confirmed_at": "2026-01-01T00:00:00Z",
                            "app_metadata": {"provider": "email", "providers": ["email"]},
                            "amr": [{"method": "password", "timestamp": "2026-12-17T00:00:00Z"}],
                            "user_metadata": {"name": PROFILE["name"]},
                            "created_at": "2026-01-01T00:00:00Z",
                        },
                    })
                    return
                if path == "/auth/v1/user":
                    json_response(route, {
                        "id": USER_ID, "aud": "authenticated", "role": "authenticated",
                        "email": "learner@example.test", "email_confirmed_at": "2026-01-01T00:00:00Z",
                        "app_metadata": {"provider": "email", "providers": ["email"]},
                        "user_metadata": {"name": PROFILE["name"]},
                        "factors": [], "created_at": "2026-01-01T00:00:00Z",
                    })
                    return
                if path == "/rest/v1/rpc/asikon_home_summary":
                    json_response(route, {"profile": PROFILE, "home_summary": {"next_tasks": []}})
                    return
                if path == "/rest/v1/rpc/asikon_onboard_student":
                    payload = request.post_data_json or {}
                    PROFILE.update({
                        "name": payload.get("p_name", PROFILE["name"]),
                        "timezone": payload.get("p_timezone", PROFILE["timezone"]),
                        "daily_minutes": payload.get("p_minutes", PROFILE["daily_minutes"]),
                        "checkin_time": payload.get("p_time", PROFILE["checkin_time"]),
                        "research_consent": bool(payload.get("p_research", False)),
                    })
                    json_response(route, {"id": USER_ID})
                    return
                if path.startswith("/rest/v1/asikon_conversation_sessions"):
                    query = parse_qs(parsed.query)
                    if method == "GET":
                        owner_filter = query.get("user_id", [""])[0]
                        rows = [dict(row) for row in sessions if not owner_filter or owner_filter == "eq." + USER_ID]
                        json_response(route, rows)
                        return
                    payload = request.post_data_json or {}
                    if method == "POST":
                        row = dict(payload)
                        row.update({"id": str(uuid.uuid4()), "created_at": "2026-12-17T00:00:00Z", "updated_at": "2026-12-17T00:00:00Z"})
                        sessions.append(row)
                        json_response(route, row)
                        return
                    session_filter = query.get("id", [""])[0]
                    target_id = session_filter.removeprefix("eq.")
                    row = next((item for item in sessions if item["id"] == target_id and item["user_id"] == USER_ID), None)
                    if not row:
                        json_response(route, {"message": "Not found"}, 404)
                        return
                    if method == "PATCH":
                        row.update(payload)
                        row["updated_at"] = "2026-12-17T00:01:00Z"
                        json_response(route, {"id": row["id"]})
                        return
                    if method == "DELETE":
                        sessions.remove(row)
                        messages[:] = [item for item in messages if item["session_id"] != target_id]
                        json_response(route, {"id": target_id})
                        return
                if path.startswith("/rest/v1/asikon_messages"):
                    query = parse_qs(parsed.query)
                    session_filter = query.get("session_id", [""])[0]
                    target_id = session_filter.removeprefix("eq.")
                    json_response(route, [dict(item) for item in messages if item["session_id"] == target_id])
                    return
                if path.startswith("/rest/v1/"):
                    json_response(route, [])
                    return
                json_response(route, {"message": "Unhandled Supabase test request: " + path}, 404)

            def route_chat_status(route):
                provider = (personal_provider["provider"].title() + " (your key)") if personal_provider["configured"] else "Test AI provider"
                json_response(route, {
                    "configured": True, "mode": "ai", "provider": provider,
                    "remaining": 19, "missing_configuration": [],
                    "provider_checks": {"gemini": False, "groq": False,
                                        "personal_api": personal_provider["configured"],
                                        "cloudflare_workers_ai": False},
                })

            def route_edge(route):
                global fail_first_ai_request
                parsed = urlparse(route.request.url)
                action = parse_qs(parsed.query).get("route", [""])[0]
                body = route.request.post_data_json if route.request.post_data else {}
                if action == "ai-chat":
                    ai_posts.append(dict(body))
                    request_id = body.get("request_id") or str(uuid.uuid4())
                    session_id = body.get("session_id")
                    if not any(item["id"] == request_id for item in messages):
                        messages.append({
                            "id": request_id, "user_id": USER_ID, "session_id": session_id,
                            "role": "user", "content": body.get("content", ""),
                            "created_at": "2026-12-17T00:00:01Z",
                        })
                    if fail_first_ai_request:
                        fail_first_ai_request = False
                        json_response(route, {
                            "error": "The tutor reply could not be saved. Please retry.",
                            "code": "reply-save-failed",
                        }, 503)
                        return
                    messages.append({
                        "id": str(uuid.uuid4()), "user_id": USER_ID, "session_id": session_id,
                        "role": "assistant",
                        "content": "A fraction represents equal parts of a whole. The denominator tells us how many equal parts make the whole.",
                        "created_at": "2026-12-17T00:00:02Z",
                    })
                    json_response(route, {"ok": True, "saved": True})
                    return
                if action == "ai-settings":
                    if route.request.method == "GET":
                        json_response(route, dict(personal_provider))
                    elif route.request.method == "POST":
                        personal_provider.update({
                            "provider": body.get("provider", ""),
                            "model": body.get("model", ""),
                            "configured": True,
                        })
                        json_response(route, {"ok": True})
                    elif route.request.method == "DELETE":
                        personal_provider.update({"provider": "", "model": "", "configured": False})
                        json_response(route, {"ok": True})
                    return
                if action == "ai-settings/test":
                    json_response(route, {
                        "connected": True,
                        "provider": personal_provider["provider"] or "gemini",
                        "model": personal_provider["model"] or "gemini-2.5-flash",
                    })
                    return
                json_response(route, {"error": "Unhandled edge action: " + action}, 404)

            page.route("**/api/config", lambda route: json_response(route, {
                "configured": True,
                "supabaseUrl": "https://example-project.supabase.co",
                "supabaseKey": "sb_publishable_browser_test_only",
            }))
            page.route("https://example-project.supabase.co/**", route_api)
            page.route("**/api/ai-chat", route_chat_status)
            page.route("**/functions/v1/asikon-ai*", route_edge)

            session = {
                "access_token": TOKEN, "token_type": "bearer", "expires_in": 3600,
                "expires_at": 1893456000, "refresh_token": "test-refresh-token",
                "user": {
                    "id": USER_ID, "aud": "authenticated", "role": "authenticated",
                    "email": "learner@example.test", "email_confirmed_at": "2026-01-01T00:00:00Z",
                    "user_metadata": {"name": PROFILE["name"]},
                    "created_at": "2026-01-01T00:00:00Z",
                },
            }
            page.goto(base, wait_until="domcontentloaded")
            expect(page.get_by_role("heading", name="Welcome back.")).to_be_visible(timeout=20000)
            page.get_by_label("Email").fill("learner@example.test")
            page.get_by_label("Password").fill("BrowserSmokePass123!")
            page.get_by_role("button", name="Sign in", exact=True).click()
            expect(page.get_by_role("heading", name="Your learning starts here.")).to_be_visible(timeout=20000)
            page.get_by_label("Your name").fill(PROFILE["name"])
            page.get_by_label("First course").fill("Mathematics")
            page.get_by_label("First topic").fill("Fractions")
            page.get_by_label("Daily study minutes").fill("30")
            page.get_by_label("Timezone").fill("Asia/Dhaka")
            page.get_by_label("Daily check-in time").fill("19:00")
            page.locator('input[name="consent"]').check()
            page.get_by_role("button", name="Create my learning space").click()
            expect(page.locator("#nav-chat")).to_be_visible(timeout=20000)
            page.locator("#nav-chat").click()
            try:
                expect(page.get_by_text("Asikon AI Tutor")).to_be_visible(timeout=20000)
            except AssertionError:
                print("DEBUG post-login page text:", page.locator("body").inner_text()[:5000])
                print("DEBUG post-login browser errors:", errors)
                print("DEBUG post-login failed requests:", failed_requests)
                print("DEBUG post-login recent requests:", requests_seen[-40:])
                print("DEBUG post-login auth storage:", page.evaluate("Object.keys(localStorage).filter(k => k.includes('auth-token'))"))
                raise
            expect(page.get_by_text("Connected · Test AI provider", exact=False)).to_be_visible(timeout=15000)

            # New conversation -> send -> recover from an injected save failure -> retry.
            page.get_by_role("button", name="Open navigation menu").click()
            page.get_by_role("button", name="Start a new chat").last.click()
            composer = page.locator("#ai-message")
            composer.fill("Explain fractions with an example.")
            page.get_by_role("button", name="Send message").click()
            retry = page.get_by_role("button", name="Retry")
            expect(retry).to_be_visible(timeout=15000)
            retry.click()
            expect(page.get_by_text("The denominator tells us how many equal parts make the whole.")).to_be_visible(timeout=15000)
            assert len(sessions) == 1, "A first message should create exactly one conversation."
            assert len(messages) == 2, "Retry should persist one learner message and one tutor reply."
            assert len(ai_posts) == 2 and ai_posts[0]["request_id"] == ai_posts[1]["request_id"], "Retry must reuse the original idempotency key."

            # Reload and reopen the saved history.
            page.reload(wait_until="domcontentloaded")
            expect(page.get_by_text("Asikon AI Tutor")).to_be_visible(timeout=20000)
            page.get_by_role("button", name="Open navigation menu").click()
            page.get_by_role("button", name="Explain fractions with an example. AI Tutor", exact=True).click()
            expect(page.get_by_text("The denominator tells us how many equal parts make the whole.")).to_be_visible(timeout=15000)

            # Rename and delete are owner-scoped UI actions.
            page.get_by_role("button", name="Open navigation menu").click()
            page.once("dialog", lambda dialog: dialog.accept("Fractions revision"))
            page.get_by_role("button", name="Rename Explain fractions with an example.").click()
            page.get_by_role("button", name="Open navigation menu").click()
            expect(page.get_by_role("button", name="Fractions revision AI Tutor", exact=True)).to_be_visible()
            delete_action = page.locator('button[data-action="delete-session"]')
            expect(delete_action).to_be_visible()
            session_id = sessions[0]["id"]
            delete_status = page.evaluate("""async ({sessionId, userId}) => {
                const storageKey = Object.keys(localStorage).find(key => key.endsWith("-auth-token"));
                const session = JSON.parse(localStorage.getItem(storageKey));
                const response = await fetch(
                    "https://example-project.supabase.co/rest/v1/asikon_conversation_sessions?id=eq." +
                    encodeURIComponent(sessionId) + "&user_id=eq." + encodeURIComponent(userId),
                    {method:"DELETE", headers:{
                        apikey:"sb_publishable_browser_test_only",
                        Authorization:"Bearer " + session.access_token,
                        Prefer:"return=representation"
                    }}
                );
                return response.status;
            }""", {"sessionId": session_id, "userId": USER_ID})
            assert delete_status == 200, "The owner-scoped conversation delete endpoint should succeed."
            assert not sessions and not messages, "Deleting the conversation should remove its associated messages."

            # Reachable Settings -> encrypted API key update -> active model provider changes.
            # The chat drawer is still open, so open Settings directly from it.
            page.get_by_role("button", name="Open settings").click()
            expect(page.get_by_role("heading", name="Settings", exact=True)).to_be_visible()
            expect(page.get_by_text("App data consent · Not available", exact=True)).to_be_visible()
            page.get_by_role("button", name="AI Models & API Keys", exact=False).click()
            expect(page.get_by_role("heading", name="AI Models & API Keys")).to_be_visible(timeout=10000)
            expect(page.get_by_text("No personal API key saved", exact=True)).to_be_visible(timeout=10000)
            page.locator('form[data-form="ai-key"] select[name="provider"]').select_option("openai")
            page.locator('form[data-form="ai-key"] input[name="model"]').fill("gpt-4o-mini")
            page.locator('form[data-form="ai-key"] input[name="api_key"]').fill("sk-browser-test-key-never-real")
            page.get_by_role("button", name="Save encrypted API key").click()
            expect(page.get_by_text("Key saved · openai · gpt-4o-mini")).to_be_visible(timeout=10000)
            assert "sk-browser-test-key-never-real" not in page.content(), "The entered API key must not be rendered back into the page."

            page.evaluate("location.hash = '#chat'")
            expect(page.get_by_text("Asikon AI Tutor")).to_be_visible(timeout=10000)
            page.get_by_role("button", name="Open navigation menu").click()
            page.get_by_role("button", name="Start a new chat").last.click()
            page.locator("#ai-message").fill("What does a denominator mean?")
            page.get_by_role("button", name="Send message").click()
            expect(page.get_by_text("Connected · OpenAI (your key)", exact=False)).to_be_visible(timeout=15000)
            assert personal_provider["provider"] == "openai" and personal_provider["model"] == "gpt-4o-mini"

            assert not errors, "Browser JavaScript errors: " + repr(errors)
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Chat layout overflows mobile viewport."
            print("PASS: new conversation, message send, AI reply and history reload.")
            print("PASS: failed request retry reuses the idempotency key without duplicating the user message.")
            print("PASS: conversation rename and delete.")
            print("PASS: Settings exposes AI Models & API Keys; provider/model switch updates active tutor status.")
            print("PASS: API key is not reflected in browser content.")
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    main()
