import test from "node:test";
import assert from "node:assert/strict";
import {JSDOM} from "../docs/node_modules/jsdom/lib/api.js";
import {bindPilot,pilotDialog,stopPilot} from "../docs/student-app/src/pilot-call.js";

test("guided check-in keeps typed answers available and gates speech input behind provider consent", () => {
  const dom = new JSDOM(pilotDialog(), {url:"https://asikon.test",pretendToBeVisual:true});
  const original = {
    window:globalThis.window,
    document:globalThis.document,
    localStorage:globalThis.localStorage,
  };
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  let listenCalls = 0;
  window.AsikonAndroid = {
    listenTutor() { listenCalls++; return true; },
    stopTutorSpeech() {},
  };

  try {
    const dialog = document.querySelector("dialog");
    bindPilot(dialog,{
      id:"student-test",
      zone:"Asia/Dhaka",
      topic:"Fractions",
      topicId:null,
      questions:[],
      attempts:[],
      notes:[],
      client:{},
      askTutor:async()=>({question:"Can you explain your method?"}),
      onClose:()=>{},
    });

    const body = dialog.querySelector("[data-pilot-body]");
    const consent = body.querySelector("[data-provider-consent]");
    const tryVoice = body.querySelector("[data-try]");
    const start = body.querySelector("[data-start]");

    assert.ok(body.querySelector(".pilot-call-ready"),"opening the dialog immediately shows the branded entry");
    assert.equal(consent.checked,false);
    assert.equal(tryVoice.disabled,true);
    assert.equal(start.disabled,false,"typed guided practice remains available without provider consent");
    assert.match(body.textContent,/Gemini/);
    assert.match(body.textContent,/Groq/);
    assert.match(body.textContent,/Google may use content sent through Gemini's free tier/i);

    tryVoice.click();
    assert.equal(listenCalls,0);

    consent.checked=true;
    consent.dispatchEvent(new window.Event("change",{bubbles:true}));
    assert.equal(tryVoice.disabled,false);
    tryVoice.click();
    assert.equal(listenCalls,1);
    window.onTutorSpeech("Audio preview text");
    assert.equal(body.querySelector("[data-sample]").value,"Audio preview text");
    assert.equal(consent.checked,true);
  } finally {
    stopPilot();
    dom.window.close();
    if(original.window===undefined)delete globalThis.window;else globalThis.window=original.window;
    if(original.document===undefined)delete globalThis.document;else globalThis.document=original.document;
    if(original.localStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=original.localStorage;
  }
});

test("active call shows the branded controls and keeps typing and ending available without voice consent", async () => {
  const dom = new JSDOM(pilotDialog(), {url:"https://asikon.test"});
  const original = {window:globalThis.window, document:globalThis.document, localStorage:globalThis.localStorage};
  Object.assign(globalThis, {window:dom.window, document:dom.window.document, localStorage:dom.window.localStorage});
  let listened = 0;
  window.AsikonAndroid = {speakTutor:()=>true, listenTutor:()=>{listened++;return true;}, stopTutorSpeech(){}};
  try {
    const dialog = document.querySelector("dialog");
    bindPilot(dialog,{id:"student-call-ui",zone:"Asia/Dhaka",topic:"A course topic",topicId:null,
      questions:[],attempts:[],notes:[],client:{rpc:async name=>{
        assert.equal(name,"asikon_start_guided_call");
        return {data:new Date().toISOString()};
      }},onClose:()=>{}});
    const body = dialog.querySelector("[data-pilot-body]");
    await body.querySelector("[data-start]").onclick();
    assert.ok(body.querySelector(".pilot-call-stage"));
    assert.ok(body.querySelector(".pilot-call-orb"));
    assert.match(body.querySelector("time").textContent,/\d+:\d\d/);
    const speak = body.querySelector("[data-talk]");
    assert.equal(speak.disabled,true);
    speak.click();
    assert.equal(listened,0);
    const type = body.querySelector("[data-type]");
    const pane = body.querySelector("#pilot-call-answer");
    type.click();
    assert.equal(pane.hidden,true);
    assert.equal(type.getAttribute("aria-expanded"),"false");
    type.click();
    assert.equal(pane.hidden,false);
    const field = pane.querySelector("textarea");
    assert.equal(document.activeElement,field);
    field.value = "I can explain the main idea.";
    body.querySelector("[data-end]").click();
    assert.match(body.textContent,/Review your summary/);
    assert.equal(body.querySelector("[data-field=learned]").value,field.value);
  } finally {
    stopPilot();
    dom.window.close();
    for(const [key,value] of Object.entries(original)) {
      if(value===undefined) delete globalThis[key];
      else globalThis[key]=value;
    }
  }
});

test("a consented call is fullscreen and listens after playback without showing the answer field", async () => {
  const dom = new JSDOM(pilotDialog(), {url:"https://asikon.test",pretendToBeVisual:true});
  const original = {window:globalThis.window, document:globalThis.document, localStorage:globalThis.localStorage};
  Object.assign(globalThis, {window:dom.window, document:dom.window.document, localStorage:dom.window.localStorage});
  const spoken=[], turns=[];
  let micStarts=0; const micLocales=[];
  window.SpeechSynthesisUtterance=class {constructor(text){this.text=text;}};
  window.speechSynthesis={getVoices:()=>[],cancel(){},speak(utterance){spoken.push(utterance);}};
  window.AsikonAndroid={listenTutor(locale){micLocales.push(locale);micStarts++;return true;},stopTutorSpeech(){}};
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  try {
    const dialog=document.querySelector("dialog");
    bindPilot(dialog,{id:"voice-first",zone:"Asia/Dhaka",topic:"Signed overflow",topicId:null,
      questions:[],attempts:[],notes:[],client:{rpc:async()=>({data:new Date().toISOString()})},
      askTutor:async turn=>{turns.push(turn);return {question:"Why does the sign change?"};},onClose:()=>{}});
    const body=dialog.querySelector("[data-pilot-body]");
    assert.equal(dialog.classList.contains("pilot-call-fullscreen"),false);
    body.querySelector("[data-provider-consent]").checked=true;
    await body.querySelector("[data-start]").onclick();
    assert.equal(dialog.classList.contains("pilot-call-fullscreen"),true);
    assert.equal(body.querySelector("#pilot-call-answer").hidden,true);
    assert.equal(micStarts,0,"never open the mic while Asikon is speaking");
    assert.equal(spoken[0].volume,0,"Start primes playback without audible output");
    spoken[1].onerror({error:"not-allowed"});
    assert.equal(micStarts,1,"a silent question remains readable and still opens the mic");
    assert.equal(body.querySelector("[data-retry-audio]").hidden,false);
    assert.match(body.querySelector("output").textContent,/audio unavailable/);
    body.querySelector("[data-retry-audio]").click();
    assert.equal(spoken[2].text,spoken[1].text);
    spoken[2].onend();
    assert.equal(micStarts,2,"the mic starts without another click");
    assert.equal(spoken[2].lang,"en-US");
    assert.deepEqual(micLocales,["bn-BD","bn-BD"]);
    const recognized=window.onTutorSpeech;
    recognized("যোগফল সীমার বাইরে গেছে।");
    recognized("late duplicate");
    await settle();
    assert.equal(turns.length,1,"one utterance produces only one turn");
    assert.equal(turns[0].answer,"যোগফল সীমার বাইরে গেছে।");
    assert.equal(spoken[3].text,"Why does the sign change?");
    assert.equal(micStarts,2);
    spoken[3].onend();
    assert.equal(micStarts,3,"the next question also opens the mic only after playback");
    assert.equal(body.querySelector("#pilot-call-answer").hidden,true);
    const late=window.onTutorSpeech;
    body.querySelector("[data-talk]").click();
    late("not a consented turn after mute");
    assert.equal(turns.length,1);
    assert.equal(body.querySelector("[data-talk]").getAttribute("aria-pressed"),"true");
    body.querySelector("[data-talk]").click();
    assert.equal(micStarts,4,"unmuting reopens the microphone without typing");
    body.querySelector("[data-type]").click();
    assert.equal(body.querySelector("#pilot-call-answer").hidden,false,"text remains optional");
    body.querySelector("[data-end]").click();
    assert.match(body.textContent,/Review your summary/);
    late("discarded after end");
    assert.equal(turns.length,1);
  } finally {
    stopPilot();
    dom.window.close();
    for(const [key,value] of Object.entries(original)) {
      if(value===undefined) delete globalThis[key];
      else globalThis[key]=value;
    }
  }
});

test("Start reports pending and retries the same call ID after timeout without opening the mic",async()=>{
  const dom=new JSDOM(pilotDialog(),{url:"https://asikon.test",pretendToBeVisual:true});
  const original={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage});
  try{
    const dialog=document.querySelector("dialog"), ids=[];
    let listened=0;
    window.AsikonAndroid={listenTutor(){listened++;return true;},stopTutorSpeech(){}};
    bindPilot(dialog,{id:"start-timeout",zone:"Asia/Dhaka",topic:"Course topic",topicId:null,questions:[],attempts:[],notes:[],startTimeoutMs:15,
      client:{rpc:async(name,args)=>{assert.equal(name,"asikon_start_guided_call");ids.push(args.p_request);return ids.length===1?new Promise(()=>{}):{data:new Date().toISOString()};}},
      onClose:()=>{}});
    dialog.querySelector("[data-provider-consent]").checked=true;
    const start=dialog.querySelector("[data-start]"),status=dialog.querySelector("[data-start-status]");
    const first=start.onclick();
    assert.equal(start.disabled,true);
    assert.match(status.textContent,/Starting check-in/);
    assert.equal(status.querySelectorAll('.asikon-loading-wave[aria-hidden="true"] i').length,5);
    assert.equal(dialog.classList.contains("pilot-call-starting"),true);
    assert.equal(listened,0);
    await start.onclick();
    assert.equal(ids.length,1);
    await first;
    assert.equal(start.disabled,false);
    assert.match(status.textContent,/server took too long/i);
    assert.equal(status.querySelector(".asikon-loading-wave"),null);
    await start.onclick();
    assert.equal(ids[0],ids[1]);
    assert.equal(dialog.classList.contains("pilot-call-fullscreen"),true);
  }finally{
    stopPilot();dom.window.close();
    for(const [k,v] of Object.entries(original)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}
  }
});

test("Start explains the daily call limit and handles an invalid reservation",async()=>{
  const dom=new JSDOM(pilotDialog(),{url:"https://asikon.test"});
  const original={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage});
  try{
    const dialog=document.querySelector("dialog");
    let attempts=0;
    bindPilot(dialog,{id:"start-limit",zone:"Asia/Dhaka",topic:"Course topic",topicId:null,questions:[],attempts:[],notes:[],
      client:{rpc:async()=>++attempts===1?{error:{message:"Daily call already used"}}:{data:null}},onClose:()=>{}});
    const start=dialog.querySelector("[data-start]"),status=dialog.querySelector("[data-start-status]");
    await start.onclick();
    assert.match(status.textContent,/already been used/i);
    assert.equal(dialog.classList.contains("pilot-call-fullscreen"),false);
    await start.onclick();
    assert.match(status.textContent,/Could not start/i);
    assert.equal(start.disabled,false);
  }finally{
    stopPilot();dom.window.close();
    for(const [k,v] of Object.entries(original)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}
  }
});

