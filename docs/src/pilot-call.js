// The browser owns speech. Only explicitly approved text enters the sync queue.
import {escapeText as esc, localDate} from './core.js';
const prefix = 'asikon-guided:';
const read = key => JSON.parse(localStorage.getItem(key) || 'null');
const write = (key,value) => localStorage.setItem(key,JSON.stringify(value));
const prefs = id => read(prefix+id+':prefs') || {lang:'en',tone:'Teacher'};
const options = (values,current) => values.map(([v,label])=>'<option value="'+v+'" '+(current===v?'selected':'')+'>'+label+'</option>').join('');
export function pilotLanguage(id) { return prefs(id).lang === "bn" ? "bn-BD" : "en-US"; }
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
    const result=await client.from('asikon_notes').upsert({user_id:id,source_key:key.slice(start.length),content:note},{onConflict:'user_id,source_key'});
    if(result.error) throw result.error;
    if(read(key)===note) localStorage.removeItem(key);
  }
}
let dispose=()=>{};
export function stopPilot(){dispose();dispose=()=>{};}
export function bindPilot(dialog,{id,zone,topic,practice,notes,client,onClose}) {
  stopPilot();
  let timer,recognition, deadline,day;
  const body=dialog.querySelector('[data-pilot-body]');
  const stopSpeech=()=>{if(recognition){recognition.onresult=null;recognition.abort();recognition=null;}window.speechSynthesis?.cancel();};
  dispose=()=>{clearInterval(timer);stopSpeech();};
  dialog.onclose=()=>{stopPilot();onClose();};
  dialog.querySelector('[data-pilot-close]').onclick=()=>dialog.close();
  const {lang,tone}=prefs(id), bn=lang==='bn', say=(en,b)=>bn?b:en;
  const langTag=bn?'bn-BD':'en-US';
  const cloudNote=notes?.find(n=>n.source_key?.startsWith('guided-'));
  const previous=cloudNote && cloudNote.source_key.slice(7)>=(read(prefix+id+':lastDay')||'') ? cloudNote.content : read(prefix+id+':last');
  const draftKey=prefix+id+':draft';
  let draft=read(draftKey)||{learned:'',difficulty:'',next:'',rating:''};
  const fields=[['learned','What I learned'],['difficulty','Still difficult'],['next','Next practice task']];
  function speak(message){
    const engine=window.speechSynthesis;
    const voice=engine?.getVoices().find(v=>v.lang.split('-')[0]===lang);
    if(!voice){body.querySelector('output').textContent='This language has no available device voice. Continue with text.';return;}
    stopSpeech();const utterance=new SpeechSynthesisUtterance(message);utterance.lang=langTag;utterance.voice=voice;engine.speak(utterance);
  }
  function listen(field){
    const Engine=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Engine){body.querySelector('output').textContent='Speech input unavailable. Type your answer.';return;}
    stopSpeech();const mic=recognition=new Engine();mic.lang=langTag;
    mic.onresult=e=>{field.value=(field.value+' '+e.results[0][0].transcript).trim().slice(0,field.maxLength);field.dispatchEvent(new Event('input'));};
    mic.onerror=()=>{body.querySelector('output').textContent='Microphone unavailable. Type your answer.';};
    try{mic.start();}catch{mic.onerror();}
  }
  function review(){
    clearInterval(timer);stopSpeech();
    body.innerHTML='<h3>Review your summary</h3>'+fields.map(([key,label])=>'<label>'+label+'<textarea maxlength="900" data-field="'+key+'">'+esc(draft[key])+'</textarea></label>').join('')+'<button data-save>Approve and save</button><output role="status"></output>';
    body.querySelectorAll('[data-field]').forEach(f=>f.oninput=()=>{draft[f.dataset.field]=f.value;write(draftKey,draft);});
    body.querySelector('[data-save]').onclick=async()=>{
      if(!fields.some(([k])=>draft[k].trim())){body.querySelector('output').textContent='Add a summary first.';return;}
      const note=fields.map(([k,l])=>l+': '+draft[k]).join('\n');
      write(prefix+id+':pending:guided-'+day,note);write(prefix+id+':last',note);write(prefix+id+':lastDay',day);localStorage.removeItem(draftKey);
      body.textContent='Summary saved on this device.';
      try{await flushPilot(client,id);body.textContent='Approved summary saved.';}catch{body.textContent='Saved on this device. Sync will retry when connected.';}
    };
  }
  function session(){
    day=localDate(zone);deadline=Date.now()+900000;
    const intro={Teacher:say('Explain one idea from','একটি ধারণা বুঝিয়ে বলো'),Friend:say('What felt interesting in','কোন বিষয়টি ভালো লাগল'),Supervisor:say('What did you complete in','কোন কাজটি শেষ করলে')}[tone];
    const prompt=previous ? say('How did the next step from your last check-in go?','গত চেক-ইনের পরের কাজটি কেমন হলো?')+' '+previous.split('Next practice task: ').pop().slice(0,240) : intro+' '+topic+'?';
    body.innerHTML='<time></time><p data-question></p><label>Your answer<textarea maxlength="900"></textarea></label><button data-read>Listen</button><button data-talk>Speak</button><label>How did it go?<select><option value="">Choose</option><option value="understood">Understood</option><option value="partial">Partly understood</option><option value="help">Need help</option></select></label><button data-end>End and review</button><output role="status"></output>';
    const q=body.querySelector('[data-question]'),field=body.querySelector('textarea'),rating=body.querySelector('select');
    function stage(){q.textContent={understood:practice?.prompt || say('Where could you apply it next?','এরপর কোথায় এটি প্রয়োগ করবে?'),partial:say('Which step needs more practice?','কোন ধাপটি আরও অনুশীলন করতে হবে?'),help:practice?.hint || say('Which part would you like help with?','কোন অংশে সাহায্য দরকার?')}[draft.rating]||prompt;field.value=draft[target()];}
    const target=()=>draft.rating==='understood'?'next':draft.rating?'difficulty':'learned';
    rating.value=draft.rating;stage();rating.onchange=()=>{stopSpeech();draft.rating=rating.value;write(draftKey,draft);stage();};
    field.oninput=()=>{draft[target()]=field.value;write(draftKey,draft);};
    body.querySelector('[data-read]').onclick=()=>speak(q.textContent);
    body.querySelector('[data-talk]').onclick=()=>listen(field);
    body.querySelector('[data-end]').onclick=review;
    function tick(){const left=Math.ceil((deadline-Date.now())/1000);if(left<=0)return review();body.querySelector('time').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');}
    tick();timer=setInterval(tick,1000);
  }
  body.innerHTML='<p>Guided practice · up to 15 minutes</p>'+(previous?'<p>Last approved check-in</p><pre>'+esc(previous)+'</pre>':'')+'<p>Your browser may use an online speech service. You can type every answer.</p><label>Try a sentence<input maxlength="120"></label><button data-try>Try voice</button><button data-play>Listen to sample</button><button data-start>Start check-in</button><output role="status"></output>';
  body.querySelector('[data-try]').onclick=()=>listen(body.querySelector('input'));
  body.querySelector('[data-play]').onclick=()=>speak(body.querySelector('input').value||say('Ready to learn?','শেখার জন্য প্রস্তুত?'));
  body.querySelector('[data-start]').onclick=()=>{stopSpeech();session();};
}
