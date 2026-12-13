import assert from 'node:assert/strict';
import {
  TOPICS, createDefaultState, normalizeState, checkAnswer, questionFor,
  addAttempt, addTask, setTaskDone, addSession, addReflection,
  topicStats, getOverallStats, getTotalStudySeconds
} from '../docs/student-app/student-core.mjs';

let state=createDefaultState();
assert.equal(TOPICS.length,5);
assert.equal(checkAnswer('fractions','fractions-1',' 5 / 6 '),true);
assert.equal(checkAnswer('decimals','decimals-1','0.06'),true);
assert.equal(checkAnswer('linear-equations','linear-1','x = 4'),true);
assert.equal(checkAnswer('ratios','ratios-1','2:3'),true);
assert.equal(checkAnswer('percentages','percentages-1','25'),false);
assert.equal(questionFor('fractions',[]).id,'fractions-1');
state=addAttempt(state,{topicId:'fractions',questionId:'fractions-1',answer:'1/2',correct:false,at:Date.UTC(2026,11,7,10)});
assert.equal(topicStats(state,'fractions').needsPractice,true);
assert.deepEqual(getOverallStats(state,new Date(2026,11,7,12)).weakTopics.map(x=>x.id),['fractions']);
state=addAttempt(state,{topicId:'fractions',questionId:'fractions-2',answer:'5/6',correct:true,at:Date.UTC(2026,11,7,11)});
assert.equal(topicStats(state,'fractions').attempts,2);
assert.equal(topicStats(state,'fractions').correct,1);
state=addTask(state,'Revise lecture notes','2026-12-08',Date.UTC(2026,11,7,12),'task-1');
assert.equal(state.tasks.length,1);
state=setTaskDone(state,'task-1',true);
assert.equal(state.tasks[0].done,true);
state=addSession(state,1500,Date.UTC(2026,11,7,9));
assert.equal(getTotalStudySeconds(state),1500);
state=addReflection(state,'Reviewed fractions','Common denominators',Date.UTC(2026,11,7,13));
assert.equal(state.reflections[0].challenge,'Common denominators');
const restored=normalizeState(JSON.parse(JSON.stringify(state)));
assert.equal(restored.attempts.length,2);
assert.equal(restored.tasks[0].done,true);
assert.equal(restored.sessions[0].seconds,1500);
assert.throws(()=>normalizeState({version:99}));
assert.throws(()=>addTask(state,'  ','',Date.now(),'bad'));
assert.throws(()=>checkAnswer('unknown','x','x'));
const withChats=normalizeState({
  version:1,
  studyChat:[{role:'student',text:'My answer',at:Date.UTC(2026,11,7,14)},{role:'unknown',text:'drop me',at:Date.UTC(2026,11,7,14)}],
  aiChat:[{role:'user',text:'Explain fractions',at:Date.UTC(2026,11,7,15)},{role:'system',text:'drop me',at:Date.UTC(2026,11,7,15)}]
});
assert.equal(withChats.studyChat.length,1);
assert.equal(withChats.studyChat[0].role,'student');
assert.equal(withChats.aiChat.length,1);
assert.equal(withChats.aiChat[0].role,'user');
assert.equal(normalizeState(JSON.parse(JSON.stringify(withChats))).aiChat[0].text,'Explain fractions');
console.log('Student app core: practice validation, topic follow-up, task tracking, study sessions, reflections and backup validation passed.');
