// The browser owns speech. Only explicitly approved text enters the sync queue.
import {escapeText as esc, localDate} from './core.js';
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
export function bindPilot(dialog,{id,zone,topic,topicId,questions,attempts,notes,client,askTutor,onClose}) {
  stopPilot();
  let timer,recognition,deadline,day,closed=false,providerConsent=false;
  const ticketKey=prefix+id+':call-ticket';
  const ticket=read(ticketKey);
  const callId=ticket && ticket.until>Date.now()?ticket.id:crypto.randomUUID();
  let questionIndex=pilotIndex(topicId,questions,attempts);
  const practice=()=>questions[questionIndex%questions.length];
  const body=dialog.querySelector('[data-pilot-body]');
  const stopSpeech=()=>{if(recognition){recognition.onerror=null;recognition.onresult=null;recognition.abort();recognition=null;}window.speechSynthesis?.cancel();};
  const hidden=()=>{if(document.hidden){stopSpeech();window.AsikonAndroid?.stopTutorSpeech?.();}};
  document.addEventListener('visibilitychange',hidden);
  dispose=()=>{document.removeEventListener('visibilitychange',hidden);closed=true;clearInterval(timer);stopSpeech();window.AsikonAndroid?.stopTutorSpeech?.();window.onTutorSpeech=null;};
  dialog.onclose=()=>{stopPilot();onClose();};
  dialog.querySelector('[data-pilot-close]').onclick=()=>dialog.close();
  const {lang,tone}=prefs(id), bn=lang==='bn', say=(en,b)=>bn?b:en;
  const langTag=bn?'bn-BD':'en-US';
  const cloudNote=notes?.find(n=>n.source_key?.startsWith('guided-'));
  const previous=cloudNote && cloudNote.source_key.slice(7)>=(read(prefix+id+':lastDay')||'') ? cloudNote.content : read(prefix+id+':last');
  const draftKey=prefix+id+':draft';
  let draft=(ticket && ticket.until>Date.now() && read(draftKey))||{learned:'',difficulty:'',next:'',rating:''};
  const fields=[['learned','What I learned'],['difficulty','Still difficult'],['next','Next practice task']];
  function speak(message){
    window.onTutorSpeech=value=>{if(!value&&!closed&&body.querySelector('output'))body.querySelector('output').textContent=say('Voice unavailable. Read the question and type your answer.','এই ভাষায় ভয়েস নেই। প্রশ্ন পড়ে উত্তর লিখুন।');};
    if(window.AsikonAndroid?.speakTutor?.(message,langTag))return;
    const engine=window.speechSynthesis;
    const voice=engine?.getVoices().find(v=>v.lang.split('-')[0]===lang);
    if(!voice){body.querySelector('output').textContent='This language has no available device voice. Continue with text.';return;}
    stopSpeech();const utterance=new SpeechSynthesisUtterance(message);utterance.lang=langTag;utterance.voice=voice;engine.speak(utterance);
  }
  function listen(field){
    if(!providerConsent){body.querySelector('output').textContent=say('Voice input and AI follow-ups need your consent. You can type your answer instead.','ভয়েস ইনপুট ও AI follow-up ব্যবহারে আপনার সম্মতি দরকার। চাইলে উত্তর লিখতে পারেন।');return;}
    if(window.AsikonAndroid?.listenTutor){
      window.onTutorSpeech=(value)=>{if(!field.isConnected||closed)return;if(!value){body.querySelector('output').textContent=say('Speech unavailable. Type your answer.','কথা শোনা যায়নি। উত্তর লিখুন।');return;}field.value=value.slice(0,field.maxLength);field.dispatchEvent(new Event('input'));};
      if(window.AsikonAndroid.listenTutor(langTag))return;
    }
    const Engine=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Engine){body.querySelector('output').textContent='Speech input unavailable. Type your answer.';return;}
    stopSpeech();const mic=recognition=new Engine();mic.lang=langTag;
    mic.onresult=e=>{field.value=(field.value+' '+e.results[0][0].transcript).trim().slice(0,field.maxLength);field.dispatchEvent(new Event('input'));};
    mic.onerror=()=>{body.querySelector('output').textContent='Microphone unavailable. Type your answer.';};
    try{mic.start();}catch{mic.onerror();}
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
    providerConsent=body.querySelector('[data-provider-consent]')?.checked===true;
    const start=body.querySelector('[data-start]');start.disabled=true;
    write(ticketKey,{id:callId,until:Date.now()+900000});
    let reserved;
    try {
      reserved=await client.rpc('asikon_start_guided_call',{p_request:callId});
      if(reserved.error) throw reserved.error;
    } catch(error) {
      if(!closed){start.disabled=false;body.querySelector('output').textContent=error.message;}return;
    }
    if(closed)return;
    day=localDate(zone,new Date(reserved.data));deadline=Date.parse(reserved.data)+900000;write(ticketKey,{id:callId,until:deadline});
    const intro={Teacher:say('Explain one idea from','একটি ধারণা বুঝিয়ে বলো'),Friend:say('What felt interesting in','কোন বিষয়টি ভালো লাগল'),Supervisor:say('What did you complete in','কোন কাজটি শেষ করলে')}[tone];
    const prompt=previous ? say('How did the next step from your last check-in go?','গত চেক-ইনের পরের কাজটি কেমন হলো?')+' '+previous.split('Next practice task: ').pop().slice(0,240) : intro+' '+topic+'?';
    body.innerHTML='<time></time><p data-question></p><label>'+say('Your answer','আপনার উত্তর')+'<textarea maxlength="300"></textarea></label><button data-read>'+say('Listen','শুনুন')+'</button><button data-talk '+(providerConsent?'':'disabled')+'>'+say('Speak','বলুন')+'</button><button data-answer>'+say('Submit answer','উত্তর দিন')+'</button><button data-end>'+say('End and review','শেষ করে সারাংশ দেখুন')+'</button><output role="status"></output>';
    const field=body.querySelector('textarea'), q=body.querySelector('[data-question]'), output=body.querySelector('output');
    let scored=false, requestId, pendingAnswer, wrap=false,turn=0;
    const reflections=[
      say('Give an example from '+topic+'.','একটি উদাহরণ দিন: '+topic),
      say('Which step was most difficult, and why?','কোন ধাপটি সবচেয়ে কঠিন লেগেছে, আর কেন?'),
      say('How could you check your solution?','সমাধানটি ঠিক হয়েছে কীভাবে যাচাই করবেন?'),
      say('What example would you use to teach this to a classmate?','সহপাঠীকে বোঝাতে কোন উদাহরণটি দেবেন?')
    ];
    const ask=text=>{q.textContent=text;field.value='';speak(text);};
    const questionText=()=>bn && questionBn[practice()?.id] || practice()?.prompt;
    if(Date.now()>=deadline){review();return;}
    ask(prompt);
    body.querySelector('[data-read]').onclick=()=>speak(q.textContent);
    body.querySelector('[data-talk]').onclick=()=>listen(field);
    const submit=body.querySelector('[data-answer]');
    submit.onclick=async()=>{
      const answer=field.value.trim();if(!answer||Date.now()>=deadline)return;
      let next;
      if(scored && practice()){
        if(pendingAnswer!==answer){requestId=crypto.randomUUID();pendingAnswer=answer;}
        submit.disabled=true;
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
        }catch(error){output.textContent=error.message;return;}finally{submit.disabled=wrap;}
      }else{
        if(turn%4===2)draft.difficulty=answer;else draft.learned=answer;
        next=questionText() || reflections[turn%reflections.length];turn++;
        scored=Boolean(practice());draft.next=next;
        if(providerConsent && askTutor && (turn===1 || !scored)){
          submit.disabled=true;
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
      if(left<=60 && !wrap){wrap=true;scored=false;submit.disabled=true;ask(say('One minute left. What will you practise tomorrow?','আর এক মিনিট। আগামীকাল কী অনুশীলন করবেন?'));field.oninput=()=>{draft.next=field.value;write(draftKey,draft);};}
    }
    timer=setInterval(tick,1000);tick();
  }
  const consentCopy=say("Optional voice and AI consent: your phone's speech-recognition service may process microphone audio. Asikon does not record or store raw audio. If enabled, your topic, question and transcribed answer may be sent to Gemini first, then Groq or verified Cloudflare Workers AI as fallback. Google may use content sent through Gemini's free tier to improve its products. Do not share sensitive personal information. Leave this unchecked to type answers and continue guided practice without AI follow-ups.","ঐচ্ছিক ভয়েস ও AI সম্মতি: আপনার ফোনের speech-recognition service মাইক্রোফোনের অডিও প্রক্রিয়া করতে পারে। Asikon কাঁচা অডিও রেকর্ড বা সংরক্ষণ করে না। সম্মতি দিলে আপনার বিষয়, প্রশ্ন ও কথার লিখিত রূপ প্রথমে Gemini-তে, প্রয়োজনে Groq বা যাচাইকৃত Cloudflare Workers AI-তে পাঠানো হতে পারে। Gemini-র ফ্রি টিয়ারে পাঠানো তথ্য Google তাদের পণ্য উন্নত করতে ব্যবহার করতে পারে। সংবেদনশীল ব্যক্তিগত তথ্য দেবেন না। সম্মতি না দিলেও লিখে উত্তর দিয়ে guided practice চালাতে পারবেন।");
  body.innerHTML='<p>Guided practice · up to 15 minutes</p>'+(previous?'<p>Last approved check-in</p><pre>'+esc(previous)+'</pre>':'')+'<p>Use device speech and AI follow-ups only if you agree. You can type every answer; audio is not recorded or stored by Asikon.</p><label class="check-label"><input type="checkbox" data-provider-consent> '+esc(consentCopy)+'</label><label>Try a sentence<input maxlength="120"></label><button data-try disabled>Try voice</button><button data-play>Listen to sample</button><button data-start>Start check-in</button><output role="status"></output>';
  const consentControl=body.querySelector('[data-provider-consent]');
  consentControl.onchange=()=>{providerConsent=consentControl.checked;body.querySelector('[data-try]').disabled=!providerConsent;};
  body.querySelector('[data-try]').onclick=()=>listen(body.querySelector('input'));
  body.querySelector('[data-play]').onclick=()=>speak(body.querySelector('input').value||say('Ready to learn?','শেখার জন্য প্রস্তুত?'));
  body.querySelector('[data-start]').onclick=()=>{stopSpeech();return session();};
}

