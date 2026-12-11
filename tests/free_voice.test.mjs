import test from "node:test";
import assert from "node:assert/strict";
import { FreeVoiceCall } from "../docs/src/free-voice.js";

function fixture(overrides={}) {
  const instances=[];
  class Recognition {
    constructor(){this.starts=0;this.stops=0;instances.push(this);}
    start(){this.starts++;}
    stop(){this.stops++;this.onend?.();}
    abort(){this.aborted=true;this.onend?.();}
    final(text){const result=[{transcript:text}];result.isFinal=true;this.onresult({resultIndex:0,results:[result]});}
  }
  const track={enabled:true,stopped:false,stop(){this.stopped=true;}};
  const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
  class AudioContext {
    createMediaStreamSource(){return {connect(){}};}
    createAnalyser(){return {fftSize:256,getByteTimeDomainData(array){array.fill(128);}};}
    async close(){this.closed=true;}
  }
  const synthesis={cancel(){this.cancelled=true;},speak(utterance){this.current=utterance;}};
  const calls=[];
  const request=async(path,body)=>{calls.push({path,body});if(body.action==="start")return {session_id:"22222222-2222-4222-8222-222222222222"};if(body.action==="heartbeat")return {active:true,remaining_seconds:600};return {active:false};};
  const states=[],captions=[];
  const call=new FreeVoiceCall({
    request,sendTurn:overrides.sendTurn||async text=>({reply:"Let's review the first step.",support_offer:true}),
    language:overrides.language||"bn",onState:(...x)=>states.push(x),onCaption:(...x)=>captions.push(x),
    mediaDevices:{getUserMedia:async()=>stream},SpeechRecognitionClass:overrides.unsupported?null:Recognition,
    speechSynthesis:synthesis,AudioContextClass:AudioContext,createUtterance:text=>({text}),
    setIntervalFn:()=>1,clearIntervalFn:()=>{},setTimeoutFn:fn=>{overrides.scheduled=fn;return 2;},clearTimeoutFn:()=>{},
    requestFrame:()=>1,cancelFrame:()=>{},
  });
  return {call,instances,track,synthesis,calls,states,captions};
}

test("browser voice loops recognition → tutor → speech → recognition and never sends audio",async()=>{
  const f=fixture();
  assert.equal(await f.call.start(true),true);
  assert.equal(f.instances[0].lang,"bn-BD");
  assert.equal(f.instances[0].starts,1);
  f.instances[0].final("ভগ্নাংশ কী?");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.states.at(-1)[0],"speaking");
  assert.equal(f.synthesis.current.text,"Let's review the first step. Want a 10-minute revision?");
  assert.equal(f.captions.some(x=>x[0]==="ভগ্নাংশ কী?"&&x[1]==="student"),true);
  f.synthesis.current.onend();
  assert.equal(f.states.at(-1)[0],"listening");
  assert.equal(f.instances[0].starts,2);
  assert.equal(f.call.mute(),true);
  assert.equal(f.track.enabled,false);
  assert.equal(f.call.mute(),false);
  assert.equal(f.track.enabled,true);
  assert.equal(f.instances.length,2);
  assert.equal(f.instances[1].lang,"bn-BD");
  await f.call.end();
  assert.equal(f.track.stopped,true);
  assert.equal(f.calls.some(x=>x.path==="voice-session"&&x.body.action==="end"),true);
  assert.equal(f.states.at(-1)[0],"ended");
  assert.equal(f.calls.some(x=>Object.hasOwn(x.body,"audio")||Object.hasOwn(x.body,"blob")),false);
});

test("voice mode gracefully falls back to text chat when browser speech APIs are unsupported",async()=>{
  const f=fixture({unsupported:true});
  assert.equal(await f.call.start(true),false);
  assert.equal(f.states.at(-1)[0],"unsupported");
  assert.match(f.states.at(-1)[1],/continue with text chat/i);
  assert.equal(f.calls.length,0);
});

test("voice mode requires explicit browser speech consent",async()=>{
  const f=fixture();
  assert.equal(await f.call.start(false),false);
  assert.equal(f.states.at(-1)[0],"idle");
  assert.equal(f.calls.length,0);
});
