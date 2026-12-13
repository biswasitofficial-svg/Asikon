import test from "node:test";
import assert from "node:assert/strict";
import { FOCUS_SECONDS, remainingSeconds, toggleFocus, finishFocus, studyState, saveStudyState, clearStudyState, readDemoBackup, demoNotes } from "../docs/student-app/src/continuity.js";

test("focus elapsed time excludes pauses and sessions are separated by account", () => {
  const store = new Map();
  const storage = {getItem: k => store.get(k), setItem: (k,v) => store.set(k,v), removeItem: k => store.delete(k)};
  let state = studyState(storage, "first");
  state = toggleFocus(state, 10000);
  state = toggleFocus(state, 70000);
  assert.equal(remainingSeconds(state.timer, 100000), FOCUS_SECONDS - 60);
  state = toggleFocus(state, 200000);
  state = finishFocus(state, 220000);
  assert.deepEqual(state.history, [{startedAt:10000,seconds:80}]);
  saveStudyState(storage, "first", state);
  assert.equal(studyState(storage, "second").history.length, 0);
  assert.equal(studyState(storage, "first").history.length, 1);
  clearStudyState(storage, "first");
  assert.equal(studyState(storage, "first").history.length, 0);
});

test("only compatible backups are accepted; active records are not an import format", () => {
  assert.throws(() => readDemoBackup({version:1,records:{tasks:[]}}), /old Asikon app/);
  const raw = {version:1,profile:{name:"Student"},tasks:[{id:"1",createdAt:1,title:"Review notes",done:true}]};
  assert.deepEqual(demoNotes(readDemoBackup(raw)), ["Previous task: Review notes (completed)"]);
  assert.equal(raw.tasks.length, 1);
});
