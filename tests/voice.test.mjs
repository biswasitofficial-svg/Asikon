import test from "node:test";
import assert from "node:assert/strict";
import {VoiceCheckin} from "../docs/src/voice.js";

test("legacy realtime voice is disabled and never contacts a paid provider",async()=>{
  const calls=[];
  const states=[];
  const voice=new VoiceCheckin({
    request:async(...args)=>{calls.push(args);},
    onState:(...args)=>states.push(args)
  });
  await assert.rejects(voice.start(true),/Paid real-time voice is disabled/);
  assert.equal(calls.length,0);
  await voice.end();
  assert.equal(voice.state,"ended");
  assert.ok(states.some(state=>state[1].includes("Paid real-time voice is disabled")));
});