test("Android native playback waits for the matching completion before starting the mic", async () => {
  const dom=new JSDOM(pilotDialog(),{url:"https://asikon.test",pretendToBeVisual:true});
  const original={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage});
  let token, starts=0;
  try{
    window.AsikonAndroid={
      speakTutorTurn(question,language,id){assert.match(question,/Operating systems/);assert.equal(language,"en-US");token=id;return true;},
      listenTutor(){starts++;return true;},stopTutorSpeech(){}
    };
    const dialog=document.querySelector("dialog");
    bindPilot(dialog,{id:"native-first",zone:"Asia/Dhaka",topic:"Operating systems",topicId:null,questions:[],attempts:[],notes:[],
      client:{rpc:async()=>({data:new Date().toISOString()})},onClose:()=>{}});
    dialog.querySelector("[data-provider-consent]").checked=true;
    await dialog.querySelector("[data-start]").onclick();
    const completed=window.onTutorPlayback;
    completed(String(Number(token)+1),true);
    assert.equal(starts,0);
    completed(token,true);
    completed(token,true);
    assert.equal(starts,1);
    window.onTutorSpeechError("not-allowed");
    assert.match(dialog.querySelector("output").textContent,/access is blocked/);
    assert.equal(dialog.querySelector("#pilot-call-answer").hidden,true);
    dialog.querySelector("[data-end]").click();
    completed(token,true);
    assert.equal(starts,1);
  }finally{
    stopPilot();dom.window.close();
    for(const [key,value] of Object.entries(original)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
  }
});

