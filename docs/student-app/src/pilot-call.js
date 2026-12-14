// Free, turn-based voice calls: Android SpeechRecognizer + native TTS + Asikon's free text-model cascade.
// Raw microphone audio is never uploaded to Asikon; only the student's approved spoken transcript is sent to /api/voice-turn.
import {escapeText as esc, localDate} from './core.js';

const prefix = 'asikon-guided:';
const CONSENT_VERSION = 'free-voice-v1';
const read = key => JSON.parse(localStorage.getItem(key) || 'null');
const write = (key,value) => localStorage.setItem(key,JSON.stringify(value));
const prefs = id => read(prefix+id+':prefs') || {lang:'en',tone:'Teacher'};
const consentKey = id => prefix+id+':voice-consent';
const options = (values,current) => values.map(([v,label])=>'<option value="'+v+'" '+(current===v?'selected':'')+'>'+label+'</option>').join('');

export function hasVoiceConsent(id) {
  return localStorage.getItem(consentKey(id)) === CONSENT_VERSION;
}
export function revokeVoiceConsent(id) {
  localStorage.removeItem(consentKey(id));
}
export function pilotSettings(id) {
  const {lang,tone}=prefs(id);
  return '<label>Check-in language<select data-pilot-pref="lang">'+options([['en','English'],['bn','বাংলা']],lang)+'</select></label><label>Conversation style<select data-pilot-pref="tone">'+options(['Friend','Teacher','Supervisor'].map(x=>[x,x]),tone)+'</select></label><button type="button" data-pilot-test>Test reminder in 2 minutes</button>';
}
export function bindPrefs(root,id,notify) {
  root.querySelectorAll('[data-pilot-pref]').forEach(el=>el.onchange=()=>write(prefix+id+':prefs',{...prefs(id),[el.dataset.pilotPref]:el.value}));
  root.querySelectorAll('[data-pilot-test]').forEach(el=>el.onclick=()=>{
    if(window.AsikonAndroid?.testReminder?.(id)){notify("Test notification scheduled for two minutes from now.");return;}
    write(prefix+id+':test',Date.now()+120000);
    notify('Test scheduled. Keep this tab open for two minutes.');
  });
}
export function consumeTest(id) {
  const key=prefix+id+':test', due=read(key);
  if(!due || due>Date.now()) return false;
  localStorage.removeItem(key); return Date.now()-due<120000;
}
export function pilotDialog() {
  return '<dialog id="voice-checkin-dialog" class="voice-checkin-dialog" aria-label="Asikon free AI voice call"><div data-pilot-body></div></dialog>';
}
export async function flushPilot(client,id) {
  const start=prefix+id+':pending:';
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith(start))) {
    const note=read(key);
    if(!note) continue;
    const result = typeof note === 'string'
      ? await client.from('asikon_notes').upsert({user_id:id,source_key:key.slice(start.length),content:note},{onConflict:'user_id,source_key'})
      : await client.rpc('asikon_save_guided_review',{p_call:note.call,p_topic:note.topicId,p_content:note.content,p_task:note.task});
    if(result.error)throw result.error;
    if(JSON.stringify(read(key))===JSON.stringify(note)) localStorage.removeItem(key);
  }
}
let dispose=()=>{};
export function stopPilot(){dispose();dispose=()=>{};}