const questionBn={'fractions-1':'১/২ + ১/৩ কত? সরল ভগ্নাংশে লিখুন।','fractions-2':'২/৩ + ১/৬ কত?','decimals-1':'০.৩ × ০.২ কত?','decimals-2':'১.২ × ০.৫ কত?','percentages-1':'১৫০-এর ২০ শতাংশ কত?','percentages-2':'২০০-এর ১৫ শতাংশ কত?','linear-1':'২x + ৩ = ১১ হলে x কত?','linear-2':'৩x = ২১ হলে x কত?','ratios-1':'৬:৯ অনুপাত সরল করুন।','ratios-2':'১০:১৫ অনুপাত সরল করুন।'};
function pilotIndex(topicId,questions,attempts){
  const lastAttempt=attempts.filter(a=>a.topic_id===topicId).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0];
  const startIndex=Math.max(0,questions.findIndex(q=>q.id===lastAttempt?.question_id));
  return lastAttempt?.correct ? startIndex+1 : startIndex;
}

export function todayPrompt(topic, rows=[], attempts=[], selected) {
  if (!topic?.course_id || !topic.id) return;
  const questions=rows.filter(q=>topic.practice_key && q.practice_key===topic.practice_key);
  const latest=attempts.filter(a=>a.topic_id===topic.id)
    .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0];
  const q=questions.find(q=>q.id===selected) ||
    questions[pilotIndex(topic.id,questions,attempts)%questions.length];
  return {id:q?.id || 'intro',course:topic.course_id,topicId:topic.id,
    text:topic.title,seed:q?.prompt || topic.title,latest,
    previous:questions.find(item=>item.id===latest?.question_id)?.prompt};
}