for (const local of [true,false]) {
  test("Android playback failure uses "+(local?"only the matching local voice":"the isolated speaker test when all voices are remote or mismatched"),async()=>{
    const dom=new JSDOM(pilotDialog(),{url:"https://asikon.test",pretendToBeVisual:true});
    const original={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage};
    Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage});
    let token, starts=0, beeps=0, sample;
    const spoken=[];
    const remote={lang:"en-US",localService:false},wrongLanguage={lang:"bn-BD",localService:true},matching={lang:"en-GB",localService:true};
    try{
      window.SpeechSynthesisUtterance=class {constructor(text){this.text=text;}};
      window.speechSynthesis={getVoices:()=>local?[remote,wrongLanguage,matching]:[remote,wrongLanguage],cancel(){},speak(u){spoken.push(u);}};
      window.Audio=class {constructor(src){this.src=src;sample=this;}play(){return Promise.resolve();}pause(){this.paused=true;}};
      window.AudioContext=class {
        currentTime=1;destination={};
        resume(){return Promise.resolve();}
        close(){return Promise.resolve();}
        createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
        createOscillator(){return {frequency:{value:0},connect(){},start(){beeps++;},stop(){this.onended();}};}
      };
      window.AsikonAndroid={speakTutorTurn(question,lang,id){token=id;return true;},listenTutor(){starts++;return true;},stopTutorSpeech(){}};
      const dialog=document.querySelector("dialog");
      bindPilot(dialog,{id:"native-fallback",zone:"Asia/Dhaka",topic:"Operating systems",topicId:null,questions:[],attempts:[],notes:[],
        client:{rpc:async()=>({data:new Date().toISOString()})},onClose:()=>{}});
      dialog.querySelector("[data-provider-consent]").checked=true;
      await dialog.querySelector("[data-start]").onclick();
      const completed=window.onTutorPlayback;
      completed(token,false);
      completed(token,true);
      assert.equal(starts,local?0:1,"wait for matching playback if available; otherwise start listening once");
      const testSound=dialog.querySelector("[data-test-sound]");
      if(local){
        assert.equal(spoken.length,1);
        assert.equal(spoken[0].voice,matching);
        assert.match(spoken[0].text,/Operating systems/);
        assert.equal(testSound.hidden,true);
        spoken[0].onend();
        assert.equal(starts,1);
      }else{
        assert.equal(spoken.length,0,"never fall back to a remote engine or a mismatched locale");
        assert.match(dialog.querySelector("output").textContent,/Question audio unavailable/);
        assert.equal(testSound.hidden,false);
        await testSound.onclick();
        assert.equal(beeps,1);
        assert.equal(starts,1,"speaker test stops listening and never starts another recognition");
        assert.match(dialog.querySelector("output").textContent,/If you heard the beep/);
        await dialog.querySelector("[data-test-voice-sample]").onclick();
        assert.equal(sample.src,"/assets/voice-test-bn.mp3");
        assert.equal(starts,1);
        sample.onended();
        assert.equal(starts,1,"a prerecorded sample is not a lesson turn");
        assert.match(dialog.querySelector("output").textContent,/sample ended/);
      }
    }finally{
      stopPilot();dom.window.close();
      for(const [key,value] of Object.entries(original)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
    }
  });
}

