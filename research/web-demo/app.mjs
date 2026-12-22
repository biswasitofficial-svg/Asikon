import {getModel, evaluateRisk, validateRisk, features} from './risk.mjs';
import {materials, correctAnswer, mastery, weakTopics} from './learning.mjs';
const $ = id=>document.getElementById(id);
const storeKey='asikon.web.demo.v1';
const clean=()=>({attempts:[],summaries:[],risks:{},sharing:false,time:'19:00',scheduled:false,lastReminder:'',language:'bn'});
let state=clean();
try {const saved=localStorage.getItem(storeKey);if(saved) state={...state,...JSON.parse(saved)};} catch {}
function save(){try{localStorage.setItem(storeKey,JSON.stringify(state));}catch{toast('Browser storage unavailable; changes last only until this page closes.');}}
let toastTimer;
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4500);}
const titles={home:'Overview',checkin:'Daily check-in',practice:'Practice',risk:'Academic risk',progress:'Progress',teacher:'Teacher view',settings:'Settings'};
function page(id,hash=true){
  if(!Object.hasOwn(titles,id))id='home';
  document.querySelectorAll('.page').forEach(el=>el.hidden=el.id!==id);
  document.querySelectorAll('[data-page]').forEach(el=>{el.classList.toggle('active',el.dataset.page===id);if(el.dataset.page===id)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
  $('page-title').textContent=titles[id];
  if(hash&&location.hash!=='#'+id)history.pushState(null,'','#'+id);
  window.scrollTo({top:0,behavior:'instant'});
  render();
}
document.querySelectorAll('[data-page],[data-go]').forEach(el=>el.addEventListener('click',()=>page(el.dataset.page||el.dataset.go)));
window.addEventListener('hashchange',()=>page(location.hash.slice(1),false));
function empty(el,msg){el.replaceChildren();const p=document.createElement('p');p.className='empty';p.textContent=msg;el.append(p);}
function row(container,head,body,mark='•',when=''){
  const wrapper=document.createElement('div');wrapper.className='history-row';
  const marker=document.createElement('span');marker.className='focus-marker';marker.textContent=mark;
  const content=document.createElement('div');const title=document.createElement('strong');title.textContent=head;
  const detail=document.createElement('small');detail.textContent=body;content.append(title,detail);
  if(when){const date=document.createElement('small');date.textContent=when;content.append(date);}
  wrapper.append(marker,content);container.append(wrapper);
}
const date = timestamp=>new Date(timestamp).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function fillFocus(id,weak){
  const el=$(id);el.replaceChildren();
  if(!weak.length){empty(el,'No follow-up topics yet. Try a practice question to begin.');return;}
  weak.forEach(topic=>row(el,topic,materials[topic].hint,'!'));
}
function fillHistory(id){
  const el=$(id);el.replaceChildren();
  if(!state.summaries.length){empty(el,'No saved study summaries yet. Complete a check-in to start.');return;}
  [...state.summaries].reverse().forEach(s=>row(el,'Approved check-in',s.text,'◉',date(s.at)));
}
function bar(parent,label,p,gold=false){
  const wrap=document.createElement('div');wrap.className='score-row';
  const title=document.createElement('label');const name=document.createElement('span');name.textContent=label;const value=document.createElement('span');value.textContent=(p*100).toFixed(1)+'%';title.append(name,value);
  const b=document.createElement('div');b.className='bar'+(gold?' gold':'');b.setAttribute('role','progressbar');b.setAttribute('aria-label',label);b.setAttribute('aria-valuenow',String(Math.round(p*100)));b.setAttribute('aria-valuemin','0');b.setAttribute('aria-valuemax','100');
  const fill=document.createElement('span');fill.style.width=(p*100)+'%';b.append(fill);wrap.append(title,b);parent.append(wrap);
}
function showQuestion(){$('question').textContent=materials[$('topic').value]?.question||'';}
function render(){
  const weak=weakTopics(state.attempts);
  $('stat-weak').textContent=weak.length;
  $('stat-accuracy').textContent=state.attempts.length?Math.round(100*state.attempts.filter(a=>a.correct).length/state.attempts.length)+'%':'—';
  $('stat-summaries').textContent=state.summaries.length;
  fillFocus('home-focus',weak);fillFocus('progress-focus',weak);
  ['checkin-history','progress-history'].forEach(fillHistory);
  const chosen=$('topic').value;
  const ordered=[...weak,...Object.keys(materials).filter(t=>!weak.includes(t))];
  $('topic').replaceChildren(...ordered.map(t=>new Option((weak.includes(t)?'Follow-up · ':'')+t,t)));
  if(chosen&&ordered.includes(chosen))$('topic').value=chosen;
  showQuestion();
  $('mastery-list').replaceChildren();Object.keys(materials).forEach(t=>bar($('mastery-list'),t,mastery(state.attempts,t)));
  $('attempt-history').replaceChildren();
  if(!state.attempts.length)empty($('attempt-history'),'No attempts yet.');
  [...state.attempts].reverse().slice(0,50).forEach(a=>row($('attempt-history'),a.topic,a.correct?'Correct · concept resolved':'Needs another practice attempt',a.correct?'✓':'!',date(a.at)));
  $('teacher-list').replaceChildren();
  if(!state.sharing)empty($('teacher-list'),'The demo student has not enabled sharing.');
  else if(!weak.length)empty($('teacher-list'),'Sharing enabled · no unresolved topics.');
  else weak.forEach(t=>row($('teacher-list'),'Demo student · '+t,materials[t].hint,'!'));
  $('sharing').checked=state.sharing;
  $('language').value=state.language;
  $('schedule-time').value=state.time;
  $('schedule-feedback').textContent=state.scheduled?'Daily reminder enabled at '+state.time+' (while the page is open).':'Reminder is paused.';
  renderRisk();renderPrompt();
}
$('topic').addEventListener('change',()=>{showQuestion();$('practice-result').hidden=true;});
$('practice-form').addEventListener('submit',e=>{
  e.preventDefault();
  const topic=$('topic').value;
  const correct=correctAnswer(topic,$('answer').value);
  state.attempts.push({topic,correct,at:Date.now()});save();$('answer').value='';
  $('practice-result').hidden=false;$('practice-result').className='feedback'+(correct?' good':'');
  $('practice-result').textContent=correct?'Correct! This topic has been resolved.':materials[topic].hint+' Added to your follow-up list.';
  render();
});
const prompts={bn:'আজ কী শিখেছেন? কোন বিষয়ে আটকে গেছেন? আগামীকাল কী অনুশীলন করবেন?',en:'What did you learn today? Where did you get stuck? What will you practice next?'};
function renderPrompt(){$('prompt-text').textContent=prompts[state.language];}
$('language').addEventListener('change',()=>{state.language=$('language').value;save();renderPrompt();});
$('hear').addEventListener('click',()=>{
  if(!('speechSynthesis' in window)){ $('voice-feedback').textContent='Prompt playback is not supported in this browser.';return; }
  const text=prompts[state.language];
  const lang=state.language==='bn'?'bn-BD':'en-US';
  const voice=speechSynthesis.getVoices().find(v=>v.lang.startsWith(lang.split('-')[0]));
  if(state.language==='bn'&&!voice&&speechSynthesis.getVoices().length){$('voice-feedback').textContent='No Bangla voice is installed. Switch to English or read the prompt.';return;}
  speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=lang;if(voice)u.voice=voice;
  u.onerror=()=>{$('voice-feedback').textContent='Playback failed. You can read the prompt instead.';};
  speechSynthesis.speak(u);$('voice-feedback').textContent='Reading a guided prompt, not a live AI conversation.';
});
let deadline=0,clock;
function updateTimer(){
  const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
  $('timer').textContent=[Math.floor(seconds/60),seconds%60].map(x=>String(x).padStart(2,'0')).join(':');
  if(!seconds)endSession();
  else if(seconds<=60)$('session-state').textContent='Final minute · prepare your summary';
}
function endSession(){clearInterval(clock);deadline=0;$('session-state').textContent='Session ended · save your reflection';$('start-session').disabled=false;$('end-session').disabled=true;if('speechSynthesis' in window)speechSynthesis.cancel();}
$('start-session').addEventListener('click',()=>{deadline=Date.now()+900000;$('session-state').textContent='Check-in in progress';$('start-session').disabled=true;$('end-session').disabled=false;updateTimer();clock=setInterval(updateTimer,250);toast('Start with the guided prompts.');});
$('end-session').addEventListener('click',endSession);
$('checkin-form').addEventListener('submit',e=>{
  e.preventDefault();
  const parts=[['Studied',$('studied').value.trim()],['Challenge',$('challenge').value.trim()],['Next step',$('next-step').value.trim()]].filter(a=>a[1]);
  if(!parts.length){toast('Add at least one fictional reflection first.');return;}
  $('draft').value=parts.map(a=>a.join(': ')).join('\n').slice(0,600);$('draft-panel').hidden=false;toast('Draft ready. Review it before saving.');
});
$('save-draft').addEventListener('click',()=>{
  const text=$('draft').value.trim();
  if(text.length<3){toast('Enter a short summary first.');return;}
  state.summaries.push({text,at:Date.now()});save();
  ['studied','challenge','next-step','draft'].forEach(id=>$(id).value='');$('draft-panel').hidden=true;render();toast('Approved study summary saved in this browser.');
});
const riskForm=$('risk-form');
const labels={logistic:'Logistic Regression',forest:'Random Forest',boost:'XGBoost'};
function renderRisk(){
  const el=$('risk-results');el.replaceChildren();
  const saved=state.risks[riskForm.elements.window.value];
  if(!saved){empty(el,'Choose an observation window and calculate estimates to compare the models.');return;}
  const caption=document.createElement('p');caption.className='small';caption.textContent='Day '+saved.window+' · calculated '+date(saved.at);el.append(caption);
  Object.entries(saved.probabilities).forEach(([name,p])=>bar(el,labels[name],p,true));
}
riskForm.elements.window.addEventListener('change',()=>{const w=+riskForm.elements.window.value;riskForm.elements.active_days.max=w;riskForm.elements.last_submission_day.max=w-1;renderRisk();});
riskForm.addEventListener('submit',async e=>{
  e.preventDefault();
  const fields=Object.fromEntries([...new FormData(riskForm)].map(([k,v])=>[k,Number(v)]));
  if(!validateRisk(fields)){$('risk-status').textContent='Clicks, active days and sites must be consistent and within the observation window. Enter −1 only when no assignments were submitted.';return;}
  $('run-risk').disabled=true;$('risk-status').textContent='Loading trained model assets…';
  try{
    const m=await getModel(fields.window);
    const probabilities=evaluateRisk(m,features.map(k=>fields[k]));
    state.risks[fields.window]={window:fields.window,probabilities,at:Date.now()};save();
    $('risk-status').textContent='All three model estimates calculated locally.';renderRisk();
  } catch(err){$('risk-status').textContent=err.message;}
  finally{$('run-risk').disabled=false;}
});
$('sharing').addEventListener('change',()=>{state.sharing=$('sharing').checked;save();render();toast(state.sharing?'Simulated teacher sharing enabled.':'Sharing disabled.');});
$('save-time').addEventListener('click',()=>{
  if(!$('schedule-time').value){toast('Choose a time first.');return;}
  state.time=$('schedule-time').value;state.scheduled=true;state.lastReminder='';save();render();toast('Reminder preference saved.');
});
$('pause-schedule').addEventListener('click',()=>{state.scheduled=false;save();render();toast('Reminder paused.');});
$('reset-demo').addEventListener('click',()=>{
  if(!confirm('Delete all local Asikon demo entries and reset preferences?'))return;
  if(deadline)endSession();
  state=clean();save();render();$('practice-result').hidden=true;$('draft-panel').hidden=true;
  ['studied','challenge','next-step','draft','answer'].forEach(id=>$(id).value='');
  $('reset-feedback').textContent='Local demo data reset.';toast('Demo data cleared.');
});
function checkReminder(){
  if(!state.scheduled)return;
  const now=new Date(),time=[now.getHours(),now.getMinutes()].map(v=>String(v).padStart(2,'0')).join(':');
  const key=now.getFullYear()+'-'+(now.getMonth()+1)+'-'+now.getDate();
  if(time===state.time&&state.lastReminder!==key){state.lastReminder=key;save();toast('Time for your Asikon study check-in.');}
}
setInterval(checkReminder,10000);checkReminder();
page(location.hash.slice(1)||'home',false);
