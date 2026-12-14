import test from "node:test";
import assert from "node:assert/strict";
import {JSDOM} from "../docs/node_modules/jsdom/lib/api.js";
import {bindPilot,pilotDialog,stopPilot,hasVoiceConsent,revokeVoiceConsent} from "../docs/student-app/src/pilot-call.js";

const original={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage};
function restoreGlobals(){
  for(const key of ["window","document","localStorage"]){
    if(original[key]===undefined)delete globalThis[key];else globalThis[key]=original[key];
  }
}
function fixture(id="student-free-call"){
  const dom=new JSDOM("<body></body>",{url:"https://asikon.test",pretendToBeVisual:true});
  globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.localStorage=dom.window.localStorage;
  document.body.innerHTML=pilotDialog();
  const dialog=document.querySelector("dialog");
  const rpcCalls=[],nativeCalls={started:0,ended:0,permissionRequests:0,spoken:[],listens:0,stopped:0};
  let permission=true;
  window.AsikonAndroid={
    hasMicrophonePermission:()=>permission,
    requestCallMicrophone:()=>{nativeCalls.permissionRequests++;return false;},
    callStarted:()=>{nativeCalls.started++;},
    callEnded:()=>{nativeCalls.ended++;},
    speakCall:(text,language)=>{nativeCalls.spoken.push({text,language});return true;},
    listenTutor:()=>{nativeCalls.listens++;return true;},
    stopTutorSpeech:()=>{nativeCalls.stopped++;},
    stopCallAudio:()=>{nativeCalls.stopped++;},
    setCallSpeakerEnabled:()=>{},
    setPermission(value){permission=value;}
  };
  const client={rpc:async(name,args)=>{rpcCalls.push({name,args});if(name==="asikon_start_guided_call")return {data:new Date().toISOString()};if(name==="asikon_submit_practice")return {data:{correct:args.p_answer==="5/6"}};if(name==="asikon_save_guided_review")return {data:true};return {data:null};}};
  const controller=bindPilot(dialog,{id,zone:"Asia/Dhaka",topic:"Fractions",topicId:"topic-fractions",questions:[],attempts:[],notes:[],client,askTutor:async()=>({question:"Can you explain your next step?"}),onClose(){}});
  dialog.showModal();
  return {dom,dialog,controller,rpcCalls,nativeCalls,client};
}
test("first call requires explicit provider consent and microphone permission, then saves consent for direct future calls",async t=>{
  const f=fixture();
  t.after(()=>{stopPilot();f.dom.window.close();restoreGlobals();});
  f.controller.autoStartIfRemembered();
  assert.equal(f.rpcCalls.length,0,"A call must not start before consent");
  const checkbox=f.dialog.querySelector("[data-provider-consent]");
  checkbox.checked=true;checkbox.dispatchEvent(new window.Event("change",{bubbles:true}));
  f.dialog.querySelector("[data-start]").click();
  assert.equal(hasVoiceConsent("student-free-call"),true,"Consent is persisted only after the student accepts");
  assert.equal(f.nativeCalls.permissionRequests,1,"The Android microphone permission is requested once");
  assert.equal(f.rpcCalls.length,0,"The call quota is not reserved until microphone permission is granted");
  window.onAsikonCallPermission(true);
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(f.rpcCalls.filter(x=>x.name==="asikon_start_guided_call").length,1);
  assert.equal(f.nativeCalls.started,1);
  assert.equal(f.dialog.dataset.callState,"active");
  assert.ok(f.nativeCalls.spoken.length>0,"The tutor speaks the opening prompt");
  f.dialog.querySelector("[data-call-end]").click();
  assert.equal(f.nativeCalls.ended,1);
  assert.equal(f.dialog.dataset.callState,"ended");
  assert.ok(f.dialog.querySelector("[data-field='learned']"));
  assert.equal(hasVoiceConsent("student-free-call"),true);
});

test("saved consent and Android permission start the next call immediately without another prompt",async t=>{
  const first=fixture("repeat-student");
  t.after(()=>{stopPilot();first.dom.window.close();restoreGlobals();});
  localStorage.setItem("asikon-guided:repeat-student:voice-consent","free-voice-v1");
  first.controller.autoStartIfRemembered();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(first.rpcCalls.filter(x=>x.name==="asikon_start_guided_call").length,1);
  assert.equal(first.nativeCalls.permissionRequests,0);
  assert.equal(first.nativeCalls.started,1);
  first.dialog.querySelector("[data-call-end]").click();
  first.dialog.close();
  stopPilot();

  const second=fixture("repeat-student");
  await new Promise(resolve=>setTimeout(resolve,0));
  second.controller.autoStartIfRemembered();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(second.rpcCalls.filter(x=>x.name==="asikon_start_guided_call").length,1);
  assert.equal(second.nativeCalls.permissionRequests,0);
  assert.equal(second.nativeCalls.started,1);
  assert.equal(hasVoiceConsent("repeat-student"),true);
  second.dialog.querySelector("[data-revoke-consent]").click();
  assert.equal(hasVoiceConsent("repeat-student"),false,"Students can revoke the saved provider consent");
});

test("free voice call stops at 15 minutes and requires approval before saving a summary",async t=>{
  const f=fixture("timer-student");
  t.after(()=>{stopPilot();f.dom.window.close();restoreGlobals();});
  localStorage.setItem("asikon-guided:timer-student:voice-consent","free-voice-v1");
  let tick;let now=Date.now();
  const realNow=Date.now,realSetInterval=globalThis.setInterval;
  Date.now=()=>now;globalThis.setInterval=fn=>{tick=fn;return 99;};globalThis.clearInterval=()=>{};
  try {
    f.controller.autoStartIfRemembered();
    await new Promise(resolve=>setTimeout(resolve,0));
    now+=14*60*1000;tick();
    assert.match(f.dialog.querySelector("[data-call-detail]").textContent,/Listening|speaking|One minute/i);
    now+=60*1000;tick();
    assert.equal(f.dialog.dataset.callState,"ended");
    assert.ok(f.dialog.querySelector("[data-save]"));
    assert.equal(f.dialog.querySelector("[data-field='next']").value.length>0,true);
    f.dialog.querySelector("[data-field='learned']").value="Equivalent fractions";
    f.dialog.querySelector("[data-save]").click();
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.match(localStorage.getItem("asikon-guided:timer-student:last"),/Equivalent fractions/);
  } finally {Date.now=realNow;globalThis.setInterval=realSetInterval;}
});

test("voice consent can be revoked and is scoped to the signed-in student",()=>{
  const dom=new JSDOM("<body></body>",{url:"https://asikon.test"});
  globalThis.localStorage=dom.window.localStorage;
  try{
    localStorage.setItem("asikon-guided:a:voice-consent","free-voice-v1");
    assert.equal(hasVoiceConsent("a"),true);
    assert.equal(hasVoiceConsent("b"),false);
    revokeVoiceConsent("a");
    assert.equal(hasVoiceConsent("a"),false);
  }finally{dom.window.close();restoreGlobals();}
});