test("the authorized learner can change and preview Meenu and Nila before starting a call",async()=>{
  const dom=new JSDOM(pilotDialog(),{url:"https://asikon.test",pretendToBeVisual:true});
  const original={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage});
  const played=[], paused=[];
  try{
    window.Audio=class {constructor(src){this.src=src;}play(){played.push(this.src);return Promise.resolve();}pause(){paused.push(this.src);}};
    window.AsikonAndroid={listenTutor(){assert.fail("a preview must not open the microphone");},stopTutorSpeech(){}};
    const dialog=document.querySelector("dialog");
    const opts={id:"voice-picker",zone:"Asia/Dhaka",topic:"Test",topicId:null,questions:[],attempts:[],notes:[],
      client:{rpc:async()=>assert.fail("a preview must not reserve a call")},onClose:()=>{}};
    const settle=()=>new Promise(resolve=>setImmediate(resolve));
    bindPilot(dialog,{...opts,canPreview:async()=>({enabled:false})});
    await settle();
    assert.equal(dialog.querySelector("[data-voice-preview-picker]").hidden,true);
    bindPilot(dialog,{...opts,canPreview:async()=>({enabled:true})});
    await settle();
    const picker=dialog.querySelector("[data-voice-preview-picker]"), voices=[...picker.querySelectorAll("[data-select-voice]")], play=picker.querySelector("[data-play-voice-preview]");
    assert.equal(picker.hidden,false);
    assert.deepEqual(voices.map(o=>o.querySelector("strong").textContent),["মীনু","নীলা"]);
    assert.equal(voices[0].getAttribute("aria-pressed"),"true");
    await play.onclick();
    voices[1].click();
    assert.equal(voices[0].getAttribute("aria-pressed"),"false");
    assert.equal(voices[1].getAttribute("aria-pressed"),"true");
    await play.onclick();
    assert.deepEqual(played,["/assets/voice-preview-meenu.mp3","/assets/voice-preview-nila.mp3"]);
    assert.deepEqual(paused,["/assets/voice-preview-meenu.mp3"]);
    bindPilot(dialog,{...opts,canPreview:async()=>({enabled:true})});
    await settle();
    assert.equal(dialog.querySelector("[data-select-voice=nila]").getAttribute("aria-pressed"),"true");
    assert.deepEqual(paused,["/assets/voice-preview-meenu.mp3","/assets/voice-preview-nila.mp3"]);
  }finally{
    stopPilot();dom.window.close();
    for(const [key,value] of Object.entries(original)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
  }
});

