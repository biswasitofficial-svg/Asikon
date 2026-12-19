import {loadingWave} from './loading-wave.js';
// The browser owns speech. Only explicitly approved text enters the sync queue.
import {escapeText as esc, localDate, withTimeout} from './core.js';
const prefix = 'asikon-guided:';
const read = key => JSON.parse(localStorage.getItem(key) || 'null');
const write = (key,value) => localStorage.setItem(key,JSON.stringify(value));
const prefs = id => read(prefix+id+':prefs') || {lang:'en',tone:'Teacher'};
const options = (values,current) => values.map(([v,label])=>'<option value="'+v+'" '+(current===v?'selected':'')+'>'+label+'</option>').join('');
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
function callIcon(name) {
  const paths = {
    muted:'<path d="M3 3l18 18M9 9v2a3 3 0 0 0 5 2m1-3V5a3 3 0 0 0-5-2M5 11a7 7 0 0 0 11 5m3-5a7 7 0 0 1-.3 2M12 18v4m-4 0h8"/>',
    mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-4 0h8"/>',
    end:'<path d="M4 15c-1.7 0-2.4-2.1-1.1-3.2a14 14 0 0 1 18.2 0c1.3 1.1.6 3.2-1.1 3.2h-3.4l-1.1-2a10 10 0 0 0-7 0l-1.1 2H4Z"/>',
    chat:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.7-3.6A8.5 8.5 0 1 1 21 11.5Z"/>',
  };
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
}
export function pilotDialog() {
  return '<dialog id="voice-checkin-dialog" class="pilot-call" aria-labelledby="voice-title"><h2 id="voice-title">Study check-in</h2><div data-pilot-body></div><button type="button" data-pilot-close>Close</button></dialog>';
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
export function bindPilot(dialog,{id,zone,topic,topicId,questions,attempts,notes,client,loadStudyQuestions,askTutor,canPreview,canSpeak,askSpeech,onClose,startTimeoutMs=12000}) {
  stopPilot();
  dialog.classList.remove('pilot-call-fullscreen','pilot-call-starting');
  let timer,recognition,deadline,day,closed=false,providerConsent=false,speechTurn=0,startController,playbackTimer,diagnosticAudio,diagnosticSample,speechRequest;
  const ticketKey=prefix+id+':call-ticket';
  const ticket=read(ticketKey);
  const callId=ticket && ticket.until>Date.now()?ticket.id:crypto.randomUUID();
  const lastAttempt=attempts.filter(a=>a.topic_id===topicId).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0];
  const startIndex=Math.max(0,questions.findIndex(q=>q.id===lastAttempt?.question_id));
  let questionIndex=lastAttempt?.correct ? startIndex+1 : startIndex;
  const practice=()=>questions[questionIndex%questions.length];
  const body=dialog.querySelector('[data-pilot-body]');
  const stopSpeech=()=>{clearTimeout(playbackTimer);if(speechRequest){speechRequest.abort();speechRequest=null;}if(diagnosticSample){diagnosticSample.onended=null;diagnosticSample.onerror=null;diagnosticSample.pause();diagnosticSample=null;}if(diagnosticAudio){diagnosticAudio.close().catch(()=>{});diagnosticAudio=null;}speechTurn++;window.onTutorSpeech=null;window.onTutorSpeechError=null;window.onTutorPlayback=null;if(recognition){recognition.onerror=null;recognition.onresult=null;recognition.onend=null;recognition.abort();recognition=null;}window.speechSynthesis?.cancel();};
  const hidden=()=>{if(document.hidden){stopSpeech();window.AsikonAndroid?.stopTutorSpeech?.();}};
  document.addEventListener('visibilitychange',hidden);
  dispose=()=>{document.removeEventListener('visibilitychange',hidden);closed=true;startController?.abort();clearInterval(timer);stopSpeech();window.AsikonAndroid?.stopTutorSpeech?.();window.onTutorSpeech=null;};
  dialog.onclose=()=>{stopPilot();onClose();};
  dialog.querySelector('[data-pilot-close]').onclick=()=>dialog.close();
  const {lang,tone}=prefs(id), bn=lang==='bn', say=(en,b)=>bn?b:en;
  const langTag=bn?'bn-BD':'en-US';
  const previewPath={meenu:'/assets/voice-preview-meenu.mp3',nila:'/assets/voice-preview-nila.mp3'};
  const previewName={meenu:'মীনু',nila:'নীলা'};
  const preferenceKey=prefix+id+':voice-preview-choice';
  let previewEnabled=false,liveSpeechEnabled=false,previewChoice=read(preferenceKey)==='nila'?'nila':'meenu';
  const playVoicePreview=async(origin,output,onDone,onError,path)=>{
    stopSpeech();window.AsikonAndroid?.stopTutorSpeech?.();
    const signal=speechTurn;
    const alive=()=>signal===speechTurn&&!closed&&!document.hidden&&origin.isConnected;
    let finished=false;
    const end=success=>{
      if(finished||!alive())return;
      finished=true;diagnosticSample=null;
      output.textContent=success?onDone:onError;
    };
    try{
      const audio=diagnosticSample=new window.Audio(path);
      audio.onended=()=>end(true);audio.onerror=()=>end(false);
      await audio.play();
    }catch{end(false);}
  };
  const cloudNote=notes?.find(n=>n.source_key?.startsWith('guided-'));
  const previous=cloudNote && cloudNote.source_key.slice(7)>=(read(prefix+id+':lastDay')||'') ? cloudNote.content : read(prefix+id+':last');
  const draftKey=prefix+id+':draft';
  let draft=(ticket && ticket.until>Date.now() && read(draftKey))||{learned:'',difficulty:'',next:'',rating:''};
  const fields=[['learned','What I learned'],['difficulty','Still difficult'],['next','Next practice task']];
  function speak(message, after=null){
    stopSpeech();
    const turn=speechTurn;
    const alive=()=>turn===speechTurn && !closed && !document.hidden;
    const report=()=>{if(!after&&alive()&&body.querySelector('output'))body.querySelector('output').textContent=say('Voice unavailable. Read the question on screen.','ভয়েস শোনা যাচ্ছে না। স্ক্রিনে প্রশ্নটি পড়ুন।');};
    const engine=window.speechSynthesis;
    const Utterance=window.SpeechSynthesisUtterance;
    const maxPlaybackMs=Math.max(9000,message.length*110);
    const browserSpeak=(localOnly=false,nativeReason=null)=>{
      if(!alive())return;
      let voices=[];
      try{voices=engine?.getVoices?.()||[];}catch{/* Report unavailable below. */}
      const voice=voices.find(v=>v.lang.toLowerCase().split(/[-_]/)[0]===lang && (!localOnly || v.localService===true));
      // The Android fallback is device-local only. Do not select a remote voice
      // or a mismatched language after the device engine fails.
      if(!engine||!Utterance||(localOnly&&!voice)){
        report();if(after)after(nativeReason||'unavailable');return;
      }
      let finished=false;
      const done=reason=>{
        if(finished)return;
        finished=true;clearTimeout(playbackTimer);
        if(!alive())return;
        if(reason)report();
        if(after)after(reason);
      };
      try{
        const utterance=new Utterance(message);
        utterance.lang=langTag;if(voice)utterance.voice=voice;
        utterance.onend=()=>done(null);
        utterance.onerror=e=>done(e.error||'playback');
        playbackTimer=setTimeout(()=>{if(alive()){done('timeout');engine.cancel();}},maxPlaybackMs);
        engine.speak(utterance);
      }catch{done('playback');}
    };
    if(after&&window.AsikonAndroid?.speakTutorTurn){
      const token=String(turn);
      let settled=false;
      const finishNative=(success,reason)=>{
        if(settled||!alive())return;
        settled=true;clearTimeout(playbackTimer);window.onTutorPlayback=null;
        if(success){after(null);return;}
        window.AsikonAndroid?.stopTutorSpeech?.();
        browserSpeak(true,reason);
      };
      window.onTutorPlayback=(completed,success)=>{
        if(completed===token)finishNative(success,'native-playback');
      };
      playbackTimer=setTimeout(()=>finishNative(false,'native-timeout'),maxPlaybackMs);
      try{if(window.AsikonAndroid.speakTutorTurn(message,langTag,token)||settled)return;}
      catch{/* Use a matching local voice if the bridge cannot start. */}
      finishNative(false,'native-unavailable');
      return;
    }
    if(!after){
      window.onTutorSpeech=value=>{if(!value)report();};
      if(window.AsikonAndroid?.speakTutor?.(message,langTag))return;
    }
    browserSpeak();
  }
  function listen(field,onAnswer=null,onFailure=null){
    if(!providerConsent||closed||document.hidden)return;
    stopSpeech();window.AsikonAndroid?.stopTutorSpeech?.();
    const turn=speechTurn;
    let settled=false;
    const finish=(value,reason='no-speech')=>{
      if(settled||turn!==speechTurn||closed||document.hidden||!field.isConnected)return;
      settled=true;
      const text=typeof value==='string'?value.trim().slice(0,field.maxLength):'';
      if(!text){if(onFailure)onFailure(reason);else body.querySelector('output').textContent=say('Didn’t catch that. Try again, or type your answer.','শুনতে পাইনি। আবার চেষ্টা করুন অথবা লিখুন।');return;}
      field.value=text;
      field.dispatchEvent(new window.Event('input'));
      if(onAnswer)onAnswer();
    };
    if(window.AsikonAndroid?.listenTutor){
      window.onTutorSpeech=finish;
      window.onTutorSpeechError=reason=>finish("",reason);
      if(window.AsikonAndroid.listenTutor(langTag))return;
    }
    const Engine=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Engine){finish('','unavailable');return;}
    const mic=recognition=new Engine();mic.lang=langTag;mic.continuous=false;mic.interimResults=false;
    mic.onresult=e=>finish(e.results[0]?.[0]?.transcript);
    mic.onerror=e=>finish('',e.error||'unknown');
    mic.onend=()=>finish('');
    try{mic.start();}catch(e){finish('',e.name==='NotAllowedError'?'not-allowed':'audio-capture');}
  }
  function review(){
    clearInterval(timer);stopSpeech();window.AsikonAndroid?.stopTutorSpeech?.();
    body.innerHTML='<h3>Review your summary</h3>'+fields.map(([key,label])=>'<label>'+label+'<textarea maxlength="900" data-field="'+key+'">'+esc(draft[key])+'</textarea></label>').join('')+'<button data-save>Approve and save</button><output role="status"></output>';
    body.querySelectorAll('[data-field]').forEach(f=>f.oninput=()=>{draft[f.dataset.field]=f.value;write(draftKey,draft);});
    body.querySelector('[data-save]').onclick=async()=>{
      if(!fields.some(([k])=>draft[k].trim())){body.querySelector('output').textContent='Add a summary first.';return;}
      localStorage.removeItem(ticketKey);
      const note=fields.map(([k,l])=>l+': '+draft[k]).join('\n');
      const task=draft.next.trim().slice(0,240);
      write(prefix+id+':pending:guided-'+day,{content:note,call:callId,topicId:topicId||null,task});write(prefix+id+':last',note);write(prefix+id+':lastDay',day);localStorage.removeItem(draftKey);
      body.textContent='Summary saved on this device.';
      try{await flushPilot(client,id);body.textContent='Approved summary saved.';}catch{body.textContent='Saved on this device. Sync will retry when connected.';}
    };
  }
  async function session(){
    const start=body.querySelector('[data-start]');
    const startStatus=body.querySelector('[data-start-status]');
    const cancelStart=body.querySelector('[data-cancel-start]');
    if(!start||start.disabled||closed)return;
    providerConsent=body.querySelector('[data-provider-consent]')?.checked===true;
    start.disabled=true;
    dialog.classList.add('pilot-call-fullscreen','pilot-call-starting');
    cancelStart.hidden=false;
    start.setAttribute('aria-busy','true');
    startStatus.dataset.state='pending';
    startStatus.innerHTML=loadingWave+'<span>'+say('Starting check-in…','চেক-ইন চালু হচ্ছে…')+'</span>';
    // Unlock playback inside the Start gesture, before the network reservation.
    // This does not open the microphone or send user data.
    if(providerConsent && !window.AsikonAndroid?.speakTutorTurn && window.speechSynthesis && window.SpeechSynthesisUtterance){
      try {const cue=new window.SpeechSynthesisUtterance('•');cue.volume=0;window.speechSynthesis.speak(cue);}catch{/* Active call offers a user-initiated replay. */}
    }
    // Keep the same request ID through a timeout so a lost reply never uses a second call.
    const remember=until=>{try{write(ticketKey,{id:callId,until});}catch{/* This session can still use the in-memory request ID. */}};
    remember(Date.now()+900000);
    const controller=startController=new AbortController();
    const timeout='ASIKON_CALL_START_TIMEOUT';
    const readingRequest=loadStudyQuestions
      ? withTimeout(Promise.resolve().then(loadStudyQuestions),'Study questions unavailable',2000).catch(()=>[])
      : Promise.resolve([]);
    try {
      let request=client.rpc('asikon_start_guided_call',{p_request:callId});
      if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);
      const reserved=await withTimeout(request,timeout,startTimeoutMs);
      if(closed||!start.isConnected)return;
      if(reserved?.error)throw reserved.error;
      const startedAt=typeof reserved?.data==='string' ? Date.parse(reserved.data) : NaN;
      if(!Number.isFinite(startedAt))throw new Error('ASIKON_CALL_START_UNCONFIRMED');
      day=localDate(zone,new Date(startedAt));
      deadline=startedAt+900000;
      remember(deadline);
    } catch(error) {
      controller.abort();
      if(!closed&&start.isConnected){
        const reason=String(error?.message??error??'');
        dialog.classList.remove('pilot-call-fullscreen','pilot-call-starting');
        cancelStart.hidden=true;
        start.disabled=false;
        start.removeAttribute('aria-busy');
        startStatus.dataset.state='error';
        startStatus.textContent=/daily call already used/i.test(reason)
          ?say('Today’s check-in has already been used. You can try again tomorrow.','আজকের চেক-ইন ইতিমধ্যে ব্যবহার হয়েছে। আগামীকাল আবার শুরু করতে পারবেন।')
          :/sign in required|student profile not found|JWT|session expired/i.test(reason)
            ?say('Sign in again, then retry the check-in.','আবার লগইন করে চেক-ইন চেষ্টা করুন।')
            :reason===timeout
              ?say('The server took too long. Check your connection and tap Start to retry.','সার্ভার উত্তর দিতে দেরি করছে। নেট দেখে আবার Start চাপুন।')
              :say('Could not start the check-in. Tap Start to retry.','চেক-ইন শুরু হয়নি। আবার Start চাপুন।');
      }
      return;
    } finally {
      if(startController===controller)startController=undefined;
    }
    const readingRows=await readingRequest;
    if(closed||!start.isConnected)return;
    const finishedReadings=(Array.isArray(readingRows)?readingRows:[]).filter(r=>typeof r?.title==='string' && r.title.trim()).slice(0,6);
    const readingPrompt=row=>{
      const title=row.title.trim().slice(0,150);
      const a=Number(row.page_from),b=Number(row.page_to);
      const hasPages=Number.isInteger(a)&&Number.isInteger(b)&&a>0&&b>=a;
      const pageLabel=hasPages?(a===b?say(' (page '+a+')',' ('+a+' নম্বর পৃষ্ঠা)'):say(' (pages '+a+' to '+b+')',' ('+a+' থেকে '+b+' পৃষ্ঠা)')):'';
      return say('From '+title+pageLabel+', explain one idea you learned and give an example.','“'+title+'”'+pageLabel+' থেকে কী শিখেছেন? নিজের ভাষায় একটি উদাহরণ দিন।');
    };
    let readingIndex=0;
    dialog.classList.remove('pilot-call-starting');
    const intro={Teacher:say('Explain one idea from','একটি ধারণা বুঝিয়ে বলো'),Friend:say('What felt interesting in','কোন বিষয়টি ভালো লাগল'),Supervisor:say('What did you complete in','কোন কাজটি শেষ করলে')}[tone];
    const prompt=previous ? say('How did the next step from your last check-in go?','গত চেক-ইনের পরের কাজটি কেমন হলো?')+' '+previous.split('Next practice task: ').pop().slice(0,240) : intro+' '+topic+'?';
    const questionBn={'fractions-1':'১/২ + ১/৩ কত? সরল ভগ্নাংশে লিখুন।','fractions-2':'২/৩ + ১/৬ কত?','decimals-1':'০.৩ × ০.২ কত?','decimals-2':'১.২ × ০.৫ কত?','percentages-1':'১৫০-এর ২০ শতাংশ কত?','percentages-2':'২০০-এর ১৫ শতাংশ কত?','linear-1':'২x + ৩ = ১১ হলে x কত?','linear-2':'৩x = ২১ হলে x কত?','ratios-1':'৬:৯ অনুপাত সরল করুন।','ratios-2':'১০:১৫ অনুপাত সরল করুন।'};
    body.innerHTML = '<section class="pilot-call-stage" aria-label="'+say('Active Asikon check-in','আসিকনের চলমান চেক-ইন')+'">' +
      '<div class="pilot-call-heading"><strong>Asikon</strong><span>'+say('Voice check-in','ভয়েস চেক-ইন')+'</span>' +
      '<time aria-label="'+say('Remaining call time','কলের বাকি সময়')+'"></time></div>' +
      '<p class="pilot-call-question" data-question aria-live="polite"></p><span class="pilot-call-orb" aria-hidden="true"></span>' +
      '<output role="status"><span data-call-thinking hidden>'+loadingWave+'</span><span data-call-state-label></span></output><button type="button" data-retry-audio class="pilot-call-replay" hidden>'+say('Play question','প্রশ্ন শুনুন')+'</button><button type="button" data-test-sound class="pilot-call-replay" hidden>'+say('Test speaker sound','স্পিকারের শব্দ পরীক্ষা')+'</button><button type="button" data-test-voice-sample class="pilot-call-replay" hidden>'+say('Play Bangla audio sample','বাংলা নমুনা প্রশ্ন শুনুন')+'</button><button type="button" data-retry-mic class="pilot-call-replay" hidden>'+say('Retry microphone','আবার মাইক চেষ্টা করুন')+'</button></section>' +
      '<div class="pilot-call-controls">' +
      '<button type="button" class="pilot-call-action" data-talk '+(providerConsent?'':'disabled')+' aria-pressed="false" aria-label="'+say('Mute microphone','মাইক বন্ধ করুন')+'">'+callIcon('mic')+'<span>'+say('Mute','মাইক বন্ধ')+'</span></button>' +
      '<button type="button" class="pilot-call-action pilot-call-end" data-end aria-label="'+say('End and review','শেষ করে সারাংশ দেখুন')+'">'+callIcon('end')+'<span>'+say('End','শেষ')+'</span></button>' +
      '<button type="button" class="pilot-call-action" data-type aria-controls="pilot-call-answer" aria-expanded="'+String(!providerConsent)+'">'+callIcon('chat')+'<span>'+say('Type answer','লিখুন')+'</span></button></div>' +
      '<div id="pilot-call-answer" class="pilot-call-answer"'+(providerConsent?' hidden':'')+'><label>'+say('Your answer','আপনার উত্তর')+'<textarea maxlength="300"></textarea></label><button type="button" data-answer>'+say('Submit answer','উত্তর দিন')+'</button></div>';
    const field=body.querySelector('textarea'), q=body.querySelector('[data-question]'), output=body.querySelector('output');
    const stateLabel=output.querySelector('[data-call-state-label]'),thinking=output.querySelector('[data-call-thinking]');
    const typeButton=body.querySelector('[data-type]'), answerPane=body.querySelector('.pilot-call-answer');
    function showAnswer(visible, focus=false) {
      answerPane.hidden=!visible;
      typeButton.setAttribute('aria-expanded', String(visible));
      if(visible && focus) field.focus();
    }
    const talk=body.querySelector('[data-talk]');
    const retryMic=body.querySelector('[data-retry-mic]');
    const retryAudio=body.querySelector('[data-retry-audio]');
    const testSound=body.querySelector('[data-test-sound]');
    const voiceSample=body.querySelector('[data-test-voice-sample]');
    const submit=body.querySelector('[data-answer]');
    let scored=false, requestId, pendingAnswer, wrap=false,turn=0,muted=false,lastState='';
    const quiet=()=>{stopSpeech();window.AsikonAndroid?.stopTutorSpeech?.();};
    const setState=(state,label)=>{lastState=state;dialog.dataset.voiceState=state;stateLabel.textContent=label;thinking.hidden=state!=='thinking';retryMic.hidden=state!=='mic-error'&&state!=='audio-error';retryAudio.hidden=state!=='audio-error';testSound.hidden=state!=='audio-error';voiceSample.hidden=state!=='audio-error';};
    const startListening=(wrapAnswer=false)=>{
      if(!providerConsent||muted||closed||document.hidden||!field.isConnected||!answerPane.hidden||Date.now()>=deadline)return;
      setState('listening',say('Listening…','শুনছি…'));
      listen(field,()=>{
        if(wrapAnswer){draft.next=field.value;write(draftKey,draft);setState('saved',say('Ready to review','সারাংশ দেখার জন্য প্রস্তুত'));}
        else if(!wrap&&!submit.disabled){setState('thinking',say('Thinking…','উত্তর দেখছি…'));submit.click();}
      },reason=>setState('mic-error',
        ['not-allowed','service-not-allowed'].includes(reason)?(window.AsikonAndroid?.speakTutorTurn?say('Microphone access is blocked. Allow it in Android app settings.','মাইকের অনুমতি বন্ধ। Android-এর অ্যাপ সেটিংসে অনুমতি দিন।'):say('Microphone access is blocked. Check the browser’s site permission.','মাইকের অনুমতি বন্ধ। ব্রাউজারে সাইটের অনুমতি দেখুন।')):
        reason==='audio-capture'?say('The microphone could not start. Close other apps using it.','মাইক চালু হয়নি। অন্য অ্যাপে মাইক চালু থাকলে বন্ধ করুন।'):
        reason==='network'?say('Speech recognition could not connect. Check your internet and retry.','কথা শনাক্ত করার সেবা সংযোগ পায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।'):
        ['unavailable','language-not-supported'].includes(reason)?say('Speech recognition is unavailable for this browser or language.','এই ব্রাউজার বা ভাষায় কথা শনাক্ত করার সুবিধা নেই।'):
        say('No speech detected. Try the microphone again or type.','কথা ধরা পড়েনি। আবার মাইক চেষ্টা করুন অথবা লিখুন।')));
    };
    retryMic.onclick=()=>startListening(wrap);
    retryAudio.onclick=()=>sayQuestion(wrap);
    testSound.onclick=async()=>{
      quiet();
      const signal=speechTurn;
      let audio;
      try{
        const Audio=window.AudioContext||window.webkitAudioContext;
        audio=diagnosticAudio=new Audio();
        await audio.resume();
        if(signal!==speechTurn||closed||document.hidden||!testSound.isConnected)return;
        const tone=audio.createOscillator(), level=audio.createGain();
        const time=audio.currentTime;
        tone.frequency.value=520;
        level.gain.setValueAtTime(.12,time);
        level.gain.exponentialRampToValueAtTime(.001,time+.25);
        tone.connect(level);level.connect(audio.destination);
        tone.onended=()=>{if(diagnosticAudio===audio){diagnosticAudio=null;audio.close().catch(()=>{});}};
        tone.start(time);tone.stop(time+.25);
        stateLabel.textContent=say('If you heard the beep, your speaker works; the question voice failed.','বিপ শুনলে স্পিকার চলছে; সমস্যা প্রশ্নের ভয়েসে।');
      }catch{
        if(diagnosticAudio===audio&&audio){diagnosticAudio=null;audio.close().catch(()=>{});}
        if(signal===speechTurn&&testSound.isConnected)stateLabel.textContent=say('Speaker test could not play.','স্পিকারের পরীক্ষার শব্দ চালানো যায়নি।');
      }
    };
    voiceSample.onclick=async()=>{
      if(lastState!=='audio-error'||closed)return;
      quiet();
      const signal=speechTurn;
      const alive=()=>signal===speechTurn&&!closed&&!document.hidden&&voiceSample.isConnected;
      let failed=false;
      const failure=()=>{
        if(!alive()||failed)return;
        failed=true;diagnosticSample=null;
        stateLabel.textContent=say('Could not play the Bangla sample. Check the connection and retry.','বাংলা নমুনা বাজেনি। ইন্টারনেট দেখে আবার চেষ্টা করুন।');
      };
      try{
        // A fixed practice clip served by Asikon; never sends the current question or answer.
        const sample=diagnosticSample=new window.Audio(previewEnabled?previewPath[previewChoice]:'/assets/voice-test-bn.mp3');
        sample.onended=()=>{
          if(!alive()||failed)return;
          diagnosticSample=null;
          stateLabel.textContent=say('Bangla sample ended. The microphone is still off.','বাংলা নমুনা শেষ। মাইক এখনও বন্ধ।');
        };
        sample.onerror=failure;
        stateLabel.textContent=say('Playing a fixed Bangla sample. The microphone is off.','বাংলা নমুনা বাজছে। মাইক বন্ধ আছে।');
        await sample.play();
      }catch{failure();}
    };
    typeButton.onclick=()=>{
      const open=answerPane.hidden;showAnswer(open,open);
      if(open){quiet();setState('typing',say('Type your answer','উত্তর লিখুন'));}
      else if(lastState!=='thinking')startListening(wrap);
    };
    talk.onclick=()=>{
      muted=!muted;talk.setAttribute('aria-pressed',String(muted));
      talk.setAttribute('aria-label',muted?say('Unmute microphone','মাইক চালু করুন'):say('Mute microphone','মাইক বন্ধ করুন'));
      talk.innerHTML=callIcon(muted?'muted':'mic')+'<span>'+(muted?say('Unmute','মাইক চালু'):say('Mute','মাইক বন্ধ'))+'</span>';
      if(muted&&lastState!=='speaking'){quiet();setState('muted',say('Microphone muted','মাইক বন্ধ'));}
      else if(!muted&&!submit.disabled&&lastState!=='speaking'){showAnswer(false);startListening(wrap);}
    };
    const reflections=[
      say('Give an example from '+topic+'.','একটি উদাহরণ দিন: '+topic),
      say('Which step was most difficult, and why?','কোন ধাপটি সবচেয়ে কঠিন লেগেছে, আর কেন?'),
      say('How could you check your solution?','সমাধানটি ঠিক হয়েছে কীভাবে যাচাই করবেন?'),
      say('What example would you use to teach this to a classmate?','সহপাঠীকে বোঝাতে কোন উদাহরণটি দেবেন?')
    ];
    function sayQuestion(wrapAnswer){
      if(!providerConsent){setState('typing',say('Type your answer','উত্তর লিখুন'));return;}
      setState('speaking',say('Asikon is speaking…','Asikon বলছে…'));
      const voiceDone=reason=>{
        if(reason){setState('audio-error',reason.startsWith('native-')?say('Android could not read the question and no matching local voice played it. Test speaker sound or read it and retry the microphone.','Android প্রশ্নটি পড়ে শোনাতে পারেনি। অন্য লোকাল ভয়েসেও বাজেনি। স্পিকারের শব্দ পরীক্ষা করুন, অথবা পড়ে মাইক চেষ্টা করুন।'):say('Question audio didn’t play. Play it again, test the speaker, or read it and retry the microphone.','প্রশ্নের অডিও চলেনি। আবার শুনুন, স্পিকার পরীক্ষা করুন, অথবা স্ক্রিনে পড়ে মাইক চেষ্টা করুন।'));return;}
        if(!answerPane.hidden)setState('typing',say('Type your answer','উত্তর লিখুন'));
        else if(muted)setState('muted',say('Microphone muted','মাইক বন্ধ'));
        else startListening(wrapAnswer);
      };
      const localVoice=()=>speak(q.textContent,voiceDone);
      if(!liveSpeechEnabled||!askSpeech||!previewEnabled||!bn){localVoice();return;}
      quiet();
      const cue=speechTurn, requestedVoice=previewChoice;
      const alive=()=>cue===speechTurn&&!closed&&!document.hidden&&field.isConnected;
      const controller=speechRequest=new AbortController();
      let settled=false;
      const fail=()=>{
        if(settled||!alive())return;
        settled=true;localVoice();
      };
      playbackTimer=setTimeout(fail,18500);
      Promise.resolve().then(()=>askSpeech({consent:true,call_id:callId,request_id:crypto.randomUUID(),voice:requestedVoice,question:q.textContent},controller.signal)).then(result=>{
        if(settled||!alive())return;
        const audio=result?.question_audio;
        if(result?.voice!==requestedVoice || typeof audio!=="string" || audio.length<16 || audio.length>699052 ||
          audio.length%4!==0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)){fail();return;}
        if(speechRequest===controller)speechRequest=null;
        clearTimeout(playbackTimer);
        try{
          const clip=diagnosticSample=new window.Audio('data:audio/mpeg;base64,'+audio);
          clip.onended=()=>{
            if(settled||!alive())return;
            settled=true;clearTimeout(playbackTimer);diagnosticSample=null;
            voiceDone(null);
          };
          clip.onerror=fail;
          playbackTimer=setTimeout(fail,Math.max(12000,q.textContent.length*110));
          Promise.resolve(clip.play()).catch(fail);
        }catch{fail();}
      }).catch(fail);
    }
    const ask=(text,wrapAnswer=false)=>{q.textContent=text;field.value='';sayQuestion(wrapAnswer);};
    const questionText=()=>bn && questionBn[practice()?.id] || practice()?.prompt;
    if(Date.now()>=deadline){review();return;}
    ask(finishedReadings.length ? readingPrompt(finishedReadings[0]) : prompt);
    submit.onclick=async()=>{
      const answer=field.value.trim();if(!answer||closed||wrap||submit.disabled||Date.now()>=deadline)return;
      if(finishedReadings.length){
        const label=finishedReadings[readingIndex]?.title?.trim().slice(0,100)||"Daily reading";
        draft.learned=[draft.learned,label+": "+answer].filter(Boolean).join("\n").slice(0,900);
        write(draftKey,draft);
        readingIndex++;
        if(readingIndex<finishedReadings.length)ask(readingPrompt(finishedReadings[readingIndex]));
        else review();
        return;
      }
      let next;
      if(scored && practice()){
        if(pendingAnswer!==answer){requestId=crypto.randomUUID();pendingAnswer=answer;}
        submit.disabled=true;
        setState('thinking',say('Thinking…','উত্তর দেখছি…'));
        try{
          const result=await client.rpc('asikon_submit_practice',{p_request:requestId,p_topic:topicId,p_question:practice().id,p_answer:answer.replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-2534))});
          if(result.error)throw result.error;
          if(!submit.isConnected||closed||wrap||Date.now()>=deadline)return;
          if(result.data.correct){
            draft.learned=questionText();questionIndex++;next=say('Correct. Try this: ','সঠিক। এবার বলুন: ')+questionText();
          }else{
            draft.difficulty=questionText();next=say('Try again. ','আবার চেষ্টা করুন। ')+practice().hint+' '+questionText();
          }
          draft.next=questionText();requestId=null;pendingAnswer=null;
        }catch(error){setState('answer-error',error.message);return;}finally{submit.disabled=wrap;}
      }else{
        if(turn%4===2)draft.difficulty=answer;else draft.learned=answer;
        next=questionText() || reflections[turn%reflections.length];turn++;
        scored=Boolean(practice());draft.next=next;
        if(providerConsent && askTutor && (turn===1 || !scored)){
          submit.disabled=true;
          setState('thinking',say('Thinking…','উত্তর দেখছি…'));
          try {
            const response=await askTutor({consent:true,call_id:callId,request_id:crypto.randomUUID(),language:lang,topic,question:q.textContent,answer});
            if(!submit.isConnected||closed||wrap||Date.now()>=deadline)return;
            if(response.question){next=response.question;scored=false;}
          }catch{/* Keep the prepared topic question when the free provider is offline. */}
          finally{submit.disabled=wrap;}
        }
      }
      write(draftKey,draft);ask(next);
    };
    body.querySelector('[data-end]').onclick=()=>{if(!scored&&!wrap&&field.value.trim())draft.learned=field.value.trim();review();};
    function tick(){
      const left=Math.ceil((deadline-Date.now())/1000);
      if(left<=0){review();return;}
      body.querySelector('time').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
      if(left<=60 && !wrap){wrap=true;scored=false;submit.disabled=true;ask(say('One minute left. What will you practise tomorrow?','আর এক মিনিট। আগামীকাল কী অনুশীলন করবেন?'),true);field.oninput=()=>{draft.next=field.value;write(draftKey,draft);};}
    }
    timer=setInterval(tick,1000);tick();
  }
  const consentCopy=say("Optional voice and AI consent: your phone's speech-recognition service may process microphone audio. Asikon does not record or store raw audio. If enabled, your topic, question and transcribed answer may be sent to Gemini first, then Groq or verified Cloudflare Workers AI as fallback. Google may use content sent through Gemini's free tier to improve its products. Do not share sensitive personal information. Leave this unchecked to type answers and continue guided practice without AI follow-ups.","ঐচ্ছিক ভয়েস ও AI সম্মতি: আপনার ফোনের speech-recognition service মাইক্রোফোনের অডিও প্রক্রিয়া করতে পারে। Asikon কাঁচা অডিও রেকর্ড বা সংরক্ষণ করে না। সম্মতি দিলে আপনার বিষয়, প্রশ্ন ও কথার লিখিত রূপ প্রথমে Gemini-তে, প্রয়োজনে Groq বা যাচাইকৃত Cloudflare Workers AI-তে পাঠানো হতে পারে। Gemini-র ফ্রি টিয়ারে পাঠানো তথ্য Google তাদের পণ্য উন্নত করতে ব্যবহার করতে পারে। সংবেদনশীল ব্যক্তিগত তথ্য দেবেন না। সম্মতি না দিলেও লিখে উত্তর দিয়ে guided practice চালাতে পারবেন।");
  const shortConsent=say(
    "Your device may process mic audio. Asikon does not store raw audio. In the voice pilot, Asikon’s voice server receives the question text, not your microphone audio. Your answer text, topic and question may go to Gemini, Groq or Cloudflare Workers AI; Google may use free-tier data to improve its products.",
    "ফোন মাইকের অডিও প্রক্রিয়া করতে পারে। Asikon কাঁচা অডিও রাখে না। ভয়েস পরীক্ষায় Asikon-এর কণ্ঠ সার্ভারে শুধু প্রশ্নের লেখা যায়, মাইকের অডিও নয়। উত্তর, বিষয় ও প্রশ্ন Gemini, Groq বা Cloudflare Workers AI-তে যেতে পারে; Google ফ্রি টিয়ারের তথ্য পণ্য উন্নত করতে ব্যবহার করতে পারে।");
  body.innerHTML='<section class="pilot-call-stage pilot-call-ready" aria-label="'+say('Ready for Asikon check-in','আসিকন চেক-ইনের জন্য প্রস্তুত')+'">'+
    '<div class="pilot-call-heading"><strong>Asikon</strong><span>'+say('Voice check-in · up to 15 minutes','ভয়েস চেক-ইন · সর্বোচ্চ ১৫ মিনিট')+'</span></div><span class="pilot-call-orb" aria-hidden="true"></span></section>'+
    '<div class="pilot-ready-panel"><label class="pilot-consent-toggle"><input type="checkbox" data-provider-consent><span>'+say('Enable microphone and AI follow-ups','মাইক্রোফোন ও AI-এর পরের প্রশ্ন চালু করুন')+'</span></label>'+
    '<p class="pilot-consent-summary">'+shortConsent+'</p>'+
    '<section data-voice-preview-picker class="pilot-preview-picker" hidden aria-labelledby="asikon-preview-title">' +
      '<header class="pilot-preview-head"><span class="pilot-preview-kicker">'+say('VOICE LAB','কণ্ঠ পরীক্ষা')+'</span>' +
      '<h3 id="asikon-preview-title">'+say('Pick a Bangla voice','বাংলা কণ্ঠ বাছুন')+'</h3>' +
      '<p>'+say('Compare both voices using the same sentence.','একই বাক্য শুনে দুই কণ্ঠের তুলনা করুন।')+'</p></header>' +
      '<div class="pilot-preview-options" role="group" aria-label="'+say('Bangla voice samples','বাংলা কণ্ঠের নমুনা')+'">' +
      '<button type="button" class="pilot-preview-voice" data-select-voice="meenu" aria-pressed="false"><span class="pilot-preview-glyph" aria-hidden="true">♪</span><strong>মীনু</strong></button>' +
      '<button type="button" class="pilot-preview-voice" data-select-voice="nila" aria-pressed="false"><span class="pilot-preview-glyph" aria-hidden="true">♫</span><strong>নীলা</strong></button></div>' +
      '<button type="button" class="pilot-preview-play" data-play-voice-preview></button>' +
      '<small data-preview-mode>'+say('Sample only. The microphone stays off.','শুধু নমুনা। মাইক বন্ধ থাকবে।')+'</small>' +
      '<p class="pilot-preview-status" data-preview-status role="status" aria-live="polite"></p></section>'+

    '<button type="button" class="pilot-start" data-start>'+say('Start check-in','চেক-ইন শুরু করুন')+'</button>'+
    '<p data-start-status role="status" aria-live="polite"></p>'+
    '<button type="button" data-cancel-start hidden>'+say('Cancel','বাতিল করুন')+'</button>'+
    '<p class="pilot-typed-note">'+say('Leave unchecked to type instead.','লিখে উত্তর দিতে টিক দেওয়ার দরকার নেই।')+'</p>'+
    '<details><summary>'+say('Privacy and providers','গোপনীয়তা ও সেবাদাতা')+'</summary><p>'+esc(consentCopy)+'</p></details>'+
    (previous?'<details><summary>'+say('Last approved check-in','শেষ অনুমোদিত চেক-ইন')+'</summary><pre>'+esc(previous)+'</pre></details>':'')+
    '<details><summary>'+say('Test your audio','অডিও পরীক্ষা করুন')+'</summary><label>'+say('Try a sentence','একটি বাক্য লিখুন')+'<input data-sample maxlength="120"></label><button type="button" data-try disabled>'+say('Try voice','কথা বলে দেখুন')+'</button><button type="button" data-play>'+say('Listen to sample','নমুনা শুনুন')+'</button></details></div><output role="status"></output>';
  const consentControl=body.querySelector('[data-provider-consent]');
  const sample=body.querySelector('[data-sample]');
  const picker=body.querySelector('[data-voice-preview-picker]');
  const voiceButtons=[...picker.querySelectorAll('[data-select-voice]')], playPreview=picker.querySelector('[data-play-voice-preview]');
  const previewStatus=picker.querySelector('[data-preview-status]');
  const paintVoiceChoice=()=>{
    for(const button of voiceButtons) button.setAttribute('aria-pressed',String(button.dataset.selectVoice===previewChoice));
    playPreview.textContent=say('Listen: ','শুনুন: ')+previewName[previewChoice];
  };
  paintVoiceChoice();
  for(const button of voiceButtons) button.onclick=()=>{
    if(!previewEnabled)return;
    stopSpeech();
    previewChoice=button.dataset.selectVoice==='nila'?'nila':'meenu';
    write(preferenceKey,previewChoice);
    previewStatus.textContent='';
    paintVoiceChoice();
  };
  playPreview.onclick=()=>{
    if(!previewEnabled||closed)return;
    previewStatus.textContent=say('Playing ','বাজছে: ')+previewName[previewChoice];
    return playVoicePreview(playPreview,previewStatus,say('Sample finished.','নমুনা শেষ।'),
      say('Could not play the sample.','নমুনাটি বাজানো যায়নি।'),previewPath[previewChoice]);
  };
  if(canPreview)Promise.resolve().then(canPreview).then(result=>{
    if(closed||!picker.isConnected||result?.enabled!==true)return;
    previewEnabled=true;picker.hidden=false;
    if(canSpeak)Promise.resolve().then(canSpeak).then(status=>{
      if(closed||!picker.isConnected||status?.enabled!==true)return;
      liveSpeechEnabled=true;
      picker.querySelector('[data-preview-mode]').textContent=bn
        ? 'টেস্ট কলে বাংলা প্রশ্নও এই কণ্ঠে বাজবে। নমুনা শোনার সময় মাইক বন্ধ থাকবে।'
        : 'For live speech in this voice, set Profile → Daily call → Check-in language to বাংলা. Preview keeps the mic off.';
    }).catch(()=>{});
  }).catch(()=>{});
  consentControl.onchange=()=>{providerConsent=consentControl.checked;body.querySelector('[data-try]').disabled=!providerConsent;};
  body.querySelector('[data-try]').onclick=()=>listen(sample);
  body.querySelector('[data-play]').onclick=()=>speak(sample.value||say('Ready to learn?','শেখার জন্য প্রস্তুত?'));
  body.querySelector('[data-cancel-start]').onclick=()=>{stopPilot();dialog.close();};
  body.querySelector('[data-start]').onclick=()=>{stopSpeech();return session();};
}
