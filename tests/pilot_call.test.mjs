import test from "node:test";
import assert from "node:assert/strict";
import {guidedTutorReply,remainingCallSeconds} from "../docs/src/pilot-call.js";

test("15-minute timer never reports negative time",()=>{
 assert.equal(remainingCallSeconds(16000,1000),15);
 assert.equal(remainingCallSeconds(900,1000),0);
});

test("guided practice gives a first question, clarification, hints and a transfer question",()=>{
 const practice={prompt:"What is a fraction?",hint:"Think about equal parts.",explanation:"A fraction represents part of a whole."};
 assert.equal(guidedTutorReply({topic:"Fractions",practice,turn:0,language:"en"}),practice.prompt);
 assert.match(guidedTutorReply({answer:"yes",topic:"Fractions",practice,turn:1,language:"en"}),/explain one more step/i);
 assert.match(guidedTutorReply({answer:"A fraction shows part of a whole.",topic:"Fractions",practice,turn:1,language:"en"}),/Try this hint/i);
 assert.match(guidedTutorReply({answer:"A fraction shows part of a whole.",topic:"Fractions",practice,turn:2,language:"en"}),/Check your reasoning/i);
 assert.match(guidedTutorReply({answer:"A fraction shows part of a whole.",topic:"Fractions",practice,turn:3,language:"en"}),/new example/i);
});

test("guided practice supports Bengali and never needs a paid API",()=>{
 const reply=guidedTutorReply({topic:"ভগ্নাংশ",practice:null,turn:0,language:"bn"});
 assert.match(reply,/ভগ্নাংশ/);
 assert.doesNotMatch(reply,/OpenAI|API key/i);
});
