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
  } finally {
    stopPilot();
    dom.window.close();
    if(original.window===undefined)delete globalThis.window;else globalThis.window=original.window;
    if(original.document===undefined)delete globalThis.document;else globalThis.document=original.document;
    if(original.localStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=original.localStorage;
  }
});
