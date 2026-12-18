import test from "node:test";
import assert from "node:assert/strict";
import {JSDOM} from "../docs/node_modules/jsdom/lib/api.js";
import {bindPilot,pilotDialog,stopPilot} from "../docs/student-app/src/pilot-call.js";

test("guided check-in keeps typed answers available and gates speech input behind provider consent", () => {
  const dom = new JSDOM(pilotDialog(), {url:"https://asikon.test"});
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
