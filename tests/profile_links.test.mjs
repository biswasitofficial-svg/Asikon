import test from "node:test";
import assert from "node:assert/strict";
import { profileLink } from "../docs/student-app/src/profile-links.mjs";

test("profile contact links only open their intended providers", () => {
  assert.equal(profileLink("youtube", "https://youtu.be/example"), "https://youtu.be/example");
  assert.equal(profileLink("instagram", "https://instagram.com.example/user"), "");
  assert.equal(profileLink("tiktok", "javascript:alert(1)"), "");
  assert.equal(profileLink("email", "student@example.test"), "mailto:student@example.test");
  assert.equal(profileLink("email", "student@example.test?body=hidden"), "");
});
