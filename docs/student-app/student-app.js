import {
  STORAGE_KEY, TOPICS, createDefaultState, normalizeState, checkAnswer,
  questionFor, addAttempt, addTask, setTaskDone, addSession, addReflection,
  topicStats, getOverallStats, getStudySecondsForDate
} from './student-core.mjs';

const $ = id => document.getElementById(id);
let state;
let selectedTopic = 'fractions';
let dashboardTab = 'overview';
let timer = null;
let timerStartedAt = 0;
let timerRemaining = 25 * 60;
let timerRunning = false;
let toastTimeout;
let aiReady = false;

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
function safeDate(value, options = {}) { return new Intl.DateTimeFormat(undefined, options).format(new Date(value)); }
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function firstName() { return (state.profile.name || 'Student').trim().split(/\s+/)[0] || 'Student'; }
let chatMode = 'practice';
function setChatMode(mode) {
  chatMode = mode === 'ai' ? 'ai' : 'practice';
  $('practice-chat').hidden = chatMode !== 'practice';
  $('ai-chat-panel').hidden = chatMode !== 'ai';
  document.querySelectorAll('[data-chat-mode]').forEach(button => {
    button.setAttribute('aria-selected', String(button.dataset.chatMode === chatMode));
  });
  if (chatMode === 'ai') renderAiChat();
  else renderStudyChat();
}
function setPage(name) {
  if (name === 'ai-chat') { chatMode = 'ai'; name = 'chat'; }
  const page = document.getElementById(name) ? name : 'home';
  document.querySelectorAll('.page').forEach(node => node.hidden = node.id !== page);
  document.querySelectorAll('[data-nav]').forEach(link => {
    if (link.dataset.nav === page) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  if (page === 'learn') renderLearn();
  if (page === 'chat') setChatMode(chatMode);
  if (page === 'dashboard') renderDashboard();
  if (page === 'profile') renderProfile();
  window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
function navigate(page) { location.hash = page; setPage(page); }
function openDashboard(tab = 'overview') { dashboardTab = tab; location.hash = 'dashboard'; setPage('dashboard'); }
function setDashboardTab(tab) {
  dashboardTab = ['overview','planning','progress'].includes(tab) ? tab : 'overview';
  document.querySelectorAll('[data-dashboard-tab]').forEach(button => button.setAttribute('aria-selected',String(button.dataset.dashboardTab===dashboardTab)));
  document.querySelectorAll('.dashboard-panel').forEach(panel => panel.hidden = panel.id !== 'dashboard-'+dashboardTab);
  if (dashboardTab === 'planning') renderPlanner();
  if (dashboardTab === 'progress') renderProgress();
  if (dashboardTab === 'overview') renderDashboardOverview();
}
function renderHome() {
  const name = firstName();
  $('greeting-name').textContent = name;
  $('avatar-initial').textContent = name.charAt(0).toUpperCase();
  $('today-date').textContent = safeDate(Date.now(),{weekday:'short',month:'short',day:'numeric'});
  const stats = getOverallStats(state);
  const mins = Math.floor(stats.studySeconds/60);
  const goal = state.profile.dailyGoal;
  const percent = Math.min(100,Math.round(mins/goal*100));
  $('goal-time').textContent = `${mins} / ${goal} min`;
  $('goal-percent').textContent = percent+'%';
  $('goal-progress').style.width = percent+'%';
  $('goal-caption').textContent = percent >= 100 ? 'Daily goal reached. Great work!' : `${Math.max(0,goal-mins)} more focused minutes to reach today’s goal.`;
  $('stat-answers').textContent = stats.total;
  $('stat-streak').textContent = stats.streak+' days';
  $('stat-accuracy').textContent = stats.accuracy === null ? '—' : Math.round(stats.accuracy*100)+'%';
  const topic = TOPICS.find(t=>t.id===(stats.weakTopics[0]?.id || state.currentTopic)) || TOPICS[0];
  $('recommend-icon').textContent=topic.icon; $('recommend-title').textContent=topic.title;
  $('recommend-level').textContent=topic.level.toUpperCase();
  $('recommend-description').textContent=topic.description;
  $('recommend-start').onclick=()=>openTopic(topic.id);
  $('hero-start').onclick=()=>openTopic(topic.id);
  $('home-topics').innerHTML=TOPICS.slice(0,4).map(t=>`<button class="topic-preview" type="button" data-topic="${t.id}"><span class="topic-symbol">${escapeHtml(t.icon)}</span><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(t.category)}</small></button>`).join('');
  $('home-topics').querySelectorAll('[data-topic]').forEach(button=>button.addEventListener('click',()=>openTopic(button.dataset.topic)));
}
function renderLearn() {
  $('topic-grid').innerHTML=TOPICS.map(t=>{
    const stats=topicStats(state,t.id);
    return `<button class="topic-card" type="button" data-topic="${t.id}" aria-pressed="${selectedTopic===t.id}"><span class="topic-card-top"><span class="topic-symbol">${escapeHtml(t.icon)}</span><span class="level-pill">${escapeHtml(t.level)}</span></span><strong>${escapeHtml(t.title)}</strong><small>${escapeHtml(t.description)}</small><span class="topic-card-stat">${stats.attempts} attempts · ${stats.accuracy===null?'New':Math.round(stats.accuracy*100)+'% accuracy'}</span></button>`;
  }).join('');
  $('topic-grid').querySelectorAll('[data-topic]').forEach(button=>button.addEventListener('click',()=>openTopic(button.dataset.topic)));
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
function openTopic(id) { selectedTopic=TOPICS.some(t=>t.id===id)?id:'fractions';state.currentTopic=selectedTopic;saveState();navigate('learn'); }
function submitAnswer(event) {
  event.preventDefault();
  const answer=$('answer-input').value.trim();
  if(!answer){notify('Enter an answer first.');return;}
  const question=questionFor(selectedTopic,state.attempts);
  const correct=checkAnswer(selectedTopic,question.id,answer);
  state=addAttempt(state,{topicId:selectedTopic,questionId:question.id,answer,correct,at:Date.now()});
  saveState();
  const box=$('answer-feedback');box.hidden=false;box.className='answer-feedback '+(correct?'good':'retry');box.replaceChildren();
  const strong=document.createElement('strong');strong.textContent=correct?'That is correct. Nice work!':'Not quite — keep trying.';
  const explanation=document.createElement('p');explanation.textContent=question.explanation;
  const follow=document.createElement('p');follow.textContent=correct?'Try another question to strengthen this skill.':'Use the hint, then try the next question.';
  box.append(strong,explanation,follow);
  $('topic-progress').textContent=topicStats(state,selectedTopic).attempts+' attempts recorded';
  $('next-question').textContent=correct?'Next question ↗':'Try another question ↗';
  renderHome();renderDashboardOverview();renderProgress();
}
function renderTaskList() {
  $('task-count').textContent=state.tasks.filter(t=>!t.done).length+' open';
  $('task-list').innerHTML=state.tasks.length?state.tasks.map(t=>`<li class="task-item"><input class="task-check" type="checkbox" data-task="${escapeHtml(t.id)}" ${t.done?'checked':''} aria-label="Mark ${escapeHtml(t.title)} complete"><span class="task-text ${t.done?'done':''}">${escapeHtml(t.title)}${t.dueDate?`<small class="task-due">Due ${escapeHtml(t.dueDate)}</small>`:''}</span></li>`).join(''):'<li class="empty-state">No tasks yet. Add one small step you want to complete.</li>';
  $('task-list').querySelectorAll('[data-task]').forEach(input=>input.addEventListener('change',()=>{state=setTaskDone(state,input.dataset.task,input.checked);saveState();renderPlanner();renderDashboardOverview();}));
}
function renderReflections() {
  $('reflection-list').innerHTML=state.reflections.length?state.reflections.slice(0,5).map(r=>`<article class="reflection-item"><time>${safeDate(r.at,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time>${r.learned?`<p><strong>Learned:</strong> ${escapeHtml(r.learned)}</p>`:''}${r.challenge?`<p><strong>Challenge:</strong> ${escapeHtml(r.challenge)}</p>`:''}</article>`).join(''):'<p class="empty-state">Your reflections will appear here after you save one.</p>';
}
function renderPlanner() { renderTaskList();renderReflections();updateTimerDisplay(); }
function renderDashboardOverview() {
  const stats=getOverallStats(state),mins=Math.floor(stats.studySeconds/60),goal=state.profile.dailyGoal;
  $('dash-total').textContent=stats.total;$('dash-accuracy').textContent=stats.accuracy===null?'—':Math.round(stats.accuracy*100)+'%';
  $('dash-streak').textContent=stats.streak+' days';$('dash-today-time').textContent=mins+' min';
  $('dashboard-goal-time').textContent=`${mins} / ${goal} min`;
  const pct=Math.min(100,Math.round(mins/goal*100));
  $('dashboard-goal-percent').textContent=pct+'%';$('dashboard-goal-progress').style.width=pct+'%';
  $('dashboard-goal-caption').textContent=pct>=100?'Daily goal reached. Great work!':`${Math.max(0,goal-mins)} more minutes to reach today’s goal.`;
  const open=state.tasks.filter(t=>!t.done).slice(0,3);
  $('dashboard-task-preview').innerHTML=open.length?open.map(t=>`<div class="dashboard-task-row"><span class="task-mini-dot"></span><span>${escapeHtml(t.title)}</span><small>${t.dueDate?escapeHtml(t.dueDate):'No due date'}</small></div>`).join(''):'<div class="dashboard-empty">Your plan is clear. Add a small task when you are ready.</div>';
}
function formatTime(seconds) {const m=Math.floor(seconds/60),s=seconds%60;return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');}
function updateTimerDisplay() {$('timer-display').textContent=formatTime(timerRemaining);$('timer-start').textContent=timerRunning?'Pause focus':'Start focus';$('timer-finish').disabled=!timerStartedAt;}
function tickTimer() {
  if(!timerRunning)return;
  timerRemaining=Math.max(0,Math.floor((25*60)-(Date.now()-timerStartedAt)/1000));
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
  const seconds=Math.floor(25*60-timerRemaining);
  if(seconds>0){state=addSession(state,seconds,timerStartedAt);saveState();notify(`Saved a ${Math.floor(seconds/60)} minute focus session.`);}
  else notify('No focus time to save yet.');
  timerRunning=false;clearInterval(timer);timer=null;timerStartedAt=0;timerRemaining=25*60;
  $('timer-caption').textContent='A focused 25-minute session. Your progress is saved on this device.';
  renderPlanner();renderDashboardOverview();renderProgress();renderHome();
}
function renderProgress() {
  const stats=getOverallStats(state);
  $('progress-total').textContent=stats.total;$('progress-correct').textContent=stats.correct;
  $('progress-time').textContent=Math.floor(stats.totalStudySeconds/60)+' min';$('progress-streak').textContent=stats.streak+' days';
  const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-(6-i));return {date:d,seconds:getStudySecondsForDate(state,d)};});
  const max=Math.max(1,...days.map(d=>d.seconds));
  $('weekly-chart').innerHTML=days.map(({date,seconds})=>`<div class="week-column"><strong>${Math.round(seconds/60)}m</strong><div class="week-bar-area"><span class="week-bar" style="height:${Math.max(2,seconds/max*100)}%"></span></div><small>${safeDate(date,{weekday:'short'}).slice(0,2)}</small></div>`).join('');
  $('topic-progress-list').innerHTML=TOPICS.map(t=>{const s=topicStats(state,t.id),pct=s.accuracy===null?0:Math.round(s.accuracy*100);return `<div class="topic-progress-row"><div class="topic-progress-top"><strong>${escapeHtml(t.title)}</strong><span>${s.attempts?pct+'% · '+s.attempts+' attempts':'Not started'}</span></div><div class="mini-track"><span style="width:${pct}%"></span></div></div>`;}).join('');
  $('activity-list').innerHTML=state.attempts.length?state.attempts.slice(-8).reverse().map(a=>{const t=TOPICS.find(x=>x.id===a.topicId);return `<li class="activity-item"><span class="activity-indicator">${a.correct?'✓':'↻'}</span><div><strong>${escapeHtml(t?.title||a.topicId)} · ${a.correct?'Correct':'Needs another try'}</strong><small>${safeDate(a.at,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small></div></li>`;}).join(''):'<li class="empty-state">No practice activity yet. Start with one question in Learning.</li>';
}
function renderDashboard() {setDashboardTab(dashboardTab);renderDashboardOverview();renderPlanner();renderProgress();}
function renderProfile() {
  const p=state.profile,stats=getOverallStats(state);
  $('profile-name').value=p.name;$('profile-level').value=p.level;$('daily-goal').value=String(p.dailyGoal);
  $('reminder-enabled').checked=p.reminderEnabled;$('reminder-time').value=p.reminderTime;
  $('profile-name-heading').textContent=p.name;$('profile-level-heading').textContent=p.level+' learner';
  $('profile-avatar').textContent=p.name.charAt(0).toUpperCase();
  $('profile-stat-streak').textContent=stats.streak;$('profile-stat-accuracy').textContent=stats.accuracy===null?'—':Math.round(stats.accuracy*100)+'%';
  $('profile-stat-time').textContent=Math.floor(stats.totalStudySeconds/60)+'m';
}
function addStudyMessage(role,text) {
  state.studyChat.push({role,text:String(text).slice(0,1600),at:Date.now()});
  state.studyChat=state.studyChat.slice(-200);
}
function bubble(container,role,text) {
  const item=document.createElement('div');item.className='chat-bubble '+role;
  const label=document.createElement('span');label.className='bubble-label';label.textContent=role==='student'||role==='user'?'YOU':role==='tutor'?'ASIKON PRACTICE':'ASIKON AI';
  const body=document.createElement('p');body.textContent=text;item.append(label,body);container.append(item);
}
function renderStudyChat() {
  const select=$('chat-topic');
  if(!select.options.length)select.innerHTML=TOPICS.map(t=>`<option value="${t.id}">${escapeHtml(t.title)}</option>`).join('');
  select.value=selectedTopic;
  const container=$('chat-messages');container.replaceChildren();
  if(!state.studyChat.length){
    const question=questionFor(selectedTopic,state.attempts);
    bubble(container,'tutor',`Hi ${firstName()}! Let’s practise ${TOPICS.find(t=>t.id===selectedTopic).title}. Try this question: ${question.prompt}\n\nType “hint” if you want a clue before answering.`);
  } else state.studyChat.forEach(message=>bubble(container,message.role,message.text));
  container.scrollTop=container.scrollHeight;
}
function submitStudyChat(event) {
  event.preventDefault();const text=$('chat-input').value.trim();if(!text)return;
  const question=questionFor(selectedTopic,state.attempts);
  addStudyMessage('student',text);
  if(/^(hint|help|clue)$/i.test(text)){
    addStudyMessage('tutor',`Here is a hint: ${question.hint}\n\nTake your time, then send your answer.`);
  } else {
    const correct=checkAnswer(selectedTopic,question.id,text);
    state=addAttempt(state,{topicId:selectedTopic,questionId:question.id,answer:text,correct,at:Date.now()});
    const next=questionFor(selectedTopic,state.attempts);
    addStudyMessage('tutor',correct?`Correct — well done! ${question.explanation}\n\nNext question: ${next.prompt}`:`Not quite. ${question.explanation}\n\nHint: ${question.hint}\n\nTry this next question: ${next.prompt}`);
  }
  state.currentTopic=selectedTopic;saveState();$('chat-input').value='';renderStudyChat();renderHome();renderDashboardOverview();renderProgress();
}
function clearStudyChat() {
  if(!confirm('Start a new guided practice conversation? Your previous answers will remain in your practice history.'))return;
  state.studyChat=[];saveState();renderStudyChat();
}
function setAiStatus(ready,message) {
  aiReady=ready;const node=$('ai-status');node.classList.toggle('ready',ready);
  node.replaceChildren();const dot=document.createElement('span');dot.className='status-dot';const text=document.createElement('span');text.textContent=message;node.append(dot,text);
  $('ai-chat-send').disabled=!ready;$('ai-chat-input').disabled=!ready;
  $('ai-chat-input').placeholder=ready?'Ask your study question…':'AI tutor setup is required before sending messages.';
  $('ai-suggestions').querySelectorAll('button').forEach(button=>button.disabled=!ready);
}
async function checkAiAvailability() {
  try{
    const response=await fetch('/api/ai-chat',{method:'GET',headers:{'Accept':'application/json'},cache:'no-store'});
    const data=await response.json();
    if(response.ok&&data.configured)setAiStatus(true,'AI tutor connected · messages are processed securely through Asikon’s server.');
    else setAiStatus(false,'AI tutor is not connected yet. Add OPENAI_API_KEY to the Asikon Vercel project environment variables.');
  }catch{setAiStatus(false,'AI tutor service is not available on this deployment yet.');}
}
function renderAiChat() {
  const container=$('ai-chat-messages');container.replaceChildren();
  if(!state.aiChat.length)bubble(container,'assistant',`Hello ${firstName()}! I can help explain a topic, create a revision plan or quiz you. Ask one clear study question to get started.`);
  else state.aiChat.forEach(message=>bubble(container,message.role,message.text));
  container.scrollTop=container.scrollHeight;
}
async function submitAiChat(event) {
  event.preventDefault();const text=$('ai-chat-input').value.trim();if(!text)return;
  if(!aiReady){notify('The AI tutor is not connected yet.');return;}
  state.aiChat.push({role:'user',text,at:Date.now()});state.aiChat=state.aiChat.slice(-200);saveState();
  $('ai-chat-input').value='';renderAiChat();$('ai-chat-send').disabled=true;
  try{
    const messages=state.aiChat.slice(-12).map(({role,text})=>({role,content:text}));
    const response=await fetch('/api/ai-chat',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({messages})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||'The AI tutor could not answer right now.');
    state.aiChat.push({role:'assistant',text:data.reply,at:Date.now()});state.aiChat=state.aiChat.slice(-200);saveState();renderAiChat();
  }catch(error){
    state.aiChat.push({role:'assistant',text:`I couldn’t complete that request: ${error.message} You can try again in a moment.`,at:Date.now()});saveState();renderAiChat();
  }finally{$('ai-chat-send').disabled=!aiReady;$('ai-chat-input').disabled=!aiReady;}
}
function setReminder() {
  if(!state.profile.reminderEnabled)return;
  const now=new Date(),today=now.toDateString(),[h,m]=state.profile.reminderTime.split(':').map(Number);
  if(now.getHours()*60+now.getMinutes()>=h*60+m&&state.profile.lastReminderDate!==today){state.profile.lastReminderDate=today;saveState();notify('A gentle reminder: take a little time for your learning today.');}
}
function exportData() {
  const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='asikon-study-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);notify('Your study backup has been exported.');
}
async function importData(event) {
  const file=event.target.files?.[0];if(!file)return;
  try{if(file.size>2_000_000)throw new Error('Backup file is too large.');const parsed=JSON.parse(await file.text());if(!confirm('Import this backup and replace the current local study data?'))return;state=normalizeState(parsed);saveState();renderAll();notify('Study backup restored.');}
  catch(error){notify(error.message||'Could not read this backup file.');}finally{event.target.value='';}
}
function resetData() {
  if(!confirm('Delete all Asikon study data stored in this browser? This cannot be undone unless you exported a backup.'))return;
  state=createDefaultState();saveState();timerRunning=false;timerStartedAt=0;timerRemaining=25*60;if(timer)clearInterval(timer);timer=null;renderAll();notify('Local study data deleted.');
}
function bindEvents() {
  $('answer-form').addEventListener('submit',submitAnswer);
  $('hint-toggle').addEventListener('click',()=>{const expanded=$('hint-toggle').getAttribute('aria-expanded')==='true';$('hint-toggle').setAttribute('aria-expanded',String(!expanded));$('hint-box').hidden=expanded;$('hint-toggle').lastElementChild.textContent=expanded?'＋':'−';});
  $('next-question').addEventListener('click',()=>{renderQuestion();$('answer-input').focus();});
  $('task-form').addEventListener('submit',event=>{event.preventDefault();try{state=addTask(state,$('task-title').value,$('task-due').value);saveState();$('task-title').value='';$('task-due').value='';renderPlanner();renderDashboardOverview();notify('Task added to your plan.');}catch(error){notify(error.message);}});
  $('reflection-form').addEventListener('submit',event=>{event.preventDefault();try{state=addReflection(state,$('reflection-learned').value,$('reflection-challenge').value);saveState();$('reflection-learned').value='';$('reflection-challenge').value='';renderReflections();notify('Reflection saved.');}catch(error){notify(error.message);}});
  $('timer-start').addEventListener('click',toggleTimer);$('timer-finish').addEventListener('click',finishTimer);
  $('profile-form').addEventListener('submit',event=>{event.preventDefault();state.profile.name=$('profile-name').value.trim()||'Student';state.profile.level=$('profile-level').value;state.profile.dailyGoal=Number($('daily-goal').value);saveState();renderProfile();renderHome();renderDashboardOverview();notify('Profile updated.');});
  $('reminder-form').addEventListener('submit',event=>{event.preventDefault();state.profile.reminderEnabled=$('reminder-enabled').checked;state.profile.reminderTime=$('reminder-time').value||'19:00';saveState();$('reminder-status').textContent=state.profile.reminderEnabled?'Reminder enabled while the app is open.':'Reminder paused.';setReminder();});
  $('export-data').addEventListener('click',exportData);$('import-data').addEventListener('change',importData);$('reset-data').addEventListener('click',resetData);
  $('chat-form').addEventListener('submit',submitStudyChat);$('chat-clear').addEventListener('click',clearStudyChat);
  $('chat-topic').addEventListener('change',event=>{selectedTopic=event.target.value;state.currentTopic=selectedTopic;const topic=TOPICS.find(t=>t.id===selectedTopic);const question=questionFor(selectedTopic,state.attempts);addStudyMessage('tutor',`Let’s switch to ${topic.title}. ${question.prompt}\n\nType “hint” if you want a clue.`);saveState();renderStudyChat();});
  $('ai-chat-form').addEventListener('submit',submitAiChat);
  document.querySelectorAll('[data-chat-mode]').forEach(button=>button.addEventListener('click',()=>setChatMode(button.dataset.chatMode)));
  $('ai-suggestions').querySelectorAll('[data-ai-prompt]').forEach(button=>button.addEventListener('click',()=>{if(!aiReady){notify('The AI tutor is not connected yet.');return;}$('ai-chat-input').value=button.dataset.aiPrompt;$('ai-chat-input').focus();}));
  document.querySelectorAll('[data-nav]').forEach(link=>link.addEventListener('click',()=>{if(link.dataset.nav==='dashboard')dashboardTab='overview';}));
  document.querySelectorAll('[data-route]').forEach(button=>button.addEventListener('click',()=>navigate(button.dataset.route)));
  document.querySelectorAll('[data-dashboard-tab]').forEach(button=>button.addEventListener('click',()=>setDashboardTab(button.dataset.dashboardTab)));
  document.querySelectorAll('[data-dashboard-open]').forEach(button=>button.addEventListener('click',()=>openDashboard(button.dataset.dashboardOpen)));
}
function renderAll() {renderHome();renderLearn();renderStudyChat();renderAiChat();renderDashboard();renderProfile();}
function initialize() {
  loadState();bindEvents();
  window.addEventListener('hashchange',()=>setPage(location.hash.slice(1).split('/')[0]||'home'));
  renderAll();setPage(location.hash.slice(1).split('/')[0]||'home');
  checkAiAvailability();setInterval(setReminder,15000);setReminder();
  if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
initialize();