export async function prepareTurn(prompt,client,ask,alive) {
  const folder=prompt.course+'/'+prompt.topicId;
  const bucket=client.storage.from('asikon-viva-demos');
  const name=prompt.id+'.mp3';
  if(!prompt.latest || prompt.latest.question_id!==prompt.id) {
    const list=await bucket.list(folder,{search:name});
    if(list.error) throw list.error;
    if(!alive()) return;
    if(list.data.some(item=>item.name===name)){
      const demo=await bucket.download(folder+'/'+name);
      if(demo.error || !demo.data?.size) throw Error('Missing demo');
      return {audio:demo.data};
    }
  }
  const call=crypto.randomUUID();
  const ticket=await client.rpc('asikon_start_guided_call',{p_request:call});
  if(ticket.error || !ticket.data) throw Error('Call unavailable');
  if(!alive()) return;
  const prior=prompt.latest;
  const result=await ask({consent:true,call_id:call,request_id:crypto.randomUUID(),
    language:'bn',topic:prompt.text.slice(0,900),question:prompt.seed.slice(0,900),
    answer:prior ? JSON.stringify({previous:prompt.previous,answer:prior.answer,correct:prior.correct}).slice(0,900)
      : 'No prior attempt. First oral question on this topic.'});
  const text=result?.question?.trim().split('?')[0].trim();
  if(!text || !/[অ-৿]/.test(text) || text.length>800) throw Error('No Bangla question');
  return {text:text+'?'};
}

