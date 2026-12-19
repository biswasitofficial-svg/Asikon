import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../docs/student-app/src/main.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../docs/student-app/phase1.css", import.meta.url), "utf8");
const worker = await readFile(new URL("../docs/student-app/worker.mjs", import.meta.url), "utf8");

test("AI Tutor keeps the four-item navigation visible below a separate fixed composer", () => {
  assert.match(main, /const navigation = user && data\?\.profile && !hideNavigation \? mainNavigation : "";/);
  assert.match(main, /const chatComposerSlot = user && data\?\.profile && isAiChat \? chatComposer : "";/);
  assert.match(styles, /\.simple-chat-shell \.bottom-nav:not\(\.chat-composer-nav\) \{ z-index:20/);
  assert.match(styles, /\.chat-composer-nav \{ z-index:30/);
  assert.match(styles, /\.simple-chat-shell main \{ height:100dvh/);
});

test("AI Tutor exposes accessible connection state and a bilingual identity", () => {
  assert.match(main, /Asikon AI Tutor/);
  assert.match(main, /English & বাংলা/);
  assert.match(main, /data-ai-connection=/);
  assert.match(main, /aria-live="polite"/);
  assert.match(main, /Connected · /);
});

test("chat composer supports multiline input and mobile viewport sizing", () => {
  assert.match(main, /Math\.min\(120, Math\.max\(48, input\.scrollHeight\)\)/);
  assert.match(main, /event\.key !== "Enter" \|\| event\.shiftKey/);
  assert.match(styles, /env\(safe-area-inset-bottom\)/);
});

test("AI status returns a provider label without returning model credentials", () => {
  assert.match(worker, /provider: useModel \? providerChain\.join\(" → "\) : null/);
  assert.match(worker, /const providerChain = \[/);
  assert.match(worker, /provider: useModel \? providerChain\.join\(" → "\) : null/);
  assert.match(worker, /missing_configuration: missingConfiguration/);
  assert.match(worker, /provider_checks:/);
});

test("AI Tutor explains when the Supabase secret key is invalid", () => {
  assert.match(main, /supabase-service-role-secret-invalid/);
  assert.match(main, /AI database key is invalid — update the Cloudflare Worker secret/);
});


test("Chat history is searchable, grouped, and supports owner-scoped rename/delete", () => {
  assert.match(main, /id="chat-history-search"/);
  assert.match(main, /function menuHistoryItems\(\)/);
  assert.match(main, /Previous 7 days/);
  assert.match(main, /button\("Rename", "rename-session"/);
  assert.match(main, /button\("Delete", "delete-session"/);
  assert.match(main, /asikon_conversation_sessions"\)\.update\(\{title:clean\}\)\.eq\("id",session\.id\)\.eq\("user_id",user\.id\)/);
  assert.match(main, /asikon_conversation_sessions"\)\.delete\(\)\.eq\("id",session\.id\)\.eq\("user_id",user\.id\)/);
  assert.match(main, /Delete this conversation and its messages\?/);
});

test("Chat messages expose a copy action and the chat workspace has responsive conversation styling", () => {
  assert.match(main, /button\("Copy", "copy-message"/);
  assert.match(main, /navigator\.clipboard\.writeText\(message\.content\)/);
  assert.match(styles, /\.chat-history-search input/);
  assert.match(styles, /\.simple-chat-shell \.assistant-message \.message-content/);
  assert.match(styles, /\.simple-chat-shell \.user-message \.message-content/);
  assert.match(styles, /\.pilot-call::backdrop/);
});


test("Chat history groups by calendar day in the learner's configured timezone", () => {
  assert.match(main, /function chatHistoryDayKey\(value, timeZone = "UTC"\)/);
  assert.match(main, /function chatHistoryDayOffset\(value, now = Date\.now\(\), timeZone = "UTC"\)/);
  assert.match(main, /const timeZone = data\?\.profile\?\.timezone \|\| "UTC"/);
  assert.match(main, /age\(item\) >= 1 && age\(item\) <= 7/);
});

test("Chat history search includes message content and ignores stale asynchronous results", () => {
  assert.match(main, /\.from\("asikon_messages"\)/);
  assert.match(main, /\.select\("session_id"\)/);
  assert.match(main, /\.ilike\("content",/);
  assert.match(main, /version !== chatHistorySearchVersion/);
  assert.match(main, /messageMatches\.has\(session\.id\)/);
});


test("AI provider settings are reachable from Settings and support secure provider switching", () => {
  assert.match(main, /settingsRow\("AI Models & API Keys", "Connect, test or change your personal AI provider", "key", "ai-models"\)/);
  assert.match(main, /if \(target === "ai-models"\) \{ settingsView = "ai-models"; await loadAiKeyStatus\(\); \}/);
  assert.match(main, /if \(settingsView === "ai-models"\) return aiModelSettings\(\);/);
  assert.match(main, /data-form="ai-key"/);
  assert.match(main, /Your key is encrypted on the server and never shown again/);
  assert.match(main, /await aiSettingsRequest\("\/api\/ai-settings",\{method:"POST",body:JSON\.stringify\(\{provider,model,api_key\}\)\}\)/);
  assert.match(main, /await refreshAiStatus\(\)/);
});