test("confirmed test account sees the public samples without waiting on the server", async()=>{
  const {mayShowVoicePreview}=await import("../docs/student-app/src/voice-preview-access.mjs");
  const digest=async(s)=>Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))).toString("hex");
  const accountHash=await digest("test-account"),emailHash=await digest("tester@example.test");
  const unavailable={accountHash,emailHash,getRemote:()=>{throw new Error("Request failed");}};
  assert.deepEqual(await mayShowVoicePreview({id:"test-account"},unavailable),{enabled:true});
  assert.deepEqual(await mayShowVoicePreview({id:"new-account",email:" TESTER@example.test ",email_confirmed_at:"2026-01-01"},unavailable),{enabled:true});
  assert.deepEqual(await mayShowVoicePreview({id:"another-account",email:"tester@example.test"},unavailable),{enabled:false});
  assert.deepEqual(await mayShowVoicePreview(null,unavailable),{enabled:false});
  assert.deepEqual(await mayShowVoicePreview({id:"other"}, {...unavailable,getRemote:async()=>({enabled:true})}),{enabled:true});
});

test("selected live voice asks for the actual Bangla question, then starts the mic after its MP3 ends",async()=>{
  const dom=new JSDOM(pilotDialog(),{url:"https://asikon.test",pretendToBeVisual:true});
  const original={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage});
  let starts=0,clip; const outbound=[];
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  try{
    localStorage.setItem("asikon-guided:bangla-pilot:prefs",JSON.stringify({lang:"bn",tone:"Teacher"}));
    window.Audio=class{constructor(src){this.src=src;clip=this;}play(){return Promise.resolve();}pause(){}};
    window.AsikonAndroid={listenTutor(){starts++;return true;},stopTutorSpeech(){}};
    const dialog=document.querySelector("dialog");
    bindPilot(dialog,{id:"bangla-pilot",zone:"Asia/Dhaka",topic:"তথ্যভান্ডার",topicId:null,questions:[],attempts:[],notes:[],
      client:{rpc:async()=>({data:new Date().toISOString()})},onClose:()=>{},
      canPreview:async()=>({enabled:true}),canSpeak:async()=>({enabled:true}),
      askSpeech:async body=>{outbound.push(body);return {voice:body.voice,question_audio:"SUQzAAAAAAAAAAAA"};}
    });
    await settle();
    dialog.querySelector("[data-select-voice=nila]").click();
    dialog.querySelector("[data-provider-consent]").checked=true;
    await dialog.querySelector("[data-start]").onclick();
    await settle();
    assert.equal(outbound[0].voice,"nila");
    assert.equal(outbound[0].question,dialog.querySelector("[data-question]").textContent);
    assert.equal(outbound[0].answer,undefined);
    assert.match(clip.src,/^data:audio\/mpeg;base64,/);
    assert.equal(starts,0);
    const done=clip.onended;done();done();
    assert.equal(starts,1);
  }finally{
    stopPilot();dom.window.close();
    for(const [key,value] of Object.entries(original)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
  }
});