// One local turn. Never enqueue audio in the pilot's text sync queue.
export function openTurn(prompt,prepare) {
  if (document.querySelector('[data-today-call]')) return;
  stopPilot();
  const dialog=document.createElement('dialog');
  dialog.dataset.todayCall='';
  dialog.setAttribute('aria-label','বাংলা ভাইভা');
  dialog.style.cssText='width:min(92vw,390px);border:none;border-radius:24px;background:#10293b;color:white;text-align:center;padding:26px';
  dialog.innerHTML=`<small>ASIKON · বাংলা ভাইভা</small>
    <h2 aria-live="polite">Incoming call</h2><time>00:00</time>
    <p lang="bn"></p>
    <div role="status">কোর্সের ডেমো বা AI প্রশ্ন শুনুন। কল গ্রহণ করলে টপিক ও আগের অনুশীলনের উত্তর AI-তে পাঠানো হতে পারে। এই কলের অডিও উত্তর ডিভাইসেই থাকবে।</div>
    <audio controls hidden style="max-width:100%"></audio>
    <footer style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:22px">
      <button>Accept</button><button hidden>Mute</button>
      <button hidden>Finish answer</button><button style="background:#b52440;color:white">Hang up</button>
    </footer>`;
  document.body.append(dialog);
  const el=s=>dialog.querySelector(s);
  const [accept,mute,finish,end]=dialog.querySelectorAll('button');
  const player=new Audio(), review=el('audio');
  el('p').textContent=prompt.text;
  let stream,ctx,rec,interval,ticker,inputURL,outputURL,closed=false,ended=false;
  let muted=false, speech=0, quiet=0, active=0;
  const state=(name,msg)=>{
    el('h2').textContent=name;
    el('[role=status]').textContent=msg;
  };
  let utterance;
  function release() {
    if(utterance){utterance.onend=utterance.onerror=null;window.speechSynthesis.cancel();}
    clearInterval(interval);
    clearInterval(ticker);
    player.onended=player.onerror=null;
    player.pause();
    if(rec?.state==='recording') rec.stop();
    stream?.getTracks().forEach(t=>t.stop());
    if(ctx && ctx.state!=='closed') ctx.close().catch(()=>{});
    if(inputURL) URL.revokeObjectURL(inputURL);
  }
  function close() {
    if(closed) return;
    closed=true;
    release();
    review.pause();
    if(outputURL) URL.revokeObjectURL(outputURL);
    window.removeEventListener('hashchange',close);
    window.removeEventListener('pagehide',close);
    document.removeEventListener('visibilitychange',hidden);
    dialog.close();
    dialog.remove();
  }
  const hidden=()=>{if(document.hidden && accept.hidden && !ended) close();};
  window.addEventListener('hashchange',close);
  window.addEventListener('pagehide',close);
  document.addEventListener('visibilitychange',hidden);
  end.onclick=dialog.oncancel=dialog.onclose=close;

  function result(msg,blob) {
    if(closed || ended) return;
    ended=true;
    release();
    mute.hidden=finish.hidden=true;
    end.textContent='Close';
    state(blob?'done':'Call stopped',msg);
    if(blob) {
      review.src=outputURL=URL.createObjectURL(blob);
      review.hidden=false;
    }
  }
  function listen() {
    if(closed || ended) return;
    try {
      const analyser=ctx.createAnalyser();
      analyser.fftSize=1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const samples=new Float32Array(analyser.fftSize);
      const parts=[];
      rec=new MediaRecorder(stream);
      rec.ondataavailable=e=>{if(e.data.size) parts.push(e.data);};
      rec.onerror=()=>result('রেকর্ডিং ব্যর্থ হয়েছে।');
      rec.onstop=()=>{
        if(closed || ended) return;
        const audio=new Blob(parts,{type:rec.mimeType});
        if(speech<350 || !audio.size) return result('উত্তর শোনা যায়নি।');
        result('রেকর্ড করা উত্তরটি শুনে যাচাই করুন।',audio);
      };
      const track=stream.getAudioTracks()[0];
      track.enabled=true;
      track.onended=()=>result('মাইক্রোফোন সংযোগ বিচ্ছিন্ন হয়েছে।');
      rec.start();
      state('listening','এখন উত্তর দিন।');
      mute.hidden=finish.hidden=false;
      mute.onclick=()=>{
        muted=!muted;
        track.enabled=!muted;
        quiet=0;
        mute.textContent=muted?'Unmute':'Mute';
        mute.setAttribute('aria-pressed',String(muted));
        state('listening',muted?'মাইক বন্ধ আছে।':'এখন উত্তর দিন।');
      };
      finish.onclick=()=>{
        clearInterval(interval);
        mute.hidden=finish.hidden=true;
        state('checking','রেকর্ডিং পরীক্ষা হচ্ছে…');
        track.enabled=false;
        rec.stop();
      };
      interval=setInterval(()=>{
        if(muted) return;
        analyser.getFloatTimeDomainData(samples);
        let power=0;
        for(const x of samples) power+=x*x;
        active+=50;
        if(power/samples.length>0.000225) {speech+=50;quiet=0;}
        else quiet+=50;
        if((speech>=350 && quiet>=1800) || active>=60000 || (speech<350 && active>=12000)) finish.click();
      },50);
    } catch {result('এই ডিভাইসে রেকর্ডিং চালু করা যায়নি।');}
  }
  accept.onclick=async()=>{
    accept.hidden=true;
    state('connecting','মাইক্রোফোনের অনুমতি দিন।');
    const start=performance.now();
    ticker=setInterval(()=>{
      const t=Math.floor((performance.now()-start)/1000);
      el('time').textContent=[Math.floor(t/60),t%60].map(n=>String(n).padStart(2,'0')).join(':');
      if(t>=120 && !ended) result('কলের সময় শেষ।');
    },250);
    try {
      ctx=new AudioContext();
      await ctx.resume();
      if(closed || ended) return;
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if(closed || ended) {stream.getTracks().forEach(t=>t.stop());return;}
      stream.getAudioTracks()[0].enabled=false;
      state('connecting','কোর্সের প্রশ্ন প্রস্তুত হচ্ছে…');
      const question=await prepare(()=>!closed && !ended).catch(()=>null);
      if(closed || ended) return;
      if(!question) return result('কোর্সের ডেমো বা AI প্রশ্ন পাওয়া যায়নি।');
      const afterPlayback=()=>setTimeout(listen,300);
      state('speaking','প্রশ্নটি শুনুন।');
      if(question.audio){
        player.src=inputURL=URL.createObjectURL(question.audio);
        player.onerror=()=>result('প্রশ্নের অডিও চালানো যায়নি।');
        player.onended=afterPlayback;
        await player.play();
      } else {
        el('p').textContent=question.text;
        const engine=window.speechSynthesis;
        const voice=engine?.getVoices().find(v=>/^bn(-|$)/i.test(v.lang));
        if(!voice) return result('এই ডিভাইসে বাংলা ভয়েস পাওয়া যায়নি।');
        utterance=new SpeechSynthesisUtterance(question.text);
        utterance.voice=voice;
        utterance.lang=voice.lang;
        utterance.onend=afterPlayback;
        utterance.onerror=()=>result('বাংলা প্রশ্নটি শোনানো যায়নি।');
        engine.speak(utterance);
      }
    } catch(e) {
      result(stream?'প্রশ্নের অডিও চালানো যায়নি।':e.name==='NotAllowedError'?'মাইক্রোফোনের অনুমতি দিন, তারপর আবার কল খুলুন।':'মাইক্রোফোন চালু করা যায়নি।');
    }
  };
  dispose=close;
  dialog.showModal();
}
