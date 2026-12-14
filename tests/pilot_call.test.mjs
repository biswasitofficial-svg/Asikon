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
function fixture(id="student-free-call",savedConsent=false,available=true){
  const dom=new JSDOM("<body></body>",{url:"https://asikon.test",pretendToBeVisual:true});
  globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.localStorage=dom.window.localStorage;
  document.body.innerHTML=pilotDialog();
  const dialog=document.querySelector("dialog");
  dialog.showModal=()=>dialog.setAttribute("open","");
  dialog.close=()=>{dialog.removeAttribute("open");dialog.dispatchEvent(new window.Event("close"));};
  if(id==="bangla")localStorage.setItem("asikon-guided:bangla:prefs", JSON.stringify({lang:"bn",tone:"Teacher"}));
  if(savedConsent)localStorage.setItem("asikon-guided:"+id+":voice-consent","free-voice-workers-v2");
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
    setCallSpeakerEnabled:value=>{nativeCalls.speaker=value;},
    setPermission(value){permission=value;}
  };
  const client={rpc:async(name,args)=>{rpcCalls.push({name,args});if(name==="asikon_start_guided_call")return {data:new Date(Date.now()).toISOString()};if(name==="asikon_submit_practice")return {data:{correct:args.p_answer==="5/6"}};if(name==="asikon_save_guided_review")return {data:true};return {data:null};}};
  const controller=bindPilot(dialog,{id,zone:"Asia/Dhaka",topic:"Fractions",topicId:"topic-fractions",questions:[],attempts:[],notes:[],client,checkAvailability:async()=>({available}),askTutor:async turn=>({question:turn.language==="bn"?"পদ্ধতিটা বলুন।":"Can you explain your next step?"}),onClose(){}});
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
  window.AsikonAndroid.setPermission(false);
  f.dialog.querySelector("[data-start]").click();
  await new Promise(resolve=>setTimeout(resolve,0));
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

test("saved consent and Android permission start immediately; the student can revoke consent",async t=>{
  const f=fixture("repeat-student",true);
  t.after(()=>{stopPilot();f.dom.window.close();restoreGlobals();});
  f.controller.autoStartIfRemembered();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(f.rpcCalls.filter(x=>x.name==="asikon_start_guided_call").length,1);
  assert.equal(f.nativeCalls.permissionRequests,0);
  assert.equal(f.nativeCalls.started,1);
  assert.equal(hasVoiceConsent("repeat-student"),true);
  f.dialog.querySelector("[data-revoke-consent]").click();
  assert.equal(hasVoiceConsent("repeat-student"),false,"Students can revoke the saved provider consent");
});

test("free voice call stops at 15 minutes and requires approval before saving a summary",async t=>{
  const f=fixture("timer-student",true);
  t.after(()=>{stopPilot();f.dom.window.close();restoreGlobals();});
  localStorage.setItem("asikon-guided:timer-student:voice-consent","free-voice-workers-v2");
  let tick;let now=Date.now();
  const realNow=Date.now,realSetInterval=globalThis.setInterval,realClearInterval=globalThis.clearInterval;
  Date.now=()=>now;globalThis.setInterval=fn=>{tick=fn;return 99;};globalThis.clearInterval=()=>{};
  try {
    f.controller.autoStartIfRemembered();
    await new Promise(resolve=>setTimeout(resolve,0));
    now+=14*60*1000;tick();
    assert.match(f.dialog.querySelector("[data-question]").textContent,/One minute/i);
    now+=60*1000;tick();
    assert.equal(f.dialog.dataset.callState,"ended");
    assert.ok(f.dialog.querySelector("[data-save]"));
    assert.equal(f.dialog.querySelector("[data-field='next']").textContent.length>0,true);
    f.dialog.querySelector("[data-save]").click();
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.match(localStorage.getItem("asikon-guided:timer-student:last"),/practise next/);
  } finally {Date.now=realNow;globalThis.setInterval=realSetInterval;globalThis.clearInterval=realClearInterval;}
});

test("voice consent can be revoked and is scoped to the signed-in student",()=>{
  const dom=new JSDOM("<body></body>",{url:"https://asikon.test"});
  globalThis.localStorage=dom.window.localStorage;
  try{
    localStorage.setItem("asikon-guided:a:voice-consent","free-voice-workers-v2");
    assert.equal(hasVoiceConsent("a"),true);
    assert.equal(hasVoiceConsent("b"),false);
    revokeVoiceConsent("a");
    assert.equal(hasVoiceConsent("a"),false);
  }finally{dom.window.close();restoreGlobals();}
});

test("Bangla voice auto-listens, retries silence, and supports call controls without typing",async t=>{
  const f=fixture("bangla",true);
  t.after(()=>{stopPilot();f.dom.window.close();restoreGlobals();});
  f.controller.autoStartIfRemembered();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(f.nativeCalls.spoken[0].language,"bn-BD");
  assert.equal(f.dialog.querySelector("textarea, input:not([type=checkbox]), [contenteditable]"),null);
  window.onAsikonCallSpeechDone(true);
  assert.equal(f.dialog.querySelector("[data-call-detail]").textContent,"শুনছি");
  window.onTutorSpeech("",7);
  assert.match(f.nativeCalls.spoken.at(-1).text,/আবার বলুন/);
  window.onAsikonCallSpeechDone(true);
  window.onTutorSpeech("আমি ভগ্নাংশ যোগ করেছি");
  assert.equal(f.dialog.querySelector("[data-call-detail]").textContent,"উত্তর তৈরি করছি");
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(f.nativeCalls.spoken.at(-1).text,"পদ্ধতিটা বলুন।");
  const before=f.nativeCalls.listens;
  f.dialog.querySelector("[data-call-mute]").click();
  window.onAsikonCallSpeechDone(true);
  assert.equal(f.nativeCalls.listens,before);
  f.dialog.querySelector("[data-call-speaker]").click();
  assert.equal(f.nativeCalls.speaker,false);
  f.dialog.querySelector("[data-call-end]").click();
  assert.equal(f.nativeCalls.ended,1);
  assert.equal(f.dialog.querySelector("textarea, [contenteditable]"),null);
});

test("unverified provider exposes a chat exit without starting or reserving a call",async t=>{
  const f=fixture("blocked",true,false);
  t.after(()=>{stopPilot();f.dom.window.close();restoreGlobals();});
  f.controller.autoStartIfRemembered();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(f.dialog.dataset.callState,"error");
  assert.equal(f.rpcCalls.length,0);
  assert.equal(f.dialog.querySelector("[data-return-chat]").hidden,false);
});