export function bindPilot(dialog,{id,zone,topic,topicId,questions=[],attempts=[],notes=[],client,askTutor,onClose=()=>{}}) {
  stopPilot();
  let timer=null, recognition=null, deadline=0, day='', closed=false, callState='ready';
  let consentAccepted=hasVoiceConsent(id), permissionPending=false, starting=false, muted=false, speakerEnabled=true;
  let busy=false, scored=false, warned=false, turn=0, currentPrompt='', nativeCallActive=false, manualMode=false;
  const ticketKey=prefix+id+':call-ticket';
  const draftKey=prefix+id+':draft';
  const ticket=read(ticketKey);
  const callId=ticket && ticket.until>Date.now()?ticket.id:crypto.randomUUID();
  const lastAttempt=(attempts||[]).filter(a=>a.topic_id===topicId).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0];
  const startIndex=Math.max(0,(questions||[]).findIndex(q=>q.id===lastAttempt?.question_id));
  let questionIndex=lastAttempt?.correct ? startIndex+1 : startIndex;
  const practice=()=>questions?.length?questions[questionIndex%questions.length]:null;
  const body=dialog.querySelector('[data-pilot-body]');
  const {lang,tone}=prefs(id), bn=lang==='bn', langTag=bn?'bn-BD':'en-US';
  const say=(en,b)=>bn?b:en;
  const cloudNote=notes?.find(n=>n.source_key?.startsWith('guided-'));
  const previous=cloudNote && cloudNote.source_key.slice(7)>=(read(prefix+id+':lastDay')||'') ? cloudNote.content : read(prefix+id+':last');
  let draft=(ticket && ticket.until>Date.now() && read(draftKey))||{learned:'',difficulty:'',next:'',rating:''};
  const fields=[['learned',say('What I learned','আমি যা শিখেছি')],['difficulty',say('Still difficult','যা এখনো কঠিন')],['next',say('Next practice task','পরবর্তী অনুশীলন')]];
  const consentCopy=say(
    "Free voice-call consent: your phone's speech-recognition service may process microphone audio. Asikon does not record or store raw audio. The spoken words are transcribed on your device/service; only the transcript, topic and study question are sent to Asikon's AI providers (Gemini, then Groq, then verified Cloudflare Workers AI) to create replies. Google may use content sent through Gemini's free tier to improve its products. Do not share passwords, health details or other sensitive personal information. You can revoke this consent at any time. You can also end the call and use text-only study tools.",
    "ফ্রি ভয়েস কলের সম্মতি: আপনার ফোনের speech-recognition service মাইক্রোফোনের অডিও প্রক্রিয়া করতে পারে। Asikon কাঁচা অডিও রেকর্ড বা সংরক্ষণ করে না। কথার লিখিত রূপ, বিষয় ও পড়াশোনার প্রশ্ন Asikon-এর AI provider-এ (প্রথমে Gemini, এরপর Groq, তারপর যাচাইকৃত Cloudflare Workers AI) পাঠানো হয় উত্তর তৈরির জন্য। Gemini-র ফ্রি টিয়ারে পাঠানো তথ্য Google তাদের পণ্য উন্নত করতে ব্যবহার করতে পারে। পাসওয়ার্ড, স্বাস্থ্য-তথ্য বা সংবেদনশীল ব্যক্তিগত তথ্য বলবেন না। যেকোনো সময় এই সম্মতি বাতিল করতে পারবেন। চাইলে কল শেষ করে শুধু লিখে পড়াশোনা করতে পারবেন।"
  );

  function renderShell() {
    body.innerHTML =
      '<section class="call-page">' +
        '<header class="call-topbar">' +
          '<button type="button" class="call-fullscreen-button" data-pilot-close aria-label="Close call screen">×</button>' +
          '<div class="call-brand-lockup"><strong>ASIKON</strong><small>FREE AI VOICE TUTOR</small></div>' +
          '<span class="call-private"><i></i> FREE</span>' +
        '</header>' +
        '<main class="call-main">' +
          '<div class="dot-call-identity">' +
            '<div class="dot-call-avatar" aria-hidden="true"><span class="dot-call-bulb">✦</span><strong class="dot-mark-svg">A</strong></div>' +
            '<h2>Asikon AI Tutor</h2>' +
            '<p>'+esc(topic||'Your study topic')+' · '+say('15-minute study call','১৫ মিনিটের স্টাডি কল')+'</p>' +
          '</div>' +
          '<time class="call-timer" data-call-timer>15:00</time>' +
          '<div class="call-status-line"><span data-call-status>READY</span><p data-call-detail>'+say('Your free voice tutor is ready.','আপনার ফ্রি ভয়েস টিউটর প্রস্তুত।')+'</p></div>' +
          '<p class="call-live-question" data-question>'+say('Start a call to talk with Asikon.','Asikon-এর সঙ্গে কথা বলতে কল শুরু করুন।')+'</p>' +
          '<p class="call-live-transcript" data-call-transcript aria-live="polite"></p>' +
          '<div class="call-consent" data-call-consent '+(consentAccepted?'hidden':'')+'>' +
            '<label class="check-label"><input type="checkbox" data-provider-consent> <span>'+esc(consentCopy)+'</span></label>' +
          '</div>' +
          '<div class="call-precall-controls" data-precall>' +
            '<button type="button" class="call-start-button" data-start '+(consentAccepted?'':'disabled')+'>'+say('Start free voice call','ফ্রি ভয়েস কল শুরু করুন')+'</button>' +
            '<p class="call-privacy-note"><span class="call-lock-icon">✓</span>'+say('No paid AI API. Audio is not stored by Asikon.','কোনো পেইড AI API নয়। Asikon অডিও সংরক্ষণ করে না।')+'</p>' +
          '</div>' +
          '<div class="call-active-controls" data-active hidden>' +
            '<button type="button" class="call-control-button call-mute-button" data-call-mute aria-pressed="false"><span class="call-control-icon">🎙</span><span data-mute-label>'+say('Mute','মিউট')+'</span></button>' +
            '<button type="button" class="call-control-button call-speaker-button" data-call-speaker aria-pressed="true"><span class="call-control-icon">🔊</span><span data-speaker-label>'+say('Speaker','স্পিকার')+'</span></button>' +
            '<button type="button" class="call-control-button call-end-button" data-call-end data-end><span class="call-control-icon">✕</span><span>'+say('End call','কল শেষ')+'</span></button>' +
          '</div>' +
          '<div class="call-manual-reply" data-manual hidden>' +
            '<label>'+say('Voice input is unavailable. Type your reply instead.','ভয়েস ইনপুট পাওয়া যাচ্ছে না। এখানে উত্তর লিখুন।')+'<textarea data-answer-input maxlength="900"></textarea></label>' +
            '<button type="button" data-answer>'+say('Send reply','উত্তর পাঠান')+'</button>' +
          '</div>' +
          '<div class="call-summary-panel" data-summary hidden>' +
            '<div class="call-summary-heading"><span>'+say('CALL COMPLETE','কল শেষ')+'</span><strong>'+say('Review your study summary','আপনার পড়াশোনার সারাংশ দেখুন')+'</strong></div>' +
            fields.map(([key,label])=>'<label>'+esc(label)+'<textarea maxlength="900" data-field="'+key+'"></textarea></label>').join('') +
            '<button type="button" class="primary" data-save>'+say('Approve and save','অনুমোদন করে সংরক্ষণ করুন')+'</button>' +
            '<p data-save-status role="status"></p>' +
          '</div>' +
        '</main>' +
        '<footer class="call-footer"><span>'+say('Powered by free AI providers and your device voice services.','ফ্রি AI provider ও আপনার ডিভাইসের ভয়েস সার্ভিসে পরিচালিত।')+'</span><button type="button" data-revoke-consent>'+say('Privacy / consent','গোপনীয়তা / সম্মতি')+'</button></footer>' +
      '</section>';

    const consent=body.querySelector('[data-provider-consent]');
    const start=body.querySelector('[data-start]');
    if(consent) consent.onchange=()=>{start.disabled=!consent.checked;};
    if(start) start.onclick=()=>startFromUser();
    body.querySelector('[data-pilot-close]').onclick=()=>closeScreen();
    body.querySelector('[data-call-end]').onclick=()=>finishCall(say('Call ended. Review your summary.','কল শেষ হয়েছে। সারাংশ দেখে নিন।'));
    body.querySelector('[data-call-mute]').onclick=toggleMute;
    body.querySelector('[data-call-speaker]').onclick=toggleSpeaker;
    body.querySelector('[data-answer]').onclick=()=>submitTypedAnswer();
    body.querySelector('[data-save]').onclick=()=>saveSummary();
    body.querySelector('[data-revoke-consent]').onclick=()=>revokeConsent();
    body.querySelector('[data-answer-input]').onkeydown=event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();submitTypedAnswer();}};
    dialog.dataset.callState='ready';
  }

  function setStatus(state,detail) {
    callState=state;
    dialog.dataset.callState=state;
    const status=body.querySelector('[data-call-status]');
    const text=body.querySelector('[data-call-detail]');
    if(status) status.textContent=({ready:'READY',connecting:'CONNECTING',active:'LIVE CALL',ended:'CALL ENDED',error:'NEEDS ATTENTION'}[state]||state.toUpperCase());
    if(text) text.textContent=detail||'';
    const pre=body.querySelector('[data-precall]');
    const active=body.querySelector('[data-active]');
    const summary=body.querySelector('[data-summary]');
    if(pre) pre.hidden=!['ready','error'].includes(state);
    if(active) active.hidden=state!=='active';
    if(summary) summary.hidden=state!=='ended';
    const time=body.querySelector('[data-call-timer]');
    if(time) time.textContent=formatTimer(Math.max(0,Math.ceil((deadline-Date.now())/1000)));
  }
  function formatTimer(seconds) {
    const left=Math.max(0,seconds||0);
    return Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  }
  function setQuestion(text) {
    currentPrompt=String(text||'').slice(0,900);
    const node=body.querySelector('[data-question]');
    if(node) node.textContent=currentPrompt;
  }
  function showTranscript(text) {
    const node=body.querySelector('[data-call-transcript]');
    if(node) node.textContent=text?say('You: ','আপনি: ')+String(text).slice(0,420):'';
  }
  function showManual(message) {
    manualMode=true;
    const panel=body.querySelector('[data-manual]');
    if(panel) panel.hidden=false;
    if(message) setStatus(callState==='connecting'?'active':callState,message);
    body.querySelector('[data-answer-input]')?.focus?.();
  }
  function stopRecognition() {
    if(recognition){recognition.onresult=null;recognition.onerror=null;recognition.onend=null;try{recognition.abort();}catch{}recognition=null;}
    window.AsikonAndroid?.stopTutorSpeech?.();
  }
  function stopSpeech() {
    stopRecognition();
    window.speechSynthesis?.cancel?.();
    window.AsikonAndroid?.stopCallAudio?.();
    window.onTutorSpeech=null;
    window.onAsikonCallSpeechDone=null;
  }
  function listen() {
    if(closed||callState!=='active'||muted||busy||document.hidden)return;
    setStatus('active',say('Listening. Speak naturally.','শুনছি। স্বাভাবিকভাবে কথা বলুন।'));
    const bridge=window.AsikonAndroid;
    if(bridge?.listenTutor) {
      window.onTutorSpeech=value=>{
        if(closed||callState!=='active'||muted)return;
        if(!value){showManual(say('I could not hear that. Type your reply or try speaking again.','কথা বুঝতে পারিনি। লিখে উত্তর দিন অথবা আবার বলুন।'));return;}
        handleAnswer(value);
      };
      if(bridge.listenTutor(langTag))return;
    }
    const Engine=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Engine){showManual(say('Speech recognition is not available on this device.','এই ডিভাইসে speech recognition নেই।'));return;}
    try {
      const mic=recognition=new Engine();
      mic.lang=langTag;mic.interimResults=false;mic.continuous=false;
      mic.onresult=event=>{
        const value=event.results?.[0]?.[0]?.transcript||'';
        recognition=null;
        if(value)handleAnswer(value);else showManual(say('I could not hear that. Please type your reply.','কথা বুঝতে পারিনি। উত্তর লিখুন।'));
      };
      mic.onerror=()=>{recognition=null;showManual(say('Microphone or speech service unavailable. You can type your reply.','মাইক্রোফোন বা speech service পাওয়া যাচ্ছে না। লিখে উত্তর দিতে পারেন।'));};
      mic.onend=()=>{if(recognition===mic)recognition=null;};
      mic.start();
    } catch {recognition=null;showManual(say('Could not start speech recognition. Type your reply.','কথা শোনা শুরু করা যায়নি। উত্তর লিখুন।'));}
  }
  function speak(text) {
    if(closed||callState!=='active'||document.hidden)return;
    const message=String(text||'').trim().slice(0,900);
    if(!message){listen();return;}
    stopRecognition();
    setStatus('active',say('Asikon is speaking…','Asikon কথা বলছে…'));
    const bridge=window.AsikonAndroid;
    if(bridge?.speakCall) {
      window.onAsikonCallSpeechDone=success=>{
        if(closed||callState!=='active'||muted)return;
        if(success){listen();return;}
        speakInBrowser(message);
      };
      if(bridge.speakCall(message,langTag))return;
    }
    speakInBrowser(message);
  }
  function speakInBrowser(message) {
    const Engine=window.SpeechSynthesisUtterance;
    if(!Engine||!window.speechSynthesis){showManual(say('Your device has no available text-to-speech voice. Type your reply to continue.','ডিভাইসে text-to-speech voice নেই। লিখে উত্তর দিন।'));return;}
    try {
      const utterance=new Engine(message);utterance.lang=langTag;
      const voice=window.speechSynthesis.getVoices?.().find(item=>item.lang?.toLowerCase().startsWith(lang));
      if(voice)utterance.voice=voice;
      utterance.onend=()=>{if(!closed&&callState==='active'&&!muted)listen();};
      utterance.onerror=()=>showManual(say('Speech output is unavailable. You can continue by typing.','কণ্ঠে উত্তর দেওয়া যাচ্ছে না। লিখে চালিয়ে যান।'));
      window.speechSynthesis.cancel();window.speechSynthesis.speak(utterance);
    } catch {showManual(say('Speech output is unavailable. You can continue by typing.','কণ্ঠে উত্তর দেওয়া যাচ্ছে না। লিখে চালিয়ে যান।'));}
  }
  async function handleAnswer(value) {
    const answer=String(value||'').trim().slice(0,900);
    if(!answer||busy||closed||callState!=='active')return;
    busy=true;stopRecognition();showTranscript(answer);transcript.push({role:'student',text:answer});
    setStatus('active',say('Thinking…','ভাবছি…'));
    const answeredPrompt=currentPrompt;
    let next=questionText()||say('Can you give me an example?','একটি উদাহরণ দিতে পারবেন?');
    let practiceFeedback='';
    try {
      if(scored&&practice()&&topicId) {
        const requestId=crypto.randomUUID();
        const result=await client.rpc('asikon_submit_practice',{
          p_request:requestId,p_topic:topicId,p_question:practice().id,
          p_answer:answer.replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-2534))
        });
        if(result.error)throw result.error;
        if(result.data?.correct) {
          draft.learned=questionText();
          practiceFeedback='The authored practice checker marked the learner answer correct.';
          questionIndex++;
          next=say('Correct. ','সঠিক। ')+(questionText()||say('How would you explain your method?','আপনার পদ্ধতিটি কীভাবে বোঝাবেন?'));
        } else {
          draft.difficulty=questionText();
          practiceFeedback='The authored practice checker marked the learner answer incorrect. Give a supportive hint, not a grade.';
          next=say('Let us work through it. ','চলুন ধাপে ধাপে দেখি। ')+(practice()?.hint||'')+' '+(questionText()||'');
        }
      } else {
        if(turn%4===2)draft.difficulty=answer;else draft.learned=answer;
        scored=Boolean(practice());
      }

      if(askTutor) {
        try {
          const response=await askTutor({
            consent:true,call_id:callId,request_id:crypto.randomUUID(),language:lang,topic,
            question:(answeredPrompt+(practiceFeedback?'\n'+practiceFeedback:'')).slice(0,900),
            answer
          });
          if(response?.question)next=response.question;
          else setStatus('active',say('AI is unavailable right now. Continuing with guided study prompts.','AI এখন পাওয়া যাচ্ছে না। গাইডেড প্রশ্ন দিয়ে চালিয়ে যাচ্ছি।'));
        } catch {
          setStatus('active',say('AI connection is unavailable. Continuing with guided study prompts.','AI সংযোগ পাওয়া যাচ্ছে না। গাইডেড প্রশ্ন দিয়ে চালিয়ে যাচ্ছি।'));
        }
      }
      turn++;
      draft.next=String(next).slice(0,500);transcript.push({role:'tutor',text:String(next).slice(0,500)});
      write(draftKey,draft);
      if(Date.now()<deadline&&callState==='active'){setQuestion(next);speak(next);}
    } catch(error) {
      setStatus('active',error.message||say('Could not save this practice answer. You can continue.','উত্তরটি সংরক্ষণ করা যায়নি। চালিয়ে যেতে পারেন।'));
      showManual();
    } finally {busy=false;}
  }
  function questionText() {
    const q=practice();
    if(!q)return '';
    if(bn) {
      const bnQuestions={'fractions-1':'১/২ + ১/৩ কত? সরল ভগ্নাংশে লিখুন।','fractions-2':'২/৩ + ১/৬ কত?','decimals-1':'০.৩ × ০.২ কত?','decimals-2':'১.২ × ০.৫ কত?','percentages-1':'১৫০-এর ২০ শতাংশ কত?','percentages-2':'২০০-এর ১৫ শতাংশ কত?','linear-1':'২x + ৩ = ১১ হলে x কত?','linear-2':'৩x = ২১ হলে x কত?','ratios-1':'৬:৯ অনুপাত সরল করুন।','ratios-2':'১০:১৫ অনুপাত সরল করুন।'};
      if(bnQuestions[q.id])return bnQuestions[q.id];
    }
    return q.prompt||'';
  }
  function tick() {
    const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    const time=body.querySelector('[data-call-timer]');
    if(time)time.textContent=formatTimer(left);
    if(left<=60&&!warned) {
      warned=true;
      const reminder=say('One minute left. What will you practise next?','আর এক মিনিট বাকি। এরপর কী অনুশীলন করবেন?');
      draft.next=reminder;setQuestion(reminder);speak(reminder);
    }
    if(left===0)finishCall(say('Your 15-minute study call has ended. Review your summary.','আপনার ১৫ মিনিটের কল শেষ হয়েছে। সারাংশ দেখে নিন।'));
  }
  function beginNativeCall() {
    if(starting||closed||callState==='active'||callState==='ended')return;
    starting=true;setStatus('connecting',say('Starting your free voice call…','আপনার ফ্রি ভয়েস কল শুরু হচ্ছে…'));
    Promise.resolve(client.rpc('asikon_start_guided_call',{p_request:callId})).then(reserved=>{
      if(reserved?.error)throw reserved.error;
      if(closed||callState==='ended')return;
      const serverStart=Date.parse(reserved?.data)||Date.now();
      day=localDate(zone,new Date(serverStart));deadline=serverStart+900000;
      write(ticketKey,{id:callId,until:deadline});
      nativeCallActive=true;
      if(window.AsikonAndroid?.callStarted)window.AsikonAndroid.callStarted();
      if(window.AsikonAndroid?.setCallSpeakerEnabled)window.AsikonAndroid.setCallSpeakerEnabled(speakerEnabled);
      setStatus('active',say('Connected. Start speaking when you hear the question.','সংযোগ হয়েছে। প্রশ্ন শোনার পর কথা বলুন।'));
      timer=setInterval(tick,1000);tick();
      const intro={Teacher:say('Tell me one idea you learned about '+topic+'.',topic+' সম্পর্কে আজ একটি ধারণা বলুন।'),Friend:say('What did you enjoy learning about '+topic+'?',topic+' শিখতে কোন বিষয়টি ভালো লেগেছে?'),Supervisor:say('What progress did you make in '+topic+'?',topic+' বিষয়ে কী অগ্রগতি হয়েছে?')}[tone]||say('Tell me one thing you learned about '+topic+'.',topic+' সম্পর্কে একটি শেখা বিষয় বলুন।');
      const priorTask=previous?.split('Next practice task: ').pop().slice(0,240);
      const prompt=previous?say('How did the next step from your last check-in go? ','গত চেক-ইনের পরের কাজটি কেমন হলো? ')+priorTask:intro;
      setQuestion(prompt);speak(prompt);
    }).catch(error=>{
      if(!closed)setStatus('error',error?.message||say('Could not start the call. Please try again.','কল শুরু করা যায়নি। আবার চেষ্টা করুন।'));
    }).finally(()=>{starting=false;});
  }
  function requestMicrophoneAndStart() {
    if(closed||starting||callState==='active'||callState==='ended')return;
    const bridge=window.AsikonAndroid;
    if(bridge?.hasMicrophonePermission&&!bridge.hasMicrophonePermission()&&bridge.requestCallMicrophone) {
      permissionPending=true;setStatus('connecting',say('Please allow microphone access to start the call.','কল শুরু করতে মাইক্রোফোন ব্যবহারের অনুমতি দিন।'));
      const alreadyGranted=bridge.requestCallMicrophone();
      if(alreadyGranted){permissionPending=false;beginNativeCall();}
      return;
    }
    beginNativeCall();
  }
  async function startFromUser() {
    if(!consentAccepted) {
      const checkbox=body.querySelector('[data-provider-consent]');
      if(!checkbox?.checked){setStatus('error',say('Please accept the voice and AI privacy notice first.','প্রথমে ভয়েস ও AI গোপনীয়তার শর্তে সম্মতি দিন।'));return;}
      localStorage.setItem(consentKey(id),CONSENT_VERSION);
      consentAccepted=true;
      const panel=body.querySelector('[data-call-consent]');if(panel)panel.hidden=true;
    }
    requestMicrophoneAndStart();
  }
  function startSavedConsent() {
    if(!consentAccepted||closed)return;
    requestMicrophoneAndStart();
  }
  function submitTypedAnswer() {
    const input=body.querySelector('[data-answer-input]');
    const value=input?.value?.trim();
    if(!value)return;
    input.value='';handleAnswer(value);
  }
  function toggleMute() {
    muted=!muted;
    const button=body.querySelector('[data-call-mute]');
    if(button){button.classList.toggle('is-muted',muted);button.setAttribute('aria-pressed',String(muted));const label=button.querySelector('[data-mute-label]');if(label)label.textContent=muted?say('Unmute','আনমিউট'):say('Mute','মিউট');}
    if(muted){stopSpeech();setStatus('active',say('Microphone muted.','মাইক্রোফোন মিউট করা হয়েছে।'));}
    else listen();
  }
  function toggleSpeaker() {
    speakerEnabled=!speakerEnabled;
    const button=body.querySelector('[data-call-speaker]');
    if(button){button.classList.toggle('is-off',!speakerEnabled);button.setAttribute('aria-pressed',String(speakerEnabled));const label=button.querySelector('[data-speaker-label]');if(label)label.textContent=speakerEnabled?say('Speaker','স্পিকার'):say('Speaker off','স্পিকার বন্ধ');}
    window.AsikonAndroid?.setCallSpeakerEnabled?.(speakerEnabled);
  }
  function finishCall(message) {
    if(callState==='ended')return;
    permissionPending=false;
    clearInterval(timer);timer=null;stopSpeech();
    if(nativeCallActive){window.AsikonAndroid?.callEnded?.();nativeCallActive=false;}
    localStorage.removeItem(ticketKey);
    setStatus('ended',message||say('Call ended. Review your summary.','কল শেষ হয়েছে। সারাংশ দেখে নিন।'));
    const summary=body.querySelector('[data-summary]');if(summary)summary.hidden=false;
    const pre=body.querySelector('[data-precall]');if(pre)pre.hidden=true;
    const active=body.querySelector('[data-active]');if(active)active.hidden=true;
    const values={learned:draft.learned||transcriptSummary(),difficulty:draft.difficulty||'',next:draft.next||say('Review today’s topic again.','আজকের বিষয়টি আবার অনুশীলন করুন।')};
    body.querySelectorAll('[data-field]').forEach(field=>{field.value=values[field.dataset.field]||'';field.oninput=()=>{draft[field.dataset.field]=field.value;write(draftKey,draft);};});
    write(draftKey,{...draft,...values});
  }
  function transcriptSummary() {return (transcript||[]).filter(item=>item.role==='student').map(item=>item.text).slice(0,4).join('\n').slice(0,900);}
  const transcript=[];
  function closeScreen() {
    if(callState==='active'||callState==='connecting'){finishCall(say('Call ended. Review your summary.','কল শেষ হয়েছে। সারাংশ দেখে নিন।'));return;}
    dialog.close();
  }
  async function saveSummary() {
    const status=body.querySelector('[data-save-status]');
    const values=Object.fromEntries([...body.querySelectorAll('[data-field]')].map(field=>[field.dataset.field,field.value.trim()]));
    if(!fields.some(([key])=>values[key])){if(status)status.textContent=say('Add at least one summary note first.','অন্তত একটি সারাংশ লিখুন।');return;}
    const note=fields.map(([key,label])=>label+': '+(values[key]||'')).join('\n');
    const task=(values.next||'').slice(0,240);
    const key=prefix+id+':pending:guided-'+day;
    write(key,{content:note,call:callId,topicId:topicId||null,task});
    write(prefix+id+':last',note);write(prefix+id+':lastDay',day||localDate(zone));localStorage.removeItem(draftKey);
    if(status)status.textContent=say('Saved on this device. Syncing…','এই ডিভাইসে সংরক্ষিত হয়েছে। Sync হচ্ছে…');
    try {await flushPilot(client,id);if(status)status.textContent=say('Approved summary saved to your learning records.','অনুমোদিত সারাংশ আপনার learning record-এ সংরক্ষিত হয়েছে।');}
    catch {if(status)status.textContent=say('Saved on this device. Sync will retry when connected.','এই ডিভাইসে সংরক্ষিত হয়েছে। সংযোগ এলে আবার sync হবে।');}
  }
  function revokeConsent() {
    if(callState==='active'||callState==='connecting')finishCall(say('Call ended before changing privacy consent.','গোপনীয়তার সম্মতি পরিবর্তনের আগে কল শেষ করা হয়েছে।'));
    revokeVoiceConsent(id);consentAccepted=false;
    const panel=body.querySelector('[data-call-consent]');if(panel)panel.hidden=false;
    const checkbox=body.querySelector('[data-provider-consent]');if(checkbox)checkbox.checked=false;
    const start=body.querySelector('[data-start]');if(start){start.disabled=true;start.hidden=false;}
    const summary=body.querySelector('[data-summary]');if(summary)summary.hidden=true;
    setStatus('ready',say('Voice and AI consent was revoked. Agree again if you want to use voice calls.','ভয়েস ও AI সম্মতি বাতিল করা হয়েছে। কল ব্যবহার করতে চাইলে আবার সম্মতি দিন।'));
  }

  function disposeCall() {
    if(turn>0)write(draftKey,draft);
    closed=true;clearInterval(timer);timer=null;stopSpeech();
    if(nativeCallActive){window.AsikonAndroid?.callEnded?.();nativeCallActive=false;}
    if(permissionPending){window.AsikonAndroid?.stopTutorSpeech?.();permissionPending=false;}
    window.onAsikonCallPermission=null;
    window.onAsikonCallSpeechDone=null;
    window.onAsikonNativeCallTimeout=null;
    window.onTutorSpeech=null;
    document.removeEventListener('visibilitychange',visibility);
  }
  function visibility() {
    if(document.hidden&&callState==='active'){stopSpeech();setStatus('active',say('Call paused while Asikon is in the background. Return to continue.','Asikon background-এ থাকায় কল সাময়িক থেমেছে। চালিয়ে যেতে অ্যাপে ফিরুন।'));}
    else if(!document.hidden&&callState==='active'&&!muted)speak(currentPrompt);
  }
  document.addEventListener('visibilitychange',visibility);
  dispose=disposeCall;
  dialog.onclose=()=>{stopPilot();onClose();};
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeScreen();});
  renderShell();
  window.onAsikonNativeCallTimeout=()=>finishCall(say('Your 15-minute study call has ended. Review your summary.','আপনার ১৫ মিনিটের কল শেষ হয়েছে। সারাংশ দেখে নিন।'));
  window.onAsikonCallPermission=granted=>{
    if(closed||!permissionPending||callState==='ended')return;
    permissionPending=false;
    if(granted)beginNativeCall();
    else setStatus('error',say('Microphone permission was denied. Allow it in Android Settings to make a voice call.','মাইক্রোফোনের অনুমতি দেওয়া হয়নি। কল করতে Android Settings থেকে অনুমতি দিন।'));
  };
  return {autoStartIfRemembered:startSavedConsent};
}