test("English question keeps Bangla recognition after a locale failure and never retries while muted", async () => {
  const dom=new JSDOM(pilotDialog(),{url:"https://asikon.test",pretendToBeVisual:true});
  const original={window:globalThis.window,document:globalThis.document,localStorage:globalThis.localStorage};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage});
  const locales=[];
  let token;
  try {
    const dialog=document.querySelector("dialog");
    window.AsikonAndroid={
      speakTutorTurn(_question,lang,id){assert.equal(lang,"en-US");token=id;return true;},
      listenTutor(lang){locales.push(lang);return true;},
      stopTutorSpeech(){},
    };
    bindPilot(dialog,{id:"bangla-answer-fallback",zone:"Asia/Dhaka",topic:"Memory",
      questions:[],attempts:[],notes:[],client:{rpc:async()=>({data:new Date().toISOString()})},onClose:()=>{}});
    assert.equal(dialog.querySelector("[data-answer-language]").value,"bn");
    dialog.querySelector("[data-provider-consent]").checked=true;
    await dialog.querySelector("[data-start]").onclick();
    window.onTutorPlayback(token,true);
    assert.deepEqual(locales,["bn-BD"]);
    window.onTutorSpeechError("language-not-supported");
    await new Promise(resolve=>setTimeout(resolve,360));
    assert.deepEqual(locales,["bn-BD","bn-IN"]);
    window.onTutorSpeechError("no-speech");
    dialog.querySelector("[data-talk]").click();
    await new Promise(resolve=>setTimeout(resolve,710));
    assert.deepEqual(locales,["bn-BD","bn-IN"]);
    dialog.querySelector("[data-talk]").click();
    assert.deepEqual(locales,["bn-BD","bn-IN","bn-BD"]);
  } finally {
    stopPilot();dom.window.close();
    for(const [key,value] of Object.entries(original)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
  }
});
