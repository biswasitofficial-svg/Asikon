import {
  STORAGE_KEY, TOPICS, createDefaultState, normalizeState, checkAnswer,
  questionFor, addAttempt, addTask, setTaskDone, addSession, addReflection,
  topicStats, getOverallStats, getStudySecondsForDate
} from './student-core.mjs';

const $ = id => document.getElementById(id);
let state;
let selectedTopic = 'fractions';
let timer = null;
let timerStartedAt = 0;
let timerRemaining = 25 * 60;
let timerRunning = false;
let toastTimeout;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    state = raw ? normalizeState(JSON.parse(raw)) : createDefaultState();
  } catch {
    state = createDefaultState();
    notify('A new local study profile was started because saved data could not be read.');
  }
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function notify(message) {
  const node = $('toast'); if (!node) return;
  node.textContent = message; node.hidden = false;
  clearTimeout(toastTimeout); toastTimeout = setTimeout(() => node.hidden = true, 3200);
}
function safeDate(value, options = {}) {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(value));
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function setPage(name) {
  const page = document.getElementById(name) ? name : 'home';
  document.querySelectorAll('.page').forEach(node => node.hidden = node.id !== page);
  document.querySelectorAll('[data-nav]').forEach(link => {
    if (link.dataset.nav === page) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  window.scrollTo({top:0,behavior:'smooth'});
  if (page === 'learn') renderLearn();
  if (page === 'planner') renderPlanner();
  if (page === 'progress') renderProgress();
  if (page === 'profile') renderProfile();
}
function topicStatsText(topic) {
  const stats = topicStats(state,topic.id);
  return stats.attempts ? `${stats.correct}/${stats.attempts} correct · ${Math.round(stats.accuracy*100)}%` : 'Not started yet';
}
function renderHome() {
  const name = state.profile.name || 'Student';
  $('greeting-name').textContent = name.split(/\s+/)[0];
  $('avatar-initial').textContent = name.charAt(0).toUpperCase();
  $('today-date').textContent = safeDate(Date.now(),{weekday:'short',month:'short',day:'numeric'});
  const stats = getOverallStats(state);
  const mins = Math.floor(stats.studySeconds/60);
  const goal = state.profile.dailyGoal;
  const percent = Math.min(100,Math.round(mins/goal*100));
  $('goal-time').textContent = `${mins} / ${goal} min`;
  $('goal-percent').textContent = percent+'%';
  $('goal-progress').style.width = percent+'%';
  $('goal-caption').textContent = percent >= 100 ? 'Daily goal reached. Great work!' : `${Math.max(0,goal-mins)} more focused minutes to reach today's goal.`;
  $('stat-answers').textContent = stats.total;
  $('stat-streak').textContent = stats.streak+' days';
  $('stat-accuracy').textContent = stats.accuracy === null ? '—' : Math.round(stats.accuracy*100)+'%';
  const weak = stats.weakTopics[0];
  const topic = TOPICS.find(t=>t.id===(weak?.id || state.currentTopic)) || TOPICS[0];
  $('recommend-icon').textContent=topic.icon; $('recommend-title').textContent=topic.title;
  $('recommend-level').textContent=topic.level.toUpperCase();
  $('recommend-description').textContent=topic.description;
  $('recommend-start').onclick=()=>openTopic(topic.id);
  $('hero-start').onclick=()=>openTopic(topic.id);
  $('home-topics').innerHTML=TOPICS.slice(0,4).map(t=>`<button class="topic-preview" type="button" data-topic="${t.id}"><span class="topic-symbol">${escapeHtml(t.icon)}</span><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(t.category)}</small></button>`).join('');
}
function renderLearn() {
  $('topic-grid').innerHTML=TOPICS.map(t=>{
    const stats=topicStats(state,t.id);
    return `<button class="topic-card" type="button" data-topic="${t.id}" aria-pressed="${selectedTopic===t.id}"><span class="topic-card-top"><span class="topic-symbol">${escapeHtml(t.icon)}</span><span class="level-pill">${escapeHtml(t.level)}</span></span><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(t.description)}</small><span class="topic-card-stat">${stats.attempts} attempts · ${stats.accuracy===null?'New':Math.round(stats.accuracy*100)+'% accuracy'}</span></button>`;
  }).join('');
  document.querySelectorAll('[data-topic]').forEach(button=>button.addEventListener('click',()=>openTopic(button.dataset.topic)));
  renderQuestion();
}
function renderQuestion() {
  const topic=TOPICS.find(t=>t.id===selectedTopic)||TOPICS[0];
  const question=questionFor(topic.id,state.attempts);
  $('practice-category').textContent=topic.category.toUpperCase();
  $('practice-level').textContent=topic.level.toUpperCase();
  $('practice-title').textContent=topic.title;
  $('practice-description').textContent=topic.description;
  $('question-prompt').textContent=question.prompt;
  $('hint-box').textContent=question.hint;
  $('hint-box').hidden=true;
  $('hint-toggle').setAttribute('aria-expanded','false');
  $('hint-toggle').lastElementChild.textContent='＋';
  $('answer-input').value='';
  $('answer-feedback').hidden=true;
  const stats=topicStats(state,topic.id);
  $('topic-progress').textContent=stats.attempts ? `${stats.attempts} attempts · ${stats.correct} correct so far` : 'Your practice history starts here.';
  $('topic-grid').querySelectorAll('[data-topic]').forEach(button=>button.setAttribute('aria-pressed',button.dataset.topic===topic.id?'true':'false'));
}
function openTopic(id) { selectedTopic=TOPICS.some(t=>t.id===id)?id:'fractions';state.currentTopic=selectedTopic;saveState();location.hash='learn';setPage('learn'); }
function submitAnswer(event) {
  event.preventDefault();
  const answer=$('answer-input').value.trim();
  if(!answer){notify('Enter an answer first.');return;}
  const topic=TOPICS.find(t=>t.id===selectedTopic);
  const question=questionFor(selectedTopic,state.attempts);
  const correct=checkAnswer(selectedTopic,question.id,answer);
  state=addAttempt(state,{topicId:selectedTopic,questionId:question.id,answer,correct,at:Date.now()});
  saveState();
  const box=$('answer-feedback');box.hidden=false;box.className='answer-feedback '+(correct?'good':'retry');
  box.replaceChildren();
  const strong=document.createElement('strong');strong.textContent=correct?'That is correct. Nice work!':'Not quite — keep trying.';
  const explanation=document.createElement('p');explanation.textContent=question.explanation;
  const follow=document.createElement('p');follow.textContent=correct?'Try another question to strengthen this skill.':'Use the hint, then try the same idea again in the next question.';
  box.append(strong,explanation,follow);
  $('topic-progress').textContent=topicStats(state,selectedTopic).attempts+' attempts recorded';
  $('next-question').textContent=correct?'Next question ↗':'Try another question ↗';
  renderHome();renderProgress();
}
function renderTasks() {
  $('task-count').textContent=state.tasks.filter(t=>!t.done).length+' open';
  $('task-list').innerHTML=state.tasks.length?state.tasks.map(t=>`<li class="task-item"><input class="task-check" type="checkbox" data-task="${escapeHtml(t.id)}" ${t.done?'checked':''} aria-label="Mark ${escapeHtml(t.title)} complete"><span class="task-text ${t.done?'done':''}">${escapeHtml(t.title)}${t.dueDate?`<small class="task-due">Due ${escapeHtml(t.dueDate)}</small>`:''}</span></li>`).join(''):'<li class="empty-state">No tasks yet. Add one small step you want to complete.</li>';
  $('task-list').querySelectorAll('[data-task]').forEach(input=>input.addEventListener('change',()=>{state=setTaskDone(state,input.dataset.task,input.checked);saveState();renderPlanner();renderHome();}));
}
function renderReflections() {
  $('reflection-list').innerHTML=state.reflections.length?state.reflections.slice(0,5).map(r=>`<article class="reflection-item"><time>${safeDate(r.at,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time>${r.learned?`<p><strong>Learned:</strong> ${escapeHtml(r.learned)}</p>`:''}${r.challenge?`<p><strong>Challenge:</strong> ${escapeHtml(r.challenge)}</p>`:''}</article>`).join(''):'<p class="empty-state">Your reflections will appear here after you save one.</p>';
}
function renderPlanner() {renderTasks();renderReflections();updateTimerDisplay();}
function formatTime(seconds) {const m=Math.floor(seconds/60),s=seconds%60;return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');}
function updateTimerDisplay() {$('timer-display').textContent=formatTime(timerRemaining);$('timer-start').textContent=timerRunning?'Pause focus':'Start focus';$('timer-finish').disabled=!timerStartedAt;}
function tickTimer() {
  if(!timerRunning)return;
  const elapsed=Math.floor((Date.now()-timerStartedAt)/1000);
  timerRemaining=Math.max(0,25*60-elapsed);
  updateTimerDisplay();
  if(timerRemaining===0){timerRunning=false;clearInterval(timer);timer=null;$('timer-caption').textContent='Focus session complete. Save it to your study record.';notify('Focus session complete. Save your session to record it.');}
}
function toggleTimer() {
  if(timerRunning){timerRunning=false;clearInterval(timer);timer=null;$('timer-caption').textContent='Timer paused. Resume when you are ready.';updateTimerDisplay();return;}
  if(!timerStartedAt){timerStartedAt=Date.now();timerRemaining=25*60;}
  else timerStartedAt=Date.now()-(25*60-timerRemaining)*1000;
  timerRunning=true;timer=setInterval(tickTimer,500);$('timer-caption').textContent='You are in a focus session. Keep going.';updateTimerDisplay();
}
function finishTimer() {
  if(!timerStartedAt)return;
  if(timerRunning)tickTimer();
  const seconds=Math.floor((25*60-timerRemaining));
  if(seconds>0){state=addSession(state,seconds,timerStartedAt);saveState();notify(`Saved a ${Math.floor(seconds/60)} minute focus session.`);}
  else notify('No focus time to save yet.');
  timerRunning=false;clearInterval(timer);timer=null;timerStartedAt=0;timerRemaining=25*60;
  $('timer-caption').textContent='A focused 25-minute session. Adjust your daily goal in Profile.';
  renderPlanner();renderHome();
}
function renderProgress() {
  const stats=getOverallStats(state);
  $('progress-total').textContent=stats.total;$('progress-correct').textContent=stats.correct;
  $('progress-time').textContent=Math.floor(stats.totalStudySeconds/60)+' min';
  $('progress-streak').textContent=stats.streak+' days';
  const max=Math.max(1,...Array.from({length:7},(_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(6-i));return getStudySecondsForDate(state,d);}));
  $('weekly-chart').innerHTML=Array.from({length:7},(_,i)=>{
    const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(6-i));
    const secs=getStudySecondsForDate(state,d);
    return `<div class="week-column"><strong>${Math.round(secs/60)}m</strong><div class="week-bar-area"><span class="week-bar" style="height:${Math.max(2,secs/max*100)}%"></span></div><small>${safeDate(d,{weekday:'short'}).slice(0,2)}</small></div>`;
  }).join('');
  $('topic-progress-list').innerHTML=TOPICS.map(t=>{
    const s=topicStats(state,t.id),pct=s.accuracy===null?0:Math.round(s.accuracy*100);
    return `<div class="topic-progress-row"><div class="topic-progress-top"><strong>${escapeHtml(t.title)}</strong><span>${s.attempts?pct+'% · '+s.attempts+' attempts':'Not started'}</span></div><div class="mini-track"><span style="width:${pct}%"></span></div></div>`;
  }).join('');
  $('activity-list').innerHTML=state.attempts.length?state.attempts.slice(-8).reverse().map(a=>{
    const t=TOPICS.find(x=>x.id===a.topicId);
    return `<li class="activity-item"><span class="activity-indicator">${a.correct?'✓':'↻'}</span><div><strong>${escapeHtml(t?.title||a.topicId)} · ${a.correct?'Correct':'Needs another try'}</strong><small>${safeDate(a.at,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small></div></li>`;
  }).join(''):'<li class="empty-state">No practice activity yet. Start with one question in Learn.</li>';
}
function renderProfile() {
  const p=state.profile; $('profile-name').value=p.name;$('profile-level').value=p.level;
  $('daily-goal').value=String(p.dailyGoal);$('reminder-enabled').checked=p.reminderEnabled;
  $('reminder-time').value=p.reminderTime;$('profile-name-heading').textContent=p.name;
  $('profile-level-heading').textContent=p.level+' learner';$('profile-avatar').textContent=p.name.charAt(0).toUpperCase();
}
function setReminder() {
  if(!state.profile.reminderEnabled)return;
  const now=new Date(),today=now.toDateString();
  const [h,m]=state.profile.reminderTime.split(':').map(Number);
  if(now.getHours()*60+now.getMinutes()>=h*60+m && state.profile.lastReminderDate!==today){
    state.profile.lastReminderDate=today;saveState();notify('A gentle reminder: take a little time for your learning today.');
  }
}
function bindForms() {
  $('answer-form').addEventListener('submit',submitAnswer);
  $('hint-toggle').addEventListener('click',()=>{
    const expanded=$('hint-toggle').getAttribute('aria-expanded')==='true';
    $('hint-toggle').setAttribute('aria-expanded',String(!expanded));$('hint-box').hidden=expanded;
    $('hint-toggle').lastElementChild.textContent=expanded?'＋':'−';
  });
  $('next-question').addEventListener('click',()=>{renderQuestion();$('answer-input').focus();});
  $('task-form').addEventListener('submit',e=>{e.preventDefault();try{state=addTask(state,$('task-title').value,$('task-due').value);saveState();$('task-title').value='';$('task-due').value='';renderPlanner();notify('Task added to your planner.');}catch(err){notify(err.message);}});
  $('reflection-form').addEventListener('submit',e=>{e.preventDefault();try{state=addReflection(state,$('reflection-learned').value,$('reflection-challenge').value);saveState();$('reflection-learned').value='';$('reflection-challenge').value='';renderPlanner();notify('Reflection saved.');}catch(err){notify(err.message);}});
  $('timer-start').addEventListener('click',toggleTimer);$('timer-finish').addEventListener('click',finishTimer);
  $('profile-form').addEventListener('submit',e=>{e.preventDefault();state.profile.name=$('profile-name').value.trim()||'Student';state.profile.level=$('profile-level').value;state.profile.dailyGoal=Number($('daily-goal').value);saveState();renderProfile();renderHome();notify('Preferences saved.');});
  $('reminder-form').addEventListener('submit',e=>{e.preventDefault();state.profile.reminderEnabled=$('reminder-enabled').checked;state.profile.reminderTime=$('reminder-time').value||'19:00';saveState();$('reminder-status').textContent=state.profile.reminderEnabled?'Reminder enabled while the app is open.':'Reminder paused.';setReminder();});
  $('export-data').addEventListener('click',exportData);
  $('import-data').addEventListener('change',importData);
  $('reset-data').addEventListener('click',resetData);
}
function exportData() {
  const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='asikon-study-backup-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);notify('Your study backup has been exported.');
}
async function importData(event) {
  const file=event.target.files?.[0];if(!file)return;
  try{
    if(file.size>2_000_000)throw new Error('Backup file is too large.');
    const parsed=JSON.parse(await file.text());
    if(!confirm('Import this backup and replace the current local study data?'))return;
    state=normalizeState(parsed);saveState();renderAll();notify('Study backup restored.');
  }catch(err){notify(err.message||'Could not read this backup file.');}
  finally{event.target.value='';}
}
function resetData() {
  if(!confirm('Delete all Asikon study data stored in this browser? This cannot be undone unless you exported a backup.'))return;
  state=createDefaultState();saveState();timerRunning=false;timerStartedAt=0;timerRemaining=25*60;
  if(timer)clearInterval(timer);timer=null;renderAll();notify('Local study data deleted.');
}
function renderAll(){renderHome();renderLearn();renderPlanner();renderProgress();renderProfile();}
function initialize() {
  loadState();bindForms();
  document.querySelectorAll('[data-route]').forEach(b=>b.addEventListener('click',()=>location.hash=b.dataset.route));
  document.querySelectorAll('[data-nav]').forEach(a=>a.addEventListener('click',()=>setPage(a.dataset.nav)));
  window.addEventListener('hashchange',()=>setPage(location.hash.slice(1)));
  renderAll();setPage(location.hash.slice(1)||'home');
  setInterval(setReminder,15000);setReminder();
  if('serviceWorker' in navigator && location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
initialize();
