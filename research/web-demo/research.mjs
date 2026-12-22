import {evidence} from './research-data.mjs';
import {evaluateRisk,validateRisk,getModel,features} from './risk.mjs';
import {materials,mastery} from './learning.mjs';
import {modelNames,rubric,knowledge,feedback,makeReview,taskRecord,selectRisk} from './research-core.mjs';

const el=id=>document.getElementById(id);
const node=(tag,text='',className='')=>{const x=document.createElement(tag);if(text!=='')x.textContent=text;if(className)x.className=className;return x;};
const num=v=>Number(v).toLocaleString('en-US');
const pct=v=>(v*100).toFixed(1)+'%';
const key='asikon-browser-profile', tokenKey='study-token';
const sections=['overview','student','kt','risk','feedback','checkin','progress','teacher','evaluation'];
function profile(){
  let p;try{p=JSON.parse(localStorage.getItem(key)||'null');}catch{}
  if(!p?.token||!Array.isArray(p.topics))p={token:crypto.randomUUID(),alias:'Demo-Asikon',topics:[],risks:{},summaries:[],attemptLog:[]};
  localStorage.setItem(tokenKey,p.token);saveProfile(p);return p;
}
function saveProfile(p){localStorage.setItem(key,JSON.stringify(p));}
function stats(id,values){el(id).replaceChildren(...values.map(([value,label])=>{let n=node('article','','stat');n.append(node('strong',String(value)),node('small',label));return n;}));}
function list(id,values,empty){el(id).replaceChildren(...(values.length?values:[empty]).map(v=>node('li',v)));}
function meter(label,value){const box=node('div','','meter'),header=node('div','','meter-head'),track=node('div','','track'),fill=node('span');header.append(node('span',label),node('strong',pct(value)));fill.style.width=Math.max(0,Math.min(100,value*100))+'%';track.append(fill);box.append(header,track);return box;}
function table(id,columns,rows){
 const wrap=node('div','','table-wrap'),t=node('table'),h=node('thead'),b=node('tbody'),tr=node('tr');
 for(const v of columns){const th=node('th',v);th.scope='col';tr.append(th);}h.append(tr);
 for(const row of rows){const trow=node('tr');for(const v of row)trow.append(node('td',String(v)));b.append(trow);}
 t.append(h,b);wrap.append(t);el(id).replaceChildren(wrap);
}
function reportContent(container,report){
 const children=[node('p','Report '+report.id+' · DEMO DATA','small'),node('h3','Recommended next task'),node('p',report.task),node('h3','Evidence and reason'),node('p',report.reason),node('p','Evidence: '+report.evidenceSources.join(' · '),'small'),node('h3','Completion check'),node('p',report.check),node('h3','Next adjustment'),node('p',report.next)];
 if(report.risk)children.push(node('p',modelNames[report.risk.model]+' · Day '+report.risk.window+' · '+pct(report.risk.probability)+' illustrative estimate','small'));
 for(const item of report.items){let a=node('a','Learning material: '+item.topic,'quiet research-link');a.href=item.source;a.target='_blank';a.rel='noopener';children.push(a);}
 container.replaceChildren(...children);
}
function renderStudent(p){
 const selected=selectRisk(p),concepts=knowledge(p),report=feedback(p),count=p.topics.reduce((sum,t)=>sum+(Number(t.attempts)||0),0);
 stats('student-metrics',[[count,'Answers submitted'],[report.weak.length,'Topics to revisit'],[(p.checkInLog||[]).length,'Saved simulated check-ins']]);
 const ms=el('mastery-list');ms.replaceChildren(...concepts.map(c=>c.mastery===null?node('p',c.topic+' — no event-level evidence yet','small'):meter(c.topic,c.mastery)));
 list('student-followup',report.weak,'No current follow-up topic.');
 list('student-notes',(p.summaries||[]).map(x=>x.summary),'No notes saved.');
 el('student-risk').replaceChildren(selected?meter(modelNames[selected.model]+' · Day '+selected.window,selected.probability):node('p','No risk estimate selected.'));
}
const illustration=[];
function renderBkt(){
 const topic=el('kt-topic').value,rows=illustration.filter(x=>x.topic===topic),m=mastery(rows,topic),next=m*.9+(1-m)*.2;
 el('kt-state').replaceChildren(meter('Estimated mastery',m),meter('Next-response correctness',next),node('p',rows.length+' simulated observations; fixed parameters (prior .30, learning .10, guess .20, slip .10).','small'));
}
function renderEvidence(){
 const pooled=evidence.kt.find(r=>r.fold==='pooled');
 stats('overview-metrics',[[num(evidence.ktRun.usable_turns),'CoMTA evaluated turns'],[num(evidence.riskRun.test_enrollments),'OULAD test enrollments'],['14 / 28','Prediction windows (days)']]);
 stats('kt-metrics',[[num(evidence.ktRun.usable_dialogues),'Usable CoMTA dialogues'],[num(evidence.ktRun.concepts),'Knowledge components'],[pooled.roc_auc.toFixed(3),'Pooled ROC AUC · fixed BKT']]);
 const ktRows=evidence.kt.map(r=>[r.fold==='pooled'?'Pooled':r.fold,num(r.n),r.roc_auc.toFixed(3),pct(r.accuracy),pct(r.precision),pct(r.recall),pct(r.f1)]);
 const cols=['Fold','Turns','ROC AUC','Accuracy','Precision','Recall','F1'];
 table('kt-folds',cols,ktRows);table('eval-kt',cols,ktRows);
 table('risk-table',['Model','Days','N','ROC AUC','AP','Accuracy','Precision','Recall','F1','Brier'],evidence.risk.map(r=>[r.model,r.window,num(r.n),r.roc_auc.toFixed(3),r.pr_auc_ap.toFixed(3),pct(r.accuracy),pct(r.precision),pct(r.recall),pct(r.f1),r.brier.toFixed(3)]));
 renderChart();
}
function renderChart(){
 const metric=el('metric-name').value;el('risk-chart').replaceChildren(...evidence.risk.map(r=>{
  const row=node('div','','chart-row'),label=node('span',r.model+' · '+r.window+'d','chart-label'),bar=node('div','','chart-bar'+(r.window===28?' day28':'')),fill=node('i');
  fill.style.width=(r[metric]*100)+'%';bar.append(fill,node('b',r[metric].toFixed(3)));row.append(label,bar);return row;
 }));
}
let lastRisk;
function riskBounds(){
 const form=el('research-risk-form'),window=Number(el('risk-window').value);
 form.elements.active_days.max=window;form.elements.last_submission_day.max=window-1;
}
function renderRiskOutput(){
 const p=lastRisk;if(!p)return;
 el('risk-outputs').replaceChildren(...Object.entries(p.scores).map(([k,v])=>meter(modelNames[k]+' · Day '+p.window,v)));el('risk-select').hidden=false;
}
function renderProgress(p){
 const report=feedback(p);reportContent(el('progress-task'),report);
 const records=p.tasks||[],target=el('task-log');target.replaceChildren();
 if(!records.length)target.append(node('p','No tasks have been added yet.'));
 for(const item of records.slice().reverse()){
  const box=node('div','','task-log-card'),sel=node('select');sel.setAttribute('aria-label','Task progress');for(const stage of ['Not started','In progress','Completed']){const opt=node('option',stage);opt.value=stage;sel.append(opt);}sel.value=item.stage;
  sel.onchange=()=>{const updated=profile(),task=(updated.tasks||[]).find(x=>x.id===item.id);if(task){task.stage=sel.value;task.updatedAt=new Date().toISOString();saveProfile(updated);}};
  box.append(node('h3',item.task),node('p',new Date(item.at).toLocaleString(),'small'),node('p',item.check,'small'),sel);target.append(box);
 }
 const summary=el('summary-log');summary.replaceChildren();
 for(const item of (p.checkInLog||[]).slice().reverse()){const box=node('div','','task-log-card');box.append(node('h3',new Date(item.at).toLocaleString()),node('p','Study: '+item.study),node('p','Challenge: '+item.challenge),node('p','Confidence '+item.confidence+'/5 · '+item.progress,'small'));summary.append(box);}
 if(!summary.children.length)summary.append(node('p','No simulated check-in saved.'));
 el('track-task').disabled=records.some(x=>x.id===report.id);el('track-task').textContent=el('track-task').disabled?'Already added':'Add task to progress log';
}
function renderCheckin(p){
 const report=feedback(p);
 el('checkin-next').replaceChildren(node('p',report.task),node('p',report.reason,'small'));
 const entries=(p.attemptLog||[]).slice().reverse().map(a=>[new Date(a.at).toLocaleString(),a.topic,a.correct?'Correct':'Needs practice']);
 if(entries.length)table('checkin-log',['Time','Concept','Result'],entries);else el('checkin-log').replaceChildren(node('p','No event-level practice history yet.'));
}
function renderReviews(p){
 const records=p.researchReviews||[];el('review-count').textContent=records.length+' test records';
 if(records.length)table('review-history',['UTC time','Report','Score','Comment','Verification'],records.slice().reverse().map(x=>[x.at,x.reportId,x.total+'/10',x.comment||'—',x.verification]));
 else el('review-history').replaceChildren(node('p','No test reviews have been saved.'));
}
function route(){
 const selected=sections.includes(location.hash.slice(1))?location.hash.slice(1):'overview';
 for(const page of sections)el(page).hidden=page!==selected;
 document.querySelectorAll('#research-nav a').forEach(a=>{if(a.hash==='#'+selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 const p=profile(),report=feedback(p);
 renderStudent(p);renderBkt();renderCheckin(p);renderProgress(p);renderReviews(p);reportContent(el('feedback-report'),report);reportContent(el('teacher-report'),report);window.scrollTo(0,0);
}
el('kt-topic').onchange=renderBkt;
document.querySelectorAll('[data-bkt]').forEach(b=>b.onclick=()=>{illustration.push({topic:el('kt-topic').value,correct:b.dataset.bkt==='true'});renderBkt();});
el('kt-reset').onclick=()=>{illustration.length=0;renderBkt();};
el('metric-name').onchange=renderChart;
el('risk-window').onchange=riskBounds;
el('risk-sample').onclick=()=>{const sample={clicks:42,active_days:6,sites:8,submitted:1,last_submission_day:12};for(const [k,v] of Object.entries(sample))el('research-risk-form').elements[k].value=v;};
el('research-risk-form').onsubmit=async e=>{
 e.preventDefault();const data=Object.fromEntries([...new FormData(e.currentTarget)].map(([k,v])=>[k,Number(v)])),status=el('risk-status');
 if(!validateRisk(data)){status.textContent='Enter consistent clicks, active days and sites within the chosen observation window.';return;}
 el('run-risk').disabled=true;el('risk-select').hidden=true;lastRisk=null;status.textContent='Loading trained model parameters…';
 try{const model=await getModel(data.window),scores=evaluateRisk(model,features.map(k=>data[k]));lastRisk={window:data.window,input:data,scores};renderRiskOutput();status.textContent='All three trained estimates are ready.';}
 catch(error){status.textContent=error.message;el('risk-outputs').replaceChildren(node('p','No estimate available.'));}
 finally{el('run-risk').disabled=false;}
};
el('save-risk').onclick=()=>{if(!lastRisk)return;const p=profile(),model=el('select-model').value;p.researchRisk={model,window:lastRisk.window,probability:lastRisk.scores[model],source:'OULAD-trained model · illustrative input'};p.risks={...p.risks,[lastRisk.window]:lastRisk.scores};saveProfile(p);el('risk-status').textContent='Selected estimate added to the synthetic profile.';};
el('track-task').onclick=()=>{const p=profile(),report=feedback(p);p.tasks=p.tasks||[];if(!p.tasks.some(x=>x.id===report.id)){p.tasks.push(taskRecord(report));saveProfile(p);}renderProgress(p);};
let deadline=0,tick;
function timer(){
 const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));el('timer-display').textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
 if(!remaining){clearInterval(tick);el('start-timer').disabled=false;el('stop-timer').hidden=true;el('checkin-status').textContent='Study timer finished. You can save the simulated check-in.';}
}
el('start-timer').onclick=()=>{deadline=Date.now()+15*60*1000;clearInterval(tick);tick=setInterval(timer,1000);el('start-timer').disabled=true;el('stop-timer').hidden=false;timer();};
el('stop-timer').onclick=()=>{clearInterval(tick);el('timer-display').textContent='15:00';el('start-timer').disabled=false;el('stop-timer').hidden=true;};
el('checkin-form').onsubmit=e=>{
 e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget)),p=profile();
 if(!data.study.trim()||!data.challenge.trim()){el('checkin-status').textContent='Enter a study and challenge example.';return;}
 p.checkInLog=[...(p.checkInLog||[]),{study:data.study.trim(),challenge:data.challenge.trim(),confidence:Number(data.confidence),progress:data.progress,at:new Date().toISOString()}];
 saveProfile(p);e.currentTarget.reset();el('stop-timer').click();el('checkin-status').textContent='Simulated check-in saved on this device.';renderCheckin(p);
};
for(const criterion of rubric){const lab=node('label',criterion),sel=node('select');sel.name=criterion;for(let i=0;i<=2;i++){const option=node('option',String(i));option.value=String(i);sel.append(option);}lab.append(sel);el('rubric-fields').append(lab);}
el('rubric-form').onchange=()=>{const d=new FormData(el('rubric-form'));el('rubric-total').textContent=String(rubric.reduce((s,k)=>s+Number(d.get(k)),0));};
el('rubric-form').onsubmit=e=>{
 e.preventDefault();const form=e.currentTarget,d=new FormData(form),p=profile(),scores=Object.fromEntries(rubric.map(k=>[k,Number(d.get(k))]));
 try{const record=makeReview(feedback(p),scores,d.get('comment'));p.researchReviews=[...(p.researchReviews||[]),record];saveProfile(p);form.reset();el('rubric-total').textContent='0';el('review-status').textContent='Local test review saved; not a verified teacher audit.';renderReviews(p);}
 catch(err){el('review-status').textContent=err.message;}
};
renderEvidence();riskBounds();route();window.addEventListener('hashchange',route);window.addEventListener('pageshow',route);
