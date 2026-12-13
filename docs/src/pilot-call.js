// Free study call: device/browser speech + authenticated Gemini/Groq text turns.
// Audio is never uploaded or recorded by Asikon; only chat text and approved summaries sync.
import { escapeText as esc } from "./core.js";

const prefix = "asikon-guided:";
const read = key => {
  try { return JSON.parse(localStorage.getItem(key) || "null"); }
  catch { return null; }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const prefs = id => read(prefix + id + ":prefs") || {lang:"bn",tone:"Teacher"};
const options = (values,current) => values.map(([value,label]) =>
  '<option value="' + value + '" ' + (current===value ? "selected" : "") + '>' + label + '</option>'
).join("");

export function pilotLanguage(id) {
  return prefs(id).lang === "bn" ? "bn-BD" : "en-US";
}

export function pilotSettings(id) {
  const current=prefs(id);
  return '<label>Study-call language<select data-pilot-pref="lang">' +
    options([["bn","বাংলা"],["en","English"]],current.lang) +
    '</select></label><label>Teacher style<select data-pilot-pref="tone">' +
    options([["Teacher","Teacher"],["Friend","Friendly"]],current.tone) +
    '</select></label><p class="small">Your daily invitation follows your profile time and timezone. Android can show a lock-screen call when the required permissions are enabled; browser reminders work only while Asikon is open.</p>' +
    '<button type="button" data-pilot-open-setup>Call setup</button> '+
    '<button type="button" data-pilot-test>Test invitation in 2 minutes</button>';
}

export function pilotSetupDialog() {
  return '<dialog id="pilot-setup-dialog" class="pilot-setup" aria-labelledby="pilot-setup-title">'+
    '<h2 id="pilot-setup-title">Study-call setup</h2>'+
    '<p class="small">Check the phone permissions needed for reliable daily invitations and Bengali/English speech.</p>'+
    '<div data-pilot-setup-status role="status" aria-live="polite"></div>'+
    '<div class="pilot-actions">'+
    '<button type="button" data-pilot-setup-refresh>Refresh status</button>'+
    '<button type="button" data-pilot-setup-enable class="primary">Enable missing settings</button>'+
    '<button type="button" data-pilot-setup-test>Test call</button>'+
    '<button type="button" data-pilot-setup-close>Close</button>'+
    '</div></dialog>';
}

export function bindPrefs(root,id,notify) {
  root.querySelectorAll("[data-pilot-pref]").forEach(element => {
    element.onchange=()=>{
      write(prefix+id+":prefs",{...prefs(id),[element.dataset.pilotPref]:element.value});
    };
  });
  root.querySelectorAll("[data-pilot-test]").forEach(element => {
    element.onclick=()=>{
      if(window.AsikonAndroid) {
        if(window.AsikonAndroid.testReminder?.(id)) notify("Test invitation scheduled for two minutes from now.");
        else notify("Enable notifications in Call setup before testing the Android reminder.");
        return;
      }
      write(prefix+id+":test",Date.now()+120000);
      notify("Test invitation scheduled. Keep Asikon open for two minutes.");
    };
  });
  const setup=root.querySelector("#pilot-setup-dialog");
  const status=setup?.querySelector("[data-pilot-setup-status]");
  const renderSetup=()=>{
    if(!status) return;
    const bridge=window.AsikonAndroid;
    if(!bridge?.getSetupStatus) {
      status.textContent="Install the Android app to check microphone, exact alarm, full-screen call and battery settings. Web reminders work only while Asikon remains open.";
      return;
    }
    let value={};
    try { value=JSON.parse(bridge.getSetupStatus()||"{}"); } catch {}
    const checks=[
      ["Notifications",value.notifications],
      ["Microphone",value.microphone],
      ["Exact alarm",value.exact_alarm],
      ["Full-screen call",value.full_screen],
      ["Battery optimization exemption",value.battery_optimization],
      ["Speech recognition",value.speech_recognition],
      ["Bangla voice output",value.bangla_tts],
      ["English voice output",value.english_tts]
    ];
    status.innerHTML='<ul class="pilot-setup-list">'+checks.map(([label,ok])=>
      '<li><span>'+label+'</span><strong class="'+(ok?'is-ready':'is-missing')+'">'+(ok?'Ready':'Needs setup')+'</strong></li>'
    ).join("")+'</ul>';
  };
  root.querySelector("[data-pilot-open-setup]")?.addEventListener("click",()=>{
    renderSetup();
    if(setup&&!setup.open) setup.showModal();
  });
  setup?.querySelector("[data-pilot-setup-refresh]")?.addEventListener("click",renderSetup);
  setup?.querySelector("[data-pilot-setup-enable]")?.addEventListener("click",()=>{
    if(window.AsikonAndroid?.openSetupSettings) {
      window.AsikonAndroid.openSetupSettings();
      setTimeout(renderSetup,900);
    } else renderSetup();
  });
  setup?.querySelector("[data-pilot-setup-test]")?.addEventListener("click",()=>{
    setup.close();
    window.showIncomingCheckIn?.();
  });
  setup?.querySelector("[data-pilot-setup-close]")?.addEventListener("click",()=>setup.close());
  window.addEventListener("asikon:setup-changed",renderSetup);
}

export function consumeTest(id) {
  const key=prefix+id+":test", due=read(key);
  if(!due || due>Date.now()) return false;
  localStorage.removeItem(key);
  return Date.now()-due<120000;
}

export function pilotDialog() {
  return '<dialog id="voice-checkin-dialog" class="pilot-call" aria-labelledby="voice-title">' +
    '<h2 id="voice-title">Daily AI study call</h2><div data-pilot-body></div>' +
    '<button type="button" data-pilot-close>Close</button></dialog>';
}

export async function flushPilot(client,id) {
  const start=prefix+id+":pending:";
  for(const key of Object.keys(localStorage).filter(item=>item.startsWith(start))) {
    const note=read(key);
    if(!note) continue;
    const result=await client.from("asikon_notes").upsert({
      user_id:id,source_key:key.slice(start.length),content:note
    },{onConflict:"user_id,source_key"});
    if(result.error) throw result.error;
    if(read(key)===note) localStorage.removeItem(key);
  }
}

export function remainingCallSeconds(deadline,now=Date.now()) {
  return Math.max(0,Math.ceil((Number(deadline)-Number(now))/1000));
}

export function guidedTutorReply({answer="",topic="today's topic",practice=null,turn=0,language="bn"}) {
  const bn=language==="bn";
  const say=(en,b)=>bn?b:en;
  if(!answer.trim()) {
    return practice?.prompt || say(
      "What is one important idea you remember about "+topic+"?",
      topic+" বিষয়ে তুমি যে একটি গুরুত্বপূর্ণ ধারণা মনে রেখেছ, সেটি কী?"
    );
  }
  if(answer.trim().length<12) {
    return say(
      "Can you explain one more step and tell me why?",
      "আরেকটু বিস্তারিত বলবে? এই ধাপটি কেন সঠিক বলে মনে হচ্ছে?"
    );
  }
  if(turn%3===1 && practice?.hint) {
    return say("Try this hint: "+practice.hint,"একটি ইঙ্গিত দিচ্ছি: "+practice.hint);
  }
  if(turn%3===2 && practice?.explanation) {
    return say(
      "Check your reasoning: "+practice.explanation+" Can you explain it in your own words?",
      "তোমার যুক্তিটি মিলিয়ে দেখো: "+practice.explanation+" এবার নিজের ভাষায় বুঝিয়ে বলো।"
    );
  }
  return say(
    "Good effort. Can you apply that idea to a new example from everyday life?",
    "ভালো চেষ্টা। এবার দৈনন্দিন জীবনের নতুন একটি উদাহরণে এই ধারণাটি প্রয়োগ করে দেখাতে পারবে?"
  );
}

let disposeCurrent=()=>{};
export function stopPilot() {
  const current=disposeCurrent;
  disposeCurrent=()=>{};
  try { current(); } catch {}
}

export function bindPilot(dialog, {
  id,topic,topicId=null,practice=null,notes=[],client,request,
  onClose=()=>{}
}) {
  stopPilot();
  const body=dialog.querySelector("[data-pilot-body]");
  const closeButton=dialog.querySelector("[data-pilot-close]");
  const settings=prefs(id);
  const language=settings.lang==="en"?"en":"bn";
  const langTag=language==="en"?"en-US":"bn-BD";
  const say=(en,bn)=>language==="en"?en:bn;
  let recognition=null,timer=null,deadline=0,startedAt=0;
  let active=false,disposed=false,guided=false,muted=false,speakerEnabled=true,summaryRequested=false,summaryBusy=false,summarySaved=false;
  let voiceSessionId="",turn=0;
  let draft={learned:"",difficulty:"",next_task:""};
  let transcript=[];
  let evidence=[];
  let statusNode=null;
  const draftKey=prefix+id+":call-draft";

  function status(message) {
    const target=body.querySelector("[data-call-status]");
    if(target) target.textContent=message;
  }
  function stopListening() {
    if(recognition) {
      recognition.onresult=null;recognition.onerror=null;recognition.onend=null;
      try { recognition.stop(); } catch {}
      try { recognition.abort?.(); } catch {}
      recognition=null;
    }
    try { window.AsikonAndroid?.stopListening?.(); } catch {}
  }
  function stopSpeech() {
    try { window.AsikonAndroid?.stopSpeaking?.(); } catch {}
    try { window.speechSynthesis?.cancel(); } catch {}
  }
  function speakNative(text) {
    const bridge=window.AsikonAndroid;
    if(!bridge?.speak) return Promise.resolve(false);
    return new Promise(resolve=>{
      let settled=false;
      const finish=value=>{
        if(settled) return;
        settled=true;clearTimeout(timeout);
        resolve(value);
      };
      window.asikonNativeSpeechDone=()=>finish(true);
      window.asikonNativeSpeechError=()=>finish(false);
      const timeout=setTimeout(()=>finish(false),22000);
      try {
        if(!bridge.speak(String(text).slice(0,1200),langTag)) finish(false);
      } catch { finish(false); }
    });
  }
  async function speak(text) {
    stopSpeech();
    if(!text) return false;
    if(await speakNative(text)) return true;
    const engine=window.speechSynthesis;
    if(!engine || typeof SpeechSynthesisUtterance==="undefined") {
      status(say("No device voice is available. You can continue by typing.",
        "এই ডিভাইসে নির্বাচিত ভাষার ভয়েস নেই। লিখে উত্তর দিতে পারবে।"));
      return false;
    }
    let voices=engine.getVoices();
    if(!voices.length) {
      await new Promise(resolve=>setTimeout(resolve,180));
      voices=engine.getVoices();
    }
    const voice=voices.find(item=>String(item.lang||"").toLowerCase().startsWith(language));
    if(!voice) {
      status(say("No "+language+" voice is installed. Continue by typing.",
        "বাংলা ভয়েস পাওয়া যায়নি। লিখে উত্তর দিতে পারবে।"));
      return false;
    }
    return new Promise(resolve=>{
      const utterance=new SpeechSynthesisUtterance(String(text).slice(0,1200));
      utterance.lang=langTag;utterance.voice=voice;
      utterance.onend=()=>resolve(true);
      utterance.onerror=()=>resolve(false);
      try { engine.speak(utterance); } catch { resolve(false); }
    });
  }
  function listen(onResult) {
    stopListening();
    if(muted) { status(say("Unmute the microphone first.","আগে মাইক্রোফোন চালু করো।"));return false; }
    if(window.AsikonAndroid?.startListening) {
      window.asikonNativeSpeechResult=text=>{
        stopListening();
        if(text) onResult(String(text).slice(0,1500));
      };
      window.asikonNativeSpeechError=()=>{
        stopListening();
        status(say("Speech recognition is unavailable. Type your answer instead.",
          "ভয়েসে উত্তর নেওয়া যাচ্ছে না। লিখে উত্তর দাও।"));
      };
      try { window.AsikonAndroid.startListening(langTag);return true; }
      catch { status("Microphone unavailable. Type your answer.");return false; }
    }
    const Engine=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Engine) {
      status(say("Speech recognition is unavailable in this browser. Type your answer.",
        "এই ব্রাউজারে ভয়েস ইনপুট নেই। লিখে উত্তর দাও।"));
      return false;
    }
    try {
      recognition=new Engine();
      recognition.lang=langTag;recognition.continuous=false;recognition.interimResults=false;
      recognition.onresult=event=>{
        const text=event.results?.[event.results.length-1]?.[0]?.transcript?.trim();
        stopListening();
        if(text) onResult(text.slice(0,1500));
      };
      recognition.onerror=()=>{
        stopListening();
        status(say("Microphone or speech recognition unavailable. Type your answer.",
          "মাইক্রোফোন বা ভয়েস ইনপুট পাওয়া যাচ্ছে না। লিখে উত্তর দাও।"));
      };
      recognition.start();
      status(say("Listening…","শুনছি…"));
      return true;
    } catch {
      stopListening();status("Microphone unavailable. Type your answer.");return false;
    }
  }
  function append(role,text,assessment=null) {
    transcript.push({role,text:String(text||"")});
    const log=body.querySelector("[data-call-transcript]");
    if(log) {
      const item=document.createElement("p");
      item.className="pilot-turn pilot-"+role;
      item.textContent=(role==="assistant"?"Asikon: ":"You: ")+String(text||"");
      log.append(item);
      if(assessment && assessment.status && assessment.status!=="not_assessed") {
        const badge=document.createElement("small");
        badge.className="pilot-assessment";
        badge.textContent=assessment.status==="correct"
          ? say("Checked: correct","যাচাই: সঠিক")
          : assessment.status==="incorrect"
            ? say("Needs another try","আবার অনুশীলন দরকার")
            : say("Needs clarification","আরও ব্যাখ্যা দরকার");
        log.append(badge);
      }
      log.scrollTop=log.scrollHeight;
    }
  }
  function progressText() {
    const checked=evidence.length;
    const correct=evidence.filter(item=>item.status==="correct").length;
    const revisit=evidence.filter(item=>item.status!=="correct").length;
    return say(
      "Checked answers: "+checked+" · Correct: "+correct+" · Revisit: "+revisit,
      "যাচাই করা উত্তর: "+checked+" · সঠিক: "+correct+" · আবার চর্চা: "+revisit
    );
  }
  function renderIntro() {
    body.innerHTML=
      '<p class="small">15 minutes · Bengali / English · no Asikon audio recording</p>'+
      '<p>'+esc(say("Your teacher will revisit unfinished work first, then ask one question at a time.",
        "শিক্ষক প্রথমে আগের অসম্পূর্ণ কাজ দেখবেন, এরপর একবারে একটি করে প্রশ্ন করবেন।"))+'</p>'+
      '<p class="small">'+esc(say(
        "AI data notice: your transcribed answers and limited study context may be sent to Google Gemini first and Groq if Gemini is unavailable. Google states that Gemini Free-tier content may be used to improve its products. Asikon does not intentionally send your profile name, email or account ID; obvious email, Bangladesh mobile and UUID patterns are removed. Do not include identifying or sensitive details. Android/browser speech services may process audio under their own provider settings.",
        "AI ডেটা ব্যবহারের তথ্য: তোমার কথার টেক্সট ও সীমিত পড়াশোনার তথ্য Google Gemini কনফিগার করা থাকলে সেটি আগে ব্যবহার হবে; প্রয়োজন হলে Groq fallback হবে। একটি provider-এর key থাকলে শুধু সেটিই ব্যবহার হবে। Google জানিয়েছে, Gemini Free-tier-এর কনটেন্ট তাদের পণ্য উন্নত করতে ব্যবহার হতে পারে। Asikon ইচ্ছাকৃতভাবে তোমার প্রোফাইলের নাম, ইমেইল বা অ্যাকাউন্ট আইডি পাঠায় না; পরিচিত ইমেইল, বাংলাদেশের মোবাইল নম্বর ও UUID প্যাটার্ন মুছে দেওয়া হয়। উত্তরে পরিচয় প্রকাশ করে এমন বা সংবেদনশীল তথ্য দিও না। Android/ব্রাউজারের speech service তাদের নিজস্ব সেটিংস অনুযায়ী অডিও প্রক্রিয়া করতে পারে।"
      ))+'</p>'+
      '<label class="check-label"><input type="checkbox" data-call-consent> '+
      esc(say("I have read the AI provider notice and agree to send my transcribed answers and limited study context to these providers for this study call. I also agree to use microphone and device speech services. Text answers are always available.",
        "আমি AI provider-এর তথ্য পড়েছি এবং এই স্টাডি কলের জন্য আমার কথার টেক্সট ও সীমিত পড়াশোনার তথ্য এসব provider-কে পাঠাতে সম্মতি দিচ্ছি। মাইক্রোফোন ও ডিভাইসের speech service ব্যবহারেরও সম্মতি দিচ্ছি। চাইলে লিখেও উত্তর দিতে পারব।"))+
      '</label>'+
      '<label>'+esc(say("Test answer","পরীক্ষামূলক উত্তর"))+
      '<input maxlength="200" data-test-answer placeholder="'+esc(say("Say a short sentence","একটি ছোট বাক্য বলো"))+'"></label>'+
      '<div class="pilot-actions"><button type="button" data-test-audio>'+esc(say("Test mic & speaker","মাইক ও স্পিকার পরীক্ষা"))+'</button>'+
      '<button type="button" class="primary" data-start-call>'+esc(say("Start study call","স্টাডি কল শুরু"))+'</button></div>'+
      '<output data-call-status role="status"></output>';
    request("voice-session",undefined,"GET").then(result=>{
      const remaining=(Number(result.usage?.voice_remaining_seconds)||0)>=900?1:0;
      status(say("Daily study calls remaining: "+remaining,"আজকের বাকি স্টাডি কল: "+remaining));
    }).catch(()=>{});
    body.querySelector("[data-test-audio]").onclick=async()=>{
      const field=body.querySelector("[data-test-answer]");
      status(say("Testing the speaker…","স্পিকার পরীক্ষা হচ্ছে…"));
      const played=await speak(say("Asikon study call is ready. Please say one short sentence.",
        "আসিকন স্টাডি কল প্রস্তুত। একটি ছোট বাক্য বলো।"));
      if(!played) status(say("No matching voice found. You can still type answers.",
        "নির্বাচিত ভাষার ভয়েস পাওয়া যায়নি। লিখে উত্তর দিতে পারবে।"));
      listen(text=>{field.value=text;status(say("Microphone test passed.","মাইক্রোফোন পরীক্ষা সফল হয়েছে।"));});
    };
    body.querySelector("[data-start-call]").onclick=startCall;
  }
  function renderActive() {
    const speakerButton=window.AsikonAndroid?.setSpeakerEnabled
      ? '<button type="button" data-speaker>Speaker on</button>' : "";
    body.innerHTML=
      '<p class="pilot-call-live"><strong>'+esc(say("LIVE STUDY SESSION","লাইভ স্টাডি সেশন"))+'</strong> <time data-call-timer>15:00</time></p>'+
      '<p data-call-mode class="small">'+esc(guided?say("Guided practice","গাইডেড অনুশীলন"):say("AI teacher","AI শিক্ষক"))+'</p>'+
      '<div data-call-transcript class="pilot-transcript" role="log" aria-live="polite"></div>'+
      '<p data-call-progress class="small">'+esc(progressText())+'</p>'+
      '<label>'+esc(say("Your answer","তোমার উত্তর"))+
      '<textarea maxlength="1500" data-call-answer rows="3" placeholder="'+esc(say("Type or speak your answer…","লিখে অথবা বলে উত্তর দাও…"))+'"></textarea></label>'+
      '<div class="pilot-actions"><button type="button" data-listen>'+esc(say("Speak answer","বলে উত্তর দাও"))+'</button>'+
      '<button type="button" class="primary" data-send>'+esc(say("Send answer","উত্তর পাঠাও"))+'</button>'+
      speakerButton+
      '<button type="button" data-mute>'+esc(say("Mute mic","মাইক বন্ধ"))+'</button>'+
      '<button type="button" data-end-call>'+esc(say("End & review","শেষ করে সারাংশ দেখো"))+'</button></div>'+
      '<p data-summary-notice class="small" aria-live="polite"></p><output data-call-status role="status"></output>';
    body.querySelector("[data-listen]").onclick=()=>{
      listen(text=>{
        const field=body.querySelector("[data-call-answer]");
        if(field) {field.value=text;field.focus();}
        status(say("Answer captured. Review it and press Send.","উত্তর পাওয়া গেছে। দেখে Send চাপো।"));
      });
    };
    body.querySelector("[data-send]").onclick=sendAnswer;
    const speaker=body.querySelector("[data-speaker]");
    if(speaker) speaker.onclick=()=>{
      speakerEnabled=!speakerEnabled;
      window.AsikonAndroid?.setSpeakerEnabled?.(speakerEnabled);
      speaker.textContent=speakerEnabled?say("Speaker on","স্পিকার চালু"):say("Speaker off","স্পিকার বন্ধ");
    };
    body.querySelector("[data-mute]").onclick=()=>{
      muted=!muted;
      if(muted) stopListening();
      const button=body.querySelector("[data-mute]");
      button.textContent=muted?say("Unmute mic","মাইক চালু"):say("Mute mic","মাইক বন্ধ");
      status(muted?say("Microphone muted.","মাইক্রোফোন বন্ধ।"):say("Microphone ready.","মাইক্রোফোন প্রস্তুত।"));
    };
    body.querySelector("[data-end-call]").onclick=endAndReview;
  }
  function updateTimer() {
    const left=remainingCallSeconds(deadline,Date.now());
    const timerNode=body.querySelector("[data-call-timer]");
    if(timerNode) timerNode.textContent=String(Math.floor(left/60)).padStart(2,"0")+":"+String(left%60).padStart(2,"0");
    if(left<=60&&!summaryRequested) beginSummary();
    if(left<=0) endAndReview();
  }
  function fallbackSummary() {
    const answers=transcript.filter(item=>item.role==="user" && item.text.trim()).map(item=>item.text);
    return {
      learned:answers.length ? answers.slice(-2).join(" / ").slice(0,650) : say("You started the topic but no answer was recorded.","তুমি টপিক শুরু করেছ, তবে কোনো উত্তর রেকর্ড হয়নি।"),
      difficulty:evidence.some(item=>item.status!=="correct")
        ? say("Revisit the question marked for another try.","যে প্রশ্নে আবার অনুশীলন দরকার, সেটি পুনরায় দেখো।")
        : say("No specific difficulty was confirmed; check your understanding with one more example.","নির্দিষ্ট দুর্বলতা নিশ্চিত হয়নি; আরেকটি উদাহরণে বোঝাপড়া যাচাই করো।"),
      next_task:practice?.prompt
        ? say("Retry this practice question: "+practice.prompt,"এই অনুশীলনটি আবার করো: "+practice.prompt)
        : say("Review "+topic+" and solve one new example."," "+topic+" আবার দেখে একটি নতুন উদাহরণ সমাধান করো।")
    };
  }
  async function generateSummary() {
    if(summaryBusy) return;
    summaryBusy=true;
    try {
      const result=await request("voice-session",{
        action:"summary",voice_session_id:voiceSessionId,topic,language,
        transcript:transcript.slice(-30).map(item=>({role:item.role,content:item.text}))
      });
      if(result?.ai_summary) {
        draft.learned=result.learned||draft.learned;
        draft.difficulty=result.difficulty||draft.difficulty;
        draft.next_task=result.next_task||draft.next_task;
      } else {
        draft={...draft,...fallbackSummary()};
      }
      if(result?.progress) {
        const count=Math.max(0,Number(result.progress.checked)||0);
        const correct=Math.max(0,Number(result.progress.correct)||0);
        const revisit=Math.max(0,Number(result.progress.revisit)||0);
        const progress=body.querySelector("[data-call-progress]");
        if(progress) progress.textContent=say(
          "Checked answers: "+count+" · Correct: "+correct+" · Revisit: "+revisit,
          "যাচাই করা উত্তর: "+count+" · সঠিক: "+correct+" · আবার চর্চা: "+revisit
        );
      }
    } catch {
      draft={...draft,...fallbackSummary()};
    } finally {
      summaryBusy=false;
      write(draftKey,draft);
    }
  }
  function beginSummary() {
    if(summaryRequested) return;
    summaryRequested=true;
    const notice=body.querySelector("[data-summary-notice]");
    if(notice) notice.textContent=say("Preparing your 14-minute study summary…","১৪ মিনিটের সারাংশ তৈরি হচ্ছে…");
    generateSummary();
  }
  async function sendAnswer() {
    if(!active || disposed) return;
    const field=body.querySelector("[data-call-answer]");
    const answer=String(field?.value||"").trim();
    if(!answer) {status(say("Write or speak an answer first.","আগে লিখে বা বলে উত্তর দাও।"));return;}
    if(answer.length>1500) {status("Keep your answer under 1,500 characters.");return;}
    stopListening();stopSpeech();
    if(field) field.value="";
    append("user",answer);
    turn++;
    const requestId=crypto.randomUUID();
    let reply="",assessment=null;
    if(!guided) {
      try {
        const result=await request("voice-turn",{
          request_id:requestId,content:answer,history:transcript.slice(-24,-1).map(item=>({role:item.role,content:item.text})),
          voice_session_id:voiceSessionId,language
        });
        reply=result.reply;assessment=result.assessment||null;
        if(assessment && ["correct","incorrect","unclear"].includes(assessment.status)) {
          evidence.push({status:assessment.status,concept:assessment.concept||""});
        }
      } catch(error) {
        if(error.status===429 || error.status===503) {
          guided=true;
          const label=body.querySelector("[data-call-mode]");
          if(label) label.textContent=say("Guided practice · AI free quota unavailable","গাইডেড অনুশীলন · AI ফ্রি কোটা আপাতত নেই");
          reply=guidedTutorReply({answer,topic,practice,turn,language});
        } else {
          status(say("Connection interrupted. Your answer is in this session; retry when online.",
            "সংযোগ বিচ্ছিন্ন হয়েছে। অনলাইনে ফিরে আবার চেষ্টা করো।"));
          return;
        }
      }
    } else {
      reply=guidedTutorReply({answer,topic,practice,turn,language});
    }
    if(!reply) reply=guidedTutorReply({answer,topic,practice,turn,language});
    append("assistant",reply,assessment);
    const progress=body.querySelector("[data-call-progress]");
    if(progress) progress.textContent=progressText();
    await speak(reply);
    if(active) status(say("Your turn. Speak or type an answer.","এবার তোমার পালা। বলে অথবা লিখে উত্তর দাও।"));
  }
  async function startCall() {
    const consent=body.querySelector("[data-call-consent]");
    if(!consent?.checked) {status(say("Please accept the microphone and speech information first.","আগে মাইক্রোফোন ও ভয়েস ব্যবহারের সম্মতি দাও।"));return;}
    if(window.AsikonAndroid?.hasMicrophonePermission && !window.AsikonAndroid.hasMicrophonePermission()) {
      status(say("Enable microphone access in Call setup, then start the study call again.","Call setup থেকে মাইক্রোফোন অনুমতি চালু করে আবার কল শুরু করো।"));
      return;
    }
    const start=body.querySelector("[data-start-call]");
    if(start) start.disabled=true;
    status(say("Preparing your study call…","স্টাডি কল প্রস্তুত হচ্ছে…"));
    try {
      const reservation=await request("voice-session",{
        action:"start",consent:true,request_id:crypto.randomUUID(),topic_id:topicId
      });
      voiceSessionId=reservation.voice_session_id;
      startedAt=Date.now();
      deadline=startedAt+900000;
      active=true;window.AsikonAndroid?.voiceStarted?.();
      renderActive();
      timer=setInterval(updateTimer,1000);
      const firstPrompt="Please begin my study call. First ask about my most recent unfinished task or difficulty from prior work. If none exists, ask one short question about "+topic+". Do not give the answer."
      try {
        const result=await request("voice-turn",{
          request_id:crypto.randomUUID(),content:firstPrompt,history:[],
          voice_session_id:voiceSessionId,language
        });
        append("assistant",result.reply);
        await speak(result.reply);
      } catch(error) {
        if(error.status===429 || error.status===503) {
          guided=true;
          const label=body.querySelector("[data-call-mode]");
          if(label) label.textContent=say("Guided practice · AI free quota unavailable","গাইডেড অনুশীলন · AI ফ্রি কোটা আপাতত নেই");
          const question=guidedTutorReply({topic,practice,turn:0,language});
          append("assistant",question);await speak(question);
        } else throw error;
      }
      status(say("Call started. You can speak or type.","কল শুরু হয়েছে। বলে অথবা লিখে উত্তর দাও।"));
    } catch(error) {
      active=false;window.AsikonAndroid?.voiceEnded?.();
      if(timer) clearInterval(timer);timer=null;
      if(voiceSessionId) request("voice-session",{action:"end",voice_session_id:voiceSessionId}).catch(()=>{});
      status(error.message||say("Could not start the call.","কল শুরু করা যায়নি।"));
      if(start) start.disabled=false;
    }
  }
  async function endAndReview() {
    if(!active && body.querySelector("[data-save-call]")) return;
    active=false;
    if(timer) clearInterval(timer);timer=null;
    stopListening();stopSpeech();window.AsikonAndroid?.voiceEnded?.();
    if(!summaryRequested) await generateSummary();
    else if(summaryBusy) {
      const started=Date.now();
      while(summaryBusy && Date.now()-started<8000) await new Promise(resolve=>setTimeout(resolve,100));
      if(summaryBusy) draft={...draft,...fallbackSummary()};
    }
    renderReview();
  }
  const nativeEndHandler=()=>{if(active) endAndReview();};
  window.asikonEndStudyCall=nativeEndHandler;
  function renderReview() {
    const fallback=fallbackSummary();
    draft={
      learned:draft.learned||fallback.learned,
      difficulty:draft.difficulty||fallback.difficulty,
      next_task:draft.next_task||fallback.next_task
    };
    write(draftKey,draft);
    const counts=progressText();
    body.innerHTML=
      '<p class="small">'+esc(say("Session complete · review before saving","সেশন শেষ · সেভ করার আগে দেখে নাও"))+'</p>'+
      '<p class="pilot-call-progress">'+esc(counts)+'</p>'+
      '<label>'+esc(say("What you understood","যা বুঝেছ"))+'<textarea maxlength="650" rows="3" data-review="learned">'+esc(draft.learned)+'</textarea></label>'+
      '<label>'+esc(say("What needs more practice","যেখানে আরও চর্চা দরকার"))+'<textarea maxlength="650" rows="3" data-review="difficulty">'+esc(draft.difficulty)+'</textarea></label>'+
      '<label>'+esc(say("Tomorrow’s specific task","আগামীকালের নির্দিষ্ট কাজ"))+'<textarea maxlength="240" rows="2" data-review="next_task">'+esc(draft.next_task)+'</textarea></label>'+
      '<button type="button" class="primary" data-save-call>'+esc(say("Approve & save","অনুমোদন করে সেভ"))+'</button>'+
      '<output data-call-status role="status"></output>';
    body.querySelectorAll("[data-review]").forEach(field=>{
      field.oninput=()=>{draft[field.dataset.review]=field.value;write(draftKey,draft);};
    });
    body.querySelector("[data-save-call]").onclick=saveSummary;
  }
  async function saveSummary() {
    const button=body.querySelector("[data-save-call]");
    if(button) button.disabled=true;
    try {
      for(const key of ["learned","difficulty","next_task"]) {
        const field=body.querySelector('[data-review="'+key+'"]');
        draft[key]=String(field?.value||"").trim();
      }
      if(!draft.learned || !draft.difficulty || !draft.next_task) throw new Error("Complete all three summary fields.");
      const summary="Understood: "+draft.learned+"\nNeeds practice: "+draft.difficulty+"\nTomorrow: "+draft.next_task;
      await request("voice-session",{
        action:"complete",voice_session_id:voiceSessionId,topic_id:topicId,summary:summary.slice(0,1200),next_task:draft.next_task,approved:true
      },"PATCH");
      summarySaved=true;localStorage.removeItem(draftKey);
      body.innerHTML='<p><strong>'+esc(say("Your study summary and tomorrow’s task are saved.","তোমার সারাংশ ও আগামীকালের কাজ সেভ হয়েছে।"))+'</strong></p>'+
        '<p>'+esc(say("Your next call will begin from this task.","পরের কলটি এই কাজ থেকেই শুরু হবে।"))+'</p>'+
        '<button type="button" data-done-call>'+esc(say("Done","সম্পন্ন"))+'</button>';
      body.querySelector("[data-done-call]").onclick=()=>dialog.close();
} catch(error) {
      status(error.message||"Could not save the summary. Please retry.");
      if(button) button.disabled=false;
    }
  }

  const cancelHandler=event=>{
    if(active) {event.preventDefault();endAndReview();}
  };
  const pageHideHandler=()=>{if(active) endAndReview();};
  dialog.addEventListener("cancel",cancelHandler);
  window.addEventListener("pagehide",pageHideHandler);
  closeButton.onclick=()=>{
    if(active) endAndReview();
    else dialog.close();
  };
  dialog.onclose=()=>{
    stopPilot();
    onClose();
  };
  disposeCurrent=()=>{
    if(disposed) return;
    disposed=true;
    if(timer) clearInterval(timer);
    stopListening();stopSpeech();
    window.AsikonAndroid?.voiceEnded?.();
    window.removeEventListener("pagehide",pageHideHandler);
    dialog.removeEventListener("cancel",cancelHandler);
    if(window.asikonEndStudyCall===nativeEndHandler) delete window.asikonEndStudyCall;
    if(voiceSessionId && !summarySaved) {
      request("voice-session",{action:"end",voice_session_id:voiceSessionId},"PATCH").catch(()=>{});
    }
  };
  renderIntro();
}
