import assert from "node:assert/strict";
import test from "node:test";
import { knowledgeGrowth, earlyRiskSignal, supportCheckin } from "../docs/student-app/src/profile-learning-signals.mjs";

const now = Date.parse("2026-12-10T12:00:00Z");
const day = 86400000;
test("knowledge growth compares matched questions and requires sufficient evidence", () => {
  const attempts = [1,2,3].flatMap(question_id => [8,1].map(age => ({
    topic_id:"topic", question_id, correct:age === 1, created_at:new Date(now-age*day).toISOString(),
  })));
  assert.deepEqual(knowledgeGrowth(attempts,now),{accuracy:100,change:100,count:3});
  assert.equal(knowledgeGrowth(attempts.slice(0,4),now),null);
});
test("support signal validates weekly inputs and expires after seven days", () => {
  const checkin = supportCheckin({expected:4,missed:4,difficulty:5,confidence:1},now);
  assert.equal(earlyRiskSignal(checkin,now),100);
  assert.equal(earlyRiskSignal(checkin,now+7*day),null);
  assert.throws(() => supportCheckin({...checkin,missed:5},now));
});
