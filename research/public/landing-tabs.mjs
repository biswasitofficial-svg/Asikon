import assert from 'node:assert/strict';
import {codeGroups,latestReports} from './latest-evidence.mjs';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>Number(x).toFixed(3), num=x=>{assert(Number.isFinite(x),'Expected numeric aggregate');return x.toLocaleString('en-US');};
const labels=[
 ['overview','Overview','ওভারভিউ'],['methods','Methodology','পদ্ধতি'],['kt','Knowledge Tracing','নলেজ ট্রেসিং'],['risk','Risk Prediction','ঝুঁকি পূর্বাভাস'],['validation','Validation','যাচাই'],['reports','Reports & Data','রিপোর্ট ও ডেটা'],['code','Code','কোড'],['statistic','Statistic','পরিসংখ্যান']
];
const css=`
/* Additive research tab styles; all original landing layout/theme rules remain untouched. */
.research-tabs{max-width:920px;margin:auto;padding:0 16px 9px;display:flex;gap:6px;overflow-x:auto;scrollbar-width:thin;scrollbar-color:var(--line-strong) transparent;font-family:Inter,'Hind Siliguri',sans-serif}
.research-tabs::-webkit-scrollbar{height:4px}.research-tabs::-webkit-scrollbar-thumb{background:var(--line-strong);border-radius:4px}
.research-tab{flex:0 0 auto;white-space:nowrap;padding:9px 12px;border:1px solid transparent;border-radius:10px;background:transparent;color:var(--body);font:inherit;font-size:12px;font-weight:700;cursor:pointer;min-height:38px}
.research-tab[aria-selected="true"]{background:var(--brand-blue);color:#fff;border-color:var(--brand-blue)}
.research-tab:focus-visible{outline:2px solid var(--brand-blue);outline-offset:2px}
.research-panel{max-width:560px;margin:auto;padding:28px 22px 56px;font-family:Inter,'Hind Siliguri',sans-serif;min-height:65vh;overflow:hidden}
.research-panel h2{font-family:'Inter Tight','Hind Siliguri',Inter,sans-serif;font-size:clamp(23px,5vw,30px);line-height:1.2;margin:0 0 14px;letter-spacing:-.025em;color:var(--ink)}
.research-panel h3{font-size:16px;line-height:1.4;margin:0 0 8px;color:var(--ink)}
.research-panel p{margin:6px 0;font-size:14px;line-height:1.65;color:var(--body)}
.research-panel .research-card{padding:16px;margin:14px 0;border-radius:16px;background:var(--card);border:1px solid var(--line)}
.research-panel .research-note{padding:12px 14px;margin:14px 0;border-radius:12px;background:var(--chip);color:var(--ink2);font-size:13px}
.research-panel .research-value{font-size:28px;line-height:1.2;font-weight:800;color:var(--ink);letter-spacing:-.03em}
.research-panel .research-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:14px 0}
.research-panel .research-stats>div{border:1px solid var(--line);background:var(--card);border-radius:13px;padding:12px;min-width:0}
.research-panel .research-stats p{font-size:12px}
.research-panel .research-table{overflow-x:auto;max-width:100%;border:1px solid var(--line);border-radius:12px}
.research-panel table{min-width:100%;border-collapse:collapse;font-size:12px;white-space:nowrap;font-variant-numeric:tabular-nums}
.research-panel th,.research-panel td{padding:10px;text-align:right;border-bottom:1px solid var(--line)}
.research-panel th{color:var(--muted);font-weight:700}
.research-panel td:first-child,.research-panel th:first-child{text-align:left}
.research-panel .research-meter{height:7px;background:var(--line-strong);border-radius:6px;overflow:hidden;margin:6px 0 12px}
.research-panel .research-meter span{display:block;background:var(--brand-blue);height:100%;border-radius:6px}
.research-panel .research-model-row{display:flex;justify-content:space-between;align-items:center;gap:12px;color:var(--ink2);font-size:13px;font-weight:600}
.research-panel .research-task{border-bottom:1px solid var(--line);padding:12px 0}
.research-panel .research-task:last-child{border-bottom:0}
.research-panel .research-task strong{color:var(--ink);font-size:14px}
.research-panel .research-status{font-weight:700;font-size:11px;color:var(--muted);text-transform:uppercase}
.research-panel .research-downloads a{display:block;color:var(--ink);padding:12px 0;border-bottom:1px solid var(--line);font-size:14px;font-weight:600}
.research-panel .research-downloads a:last-child{border-bottom:0}
.research-panel .research-file-list{list-style:none;padding:0;margin:0}
.research-panel .research-file-list li{padding:10px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
.research-panel .research-file-list li:last-child{border-bottom:0}
.research-panel .research-file-list a{color:var(--brand-blue);font-size:13px;font-weight:700;text-decoration:underline;text-underline-offset:3px}
.research-panel .research-file-list p{font-size:12px;margin:4px 0 0}
.research-panel .research-source-preview{margin:12px 0;font-size:13px;color:var(--ink)}
.research-panel .research-source-preview summary{cursor:pointer;font-weight:700;min-height:32px}
.research-panel .research-source-preview pre{max-width:100%;overflow:auto;background:var(--chip);border:1px solid var(--line);border-radius:10px;padding:12px;font-size:11px;line-height:1.65;color:var(--ink);tab-size:4}
.research-panel .research-source-preview code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace}
#research-panel-statistic{max-width:860px}
#research-panel-code{max-width:680px}
.research-panel .research-table:focus-visible,.research-panel .research-source-preview pre:focus-visible{outline:2px solid var(--brand-blue);outline-offset:2px}
.research-panel .research-table caption{padding:10px;text-align:left;color:var(--ink);font-weight:700;white-space:normal}
`;
const meter=(v,total)=>'<div class="research-meter"><span style="width:'+Math.min(100,v/total*100).toFixed(2)+'%"></span></div>';
const stats=entries=>'<div class="research-stats">'+entries.map(([v,l])=>'<div><div class="research-value">'+escape(v)+'</div><p>'+escape(l)+'</p></div>').join('')+'</div>';
const table=(rows,risk)=>'<div class="research-table"><table><thead><tr><th>Model</th>'+(risk?'<th>Day</th>':'')+'<th>N</th><th>ROC-AUC</th><th>AP</th><th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1</th><th>Brier</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+escape(x.model)+'</td>'+(risk?'<td>'+x.window+'</td>':'')+'<td>'+num(x.n)+'</td>'+['roc_auc','pr_auc_ap','accuracy','precision','recall','f1','brier'].map(k=>'<td>'+fmt(x[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const card=(heading,body)=>'<article class="research-card"><h3>'+escape(heading)+'</h3>'+body+'</article>';
const p=s=>'<p>'+escape(s)+'</p>';
const note=s=>'<div class="research-note">'+escape(s)+'</div>';
const langBlock=(en,bn)=>'<sc-if value="{{ isEn }}">'+en+'</sc-if><sc-if value="{{ isBn }}">'+bn+'</sc-if>';
const title=(en,bn)=>langBlock('<h2>'+escape(en)+'</h2>','<h2>'+escape(bn)+'</h2>');
const paragraph=(en,bn)=>langBlock(p(en),p(bn));
const link=(href,label)=>'<a href="'+escape(href)+'">'+escape(label)+'</a>';
const pct=x=>(100*x).toFixed(2)+'%';
const signedPoints=x=>(x>0?'+':'')+(x*100).toFixed(2);
const gridTable=(caption,heads,rows)=>'<div class="research-table" tabindex="0" role="region" aria-label="'+escape(caption)+'"><table><caption>'+escape(caption)+'</caption><thead><tr>'+heads.map(h=>'<th scope="col">'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((value,i)=>i===0?'<th scope="row">'+escape(value)+'</th>':'<td>'+escape(value)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';

function conferencePanel(d,part='all'){
 const c=d.conference;
 if(!c)return '';
 const version='?v='+encodeURIComponent(d.revision);
 const heading=title('Latest conference results · December 2026','সর্বশেষ সম্মেলনের গবেষণার ফল · ডিসেম্বর ২০২৬');
 const riskResults=card('OULAD · Early academic risk',gridTable('Historical held-out ROC-AUC and accuracy',['Window','Baseline AUC','Optimized AUC','Baseline accuracy','Optimized accuracy','AUC gain'],c.risk.map(r=>['Day '+r.day,pct(r.baseline.auc),pct(r.optimized.auc),pct(r.baseline.accuracy),pct(r.optimized.accuracy),signedPoints(r.optimized.auc-r.baseline.auc)+' pp']))+
 p('Day 28 false alerts: '+num(c.risk[1].baseline.false_alerts)+' → '+num(c.risk[1].optimized.false_alerts)+'; recall '+pct(c.risk[1].optimized.recall)+'.')+
 p('Student-wise 60/20/20. Grouped training CV, validation-only thresholds, reused historical test. The two windows have different eligible cohorts.'));
 const ktResults=card('OULAD · Assessment performance',stats([[pct(c.assessment.hgb.auc),'ROC-AUC'],[pct(c.assessment.hgb.accuracy),'Accuracy']])+p('Next observed score below 80%; retrospective score-sequence proxy, not validated concept mastery.'))+
 card('CoMTA · Exploratory evaluation only',gridTable('Same labeled response subset',['Model','Accuracy','ROC-AUC','F1'],[['Fixed concept BKT',c.comta.fixed_baseline],['OULAD-trained BKT proxy',c.comta.oulad_bkt_proxy],['OULAD-trained LR',c.comta.oulad_lr]].map(([n,m])=>[n,pct(m.accuracy),fmt(m.auc),fmt(m.f1)]))+p('No training on CoMTA. Different endpoint; external transfer is preliminary.'));
 const graph='<a href="/research-data/conference_graph.webp'+version+'"><img src="/research-data/conference_graph.webp'+version+'" alt="Conference data analysis: OULAD early risk, assessment performance, CoMTA external evaluation" width="1600" height="746" style="width:100%;height:auto;border-radius:10px;display:block"></a>';
 const links=card('Conference release',link('/research-data/conference_results.json'+version,'Aggregate results JSON')+'<br>'+link('/research-data/conference_risk_report.md'+version,'Risk optimization report')+'<br>'+link('/research-data/conference_methodology_01.webp'+version,'Methodology 01')+'<br>'+link('/research-data/conference_methodology_02.webp'+version,'Methodology 02')+'<br>'+link('https://github.com/biswasitofficial-svg/Asikon/tree/main/research/conference-2026','GitHub research code and complete report'));
 return heading+(part==='risk'?riskResults:part==='kt'?ktResults:graph+riskResults+ktResults)+note('StudyChat is supplementary, not a headline result. Real-student and teacher validation are pending. These are research prototype results, not proof of learning gains.')+links+title('Earlier experiments · historical evidence','আগের পরীক্ষার ফল · ঐতিহাসিক প্রমাণ');
}

function codePanel(d){
 const ref=/^[a-f0-9]{40}$/i.test(d.revision)?d.revision:'main';
 const repo='https://github.com/biswasitofficial-svg/Asikon';
 const fileLink=(path)=>repo+'/blob/'+ref+'/research/'+path;
 const groups=codeGroups.map(group=>langBlock(
  card(group.en,'<ul class="research-file-list">'+group.files.map(([file,en])=>'<li>'+link(fileLink(file),file)+p(en)+'</li>').join('')+'</ul>'),
  card(group.bn,'<ul class="research-file-list">'+group.files.map(([file,,bn])=>'<li>'+link(fileLink(file),file)+p(bn)+'</li>').join('')+'</ul>')
 )).join('');
 const sample='<details class="research-source-preview"><summary>'+langBlock('View threshold selection source','থ্রেশহোল্ড নির্বাচনের কোড দেখুন')+'</summary><pre tabindex="0"><code>'+escape(d.latest.thresholdExcerpt)+'</code></pre></details>';
 return title('Research code','গবেষণার কোড')+card('Conference 2026 · latest code',link(repo+'/tree/'+ref+'/research/conference-2026','Browse conference release')+p('Includes verified aggregate results, source code, figures and experimental boundaries.'))+
 paragraph('Source files from the research repository for data preparation, model training, evaluation and validation. Follow the links for the complete implementations.','ডেটা প্রস্তুতি, মডেল ট্রেনিং, মূল্যায়ন ও যাচাইয়ের গবেষণা কোড। সম্পূর্ণ কোড দেখতে ফাইলের লিঙ্কে চাপুন।')+
 card('Threshold optimization · Python',sample+link(fileLink('scripts/shared_experiment.py'),'shared_experiment.py'))+
 groups+card('GitHub',link(repo+'/tree/'+ref+'/research','Browse research repository')+p('Revision: '+d.revision.slice(0,12)))+
 langBlock(note('CoMTA is evaluation-only under its supplied license. The CS response scorer is a controlled prototype. Source links do not imply every model is production-ready. No raw learner records are linked.'),note('লাইসেন্স অনুযায়ী CoMTA শুধু মূল্যায়নের জন্য। CS উত্তর যাচাই একটি নিয়ন্ত্রিত প্রোটোটাইপ। কোড প্রকাশ মানেই সব মডেল বাস্তবে ব্যবহারের জন্য প্রস্তুত নয়। ব্যক্তিগত শিক্ষার্থীর রেকর্ড প্রকাশ করা হয়নি।'));
}

function statisticPanel(d){
 const l=d.latest,s=l.shared,kt=d.kt.find(x=>x.model==='BKT fixed')||d.kt[0];
 const v='?v='+encodeURIComponent(d.revision);
 const policies={fixed:'Default (0.5)',global:'Optimized global',extended:'Extended training',course:'Course-specific'};
 const perfHeads=['Training source','Algorithm','ROC-AUC','Accuracy','Recall','Precision','F1','False alerts'];
 const historic=s.historical.map(h=>card(h.domain+' · historical holdout',
  p(num(h.students)+' students · '+num(h.assessmentRows)+' assessment rows · '+num(h.positives)+' low-score outcomes')+
  gridTable(h.domain+' · max-F1 threshold',perfHeads,h.rows.map(r=>[r.source,r.model,fmt(r.auc),pct(r.accuracy),pct(r.recall),pct(r.precision),pct(r.f1),num(r.false_alerts)]))+
  p('ROC-AUC 95% CI: '+h.rows.map(r=>r.source+' '+r.uncertainty.auc_ci95.map(fmt).join('–')).join(' · '))+
  p('Prevalence baseline accuracy '+pct(h.baselines.find(b=>b.source==='train_prevalence').accuracy)+' · recall '+pct(h.baselines.find(b=>b.source==='train_prevalence').recall))
 )).join('');
 const splits=gridTable('Student-disjoint historical partitions',['Dataset','Train','Validation','Calibration','Holdout'],Object.entries(s.counts).map(([domain,n])=>[domain,...['train','validation','calibration','holdout'].map(p=>num(n[p].students))]));
 const dev=s.developmentCounts.StudyChat;
 const studychat=card('StudyChat · development calibration',
  paragraph(num(dev.students)+' development learners; '+num(dev.rows)+' assessment rows; '+num(dev.positives)+' low scores. Every model uses five student-grouped folds. The original holdout is excluded.', 'ডেভেলপমেন্ট অংশে '+num(dev.students)+' জন শিক্ষার্থী, '+num(dev.rows)+'টি মূল্যায়ন রেকর্ড ও '+num(dev.positives)+'টি কম স্কোর। পাঁচটি শিক্ষার্থীভিত্তিক ফোল্ডে পরীক্ষা। আগের হোল্ডআউট বাদ।')+
  gridTable('Raw recall-target threshold',['Training source','Recall','Precision','F1','False alerts','Missed'],s.studychatCalibration.map(x=>{const m=x.policies[0];return [x.source,pct(m.recall),pct(m.precision),pct(m.f1),num(m.false_alerts),num(m.missed)]}))+
  gridTable('Probability calibration · Brier (lower is better)',['Training source','Raw','Sigmoid','Isotonic'],s.studychatCalibration.map(x=>[x.source,...x.policies.map(m=>m.brier.toFixed(4))]))+
  langBlock(note('High false-alert rates remain an unresolved limitation. The shared-score benchmark predicts a low next assignment score, not course failure, withdrawal or knowledge mastery.'),note('ভুল সতর্কতার হার এখনও বেশি। কমন স্কোর বেঞ্চমার্কে পরের অ্যাসাইনমেন্টের কম স্কোর পূর্বাভাস দেওয়া হয়; কোর্সে ফেল, কোর্স ত্যাগ বা জ্ঞান আয়ত্ত নয়।'))+
  link('/research-data/calibration_summary.md'+v,'Calibration summary'));
 const sensitivity=l.sensitivity.map(h=>{
  const ci=h.courseVersusGlobalCI95.recall.map(signedPoints).join(' to ');
  const rows=h.policies;
  const defaultRow=rows[0],courseRow=rows[3];
  return card('Day '+h.day+' · '+num(h.enrollments)+' enrollments',
   p(num(h.students)+' unique students · '+num(h.positives)+' final Fail/Withdrawn outcomes')+
   '<div class="research-model-row"><span>Default recall</span><strong>'+pct(defaultRow.recall)+'</strong></div>'+meter(defaultRow.recall,1)+
   '<div class="research-model-row"><span>Course-specific recall</span><strong>'+pct(courseRow.recall)+'</strong></div>'+meter(courseRow.recall,1)+
   gridTable('HGB policy comparison',['Policy','Recall','Precision','F1','Missed','False alerts'],rows.map(m=>[policies[m.policy],pct(m.recall),pct(m.precision),pct(m.f1),num(m.missed),num(m.false_alerts)]))+
   p('Course-specific minus global recall: '+signedPoints(courseRow.recall-rows[1].recall)+' pp (95% paired bootstrap interval '+ci+' pp).')+
   gridTable('Per-module recall',['Module','N','At risk','Global','Course-specific'],h.courses.map(c=>[c.module,num(c.enrollments),num(c.positives),pct(c.global.recall),pct(c.course.recall)])));
 }).join('');
 const temporal=l.temporalCalibration.map(h=>card('Day '+h.day+' · probability calibration',
  gridTable('Development HGB results',['Policy','ROC-AUC','Brier','Recall','Precision','False alerts'],h.rows.map(m=>[m.method==='isotonic'?'Isotonic · recall target':m.policy==='fixed'?'Raw · 0.5':'Raw · recall target',fmt(m.auc),m.brier.toFixed(4),pct(m.recall),pct(m.precision),num(m.false_alerts)])))).join('');
 const ra=l.realAudit,cv=ra.studychat_cv,st=ra.synthetic_response_stress;
 const auditCard=card('Real-world readiness audit',
   langBlock(note('Research prototype only — no proven learning improvement or production authorization.'),note('শুধু গবেষণার প্রোটোটাইপ — শেখার উন্নতি বা প্রোডাকশনে ব্যবহারের প্রমাণ নেই।'))+
   paragraph('Replayed StudyChat nested CV and OULAD historical temporal LR. Numerical reproducibility is not a real student outcome.','StudyChat নেস্টেড CV এবং OULAD-এর ঐতিহাসিক LR পরীক্ষা পুনরায় চালানো হয়েছে। সংখ্যার পুনরুৎপাদন বাস্তব শিক্ষার্থীর শেখার প্রমাণ নয়।')+
   gridTable('StudyChat nested grouped CV · development only',['Model','Mean OOF AUC','Mean fold AP'],cv.rows.map(r=>[r.model,fmt(r.mean_pooled_auc),r.mean_fold_ap.toFixed(4)]))+
   p(num(cv.cohort.students)+' students · '+num(cv.cohort.rows)+' rows · '+num(cv.cohort.positives)+' positives · '+cv.repeats+' repeats × '+cv.outer_folds+' outer folds; calibration and historical holdout excluded.')+
   gridTable('OULAD optional support workload per 100 enrollments',['Window / evidence','Recall','Precision','Alerts / 100','False / 100','Missed / 100'],[...ra.risk_historical,...ra.risk_development].map(r=>['Day '+r.day+' · '+(r.stage.startsWith('historical')?'historical LR':'development HGB'),pct(r.recall),pct(r.precision),r.alerts_per_100.toFixed(1),r.false_alerts_per_100.toFixed(1),r.missed_per_100.toFixed(1)]))+
   gridTable('StudyChat historical low-score prediction',['Training source','Accuracy','Recall','Missed','False alerts'],ra.shared_historical.filter(r=>r.domain==='StudyChat').map(r=>[r.model,pct(r.accuracy),pct(r.recall),num(r.fn),num(r.fp)]))+
   paragraph('Flag nobody: '+pct(ra.shared_historical.find(r=>r.domain==='StudyChat').no_alert_accuracy)+' accuracy and zero recall. Accuracy alone is misleading.','কাউকে সতর্ক না করলেও '+pct(ra.shared_historical.find(r=>r.domain==='StudyChat').no_alert_accuracy)+' accuracy, কিন্তু recall শূন্য। শুধু accuracy বিভ্রান্তিকর।')+
   paragraph('CoMTA fixed BKT accuracy '+pct(ra.kt_historical.accuracy)+'; majority-correct baseline '+pct(ra.kt_historical.majority_correct_accuracy)+'. No training on CoMTA.','CoMTA fixed BKT accuracy '+pct(ra.kt_historical.accuracy)+'; সব উত্তর সঠিক ধরে baseline '+pct(ra.kt_historical.majority_correct_accuracy)+'। CoMTA-তে ট্রেনিং নেই।')+
   gridTable('Synthetic CS scorer stress test (not student data)',['Case type','Cases','Scored','Abstained'],Object.entries(st).map(([name,r])=>[name,num(r.cases),num(r.scored),num(r.abstained)]))+
   paragraph('All 24 paraphrases were unscored. The scorer safely abstains but cannot evaluate unrestricted answers. No teacher or real student validation.','২৪টি স্বাভাবিক ভাষার বিকল্প উত্তরই অমূল্যায়িত। অনুমান এড়ালেও খোলা উত্তর যাচাই করতে পারে না। শিক্ষক বা বাস্তব শিক্ষার্থী যাচাই নেই।')+
   link('/research-data/real_world_audit.md'+v,'Read full audit / সম্পূর্ণ অডিট'));
 const prototype=l.prototype,au=d.status.teacherAudits;
 return conferencePanel(d)+title('Research statistics','গবেষণার পরিসংখ্যান')+
 paragraph('Evidence updated '+l.updated+'. Historical test results and development experiments are presented separately. A new independent external test remains pending.','গবেষণার প্রমাণ আপডেট '+l.updated+'। আগে ব্যবহৃত টেস্ট ও ডেভেলপমেন্ট পরীক্ষার ফল আলাদা করে দেখানো হয়েছে। নতুন স্বাধীন বাহ্যিক টেস্ট বাকি।')+
 stats([[pct(l.sensitivity[0].policies[3].recall),'Day 14 recall · development'],[pct(l.sensitivity[1].policies[3].recall),'Day 28 recall · development'],[num(l.studychat.matched),'Matched StudyChat learners'],[prototype.tests_passed+' / '+prototype.tests_total,'CS prototype tests']])+
 auditCard+title('Shared assessment benchmark','কমন অ্যাসাইনমেন্ট বেঞ্চমার্ক')+
 paragraph('StudyChat-only, OULAD-only and combined training sources. Same endpoint: next observed assignment score below 80%. Each model is evaluated on both historical holdouts with its previously selected max-F1 threshold. The holdouts were already used in the earlier benchmark.','StudyChat, OULAD ও দুইটির সমন্বয়ে তিনটি ট্রেনিং উৎস। একই লক্ষ্য: পরের পর্যবেক্ষিত অ্যাসাইনমেন্টে ৮০%-এর কম স্কোর। আগের নির্ধারিত max-F1 থ্রেশহোল্ডে দুই ডেটাসেটের হোল্ডআউটের ফল দেখানো হয়েছে। হোল্ডআউট আগে একবার ব্যবহৃত হয়েছে।')+
 splits+historic+link('/research-data/shared_results.json'+v,'Full historical results (JSON)')+studychat+
 title('Early academic risk · OULAD','আগাম একাডেমিক ঝুঁকি · OULAD')+
 paragraph('Final Fail/Withdrawn endpoint. Development-only five-fold evaluation using 2013 enrollments, excluding identities in the 2014J test cohort. Day 14 and Day 28 use different eligible cohorts. The 2,000 paired student-cluster bootstrap resamples condition on fixed out-of-fold predictions.','লক্ষ্য: চূড়ান্ত ফল ফেল বা কোর্স ত্যাগ। ২০১৪J টেস্টের শিক্ষার্থী বাদ দিয়ে ২০১৩ সালের ডেভেলপমেন্ট তথ্যের পাঁচ ফোল্ড মূল্যায়ন। ১৪ ও ২৮ দিনের যোগ্য কোহর্ট আলাদা। স্থির আউট-অব-ফোল্ড পূর্বাভাসে শিক্ষার্থীভিত্তিক ২,০০০ পেয়ার্ড বুটস্ট্র্যাপ নমুনা নেওয়া হয়েছে।')+
 sensitivity+langBlock(note('The course-specific rule meets 75% recall in both development windows. Both paired recall intervals include zero, so improvement over global optimization is not confirmed. False alerts and external generalization remain open.'),note('কোর্সভিত্তিক পদ্ধতিতে ডেভেলপমেন্টের দুই সময়সীমায় ৭৫% রিকল হয়েছে। দুই পেয়ার্ড রিকল ব্যবধানেই শূন্য অন্তর্ভুক্ত, তাই গ্লোবাল পদ্ধতির তুলনায় উন্নতি নিশ্চিত নয়। ভুল সতর্কতা ও বাহ্যিক সাধারণীকরণ এখনও যাচাই বাকি।'))+
 link('/research-data/risk_sensitivity.md'+v,'Course sensitivity and bootstrap report')+temporal+
 title('CoMTA · knowledge tracing','CoMTA · নলেজ ট্রেসিং')+
 card('Fixed BKT · separate correctness endpoint',stats([[fmt(kt.roc_auc),'ROC-AUC'],[pct(kt.accuracy),'Accuracy'],[fmt(kt.f1),'F1'],[num(d.ktRun.usable_turns),'Annotated turns']])+paragraph('Evaluation of annotated dialogue turns. CoMTA was not used for training; its endpoint differs from the three shared-score experiments. It cannot be ranked against them by accuracy.','অ্যানোটেট করা ডায়ালগ টার্নের মূল্যায়ন। CoMTA দিয়ে ট্রেনিং করা হয়নি; তিনটি কমন স্কোর পরীক্ষার লক্ষ্য থেকে এটি আলাদা। Accuracy দিয়ে সরাসরি র‍্যাঙ্কিং করা যায় না।'))+
 card('CS response prototype',stats([[prototype.questions,'Authored questions'],[prototype.concept_categories,'Concept categories'],[prototype.tests_passed+' / '+prototype.tests_total,'Synthetic tests']])+paragraph('Functional tests only. Open-ended bilingual response evaluation needs independent human labels.','শুধু ফাংশনাল টেস্ট। খোলা বাংলা-ইংরেজি উত্তরের জন্য স্বাধীন মানব মূল্যায়ন প্রয়োজন।'))+
 card('Real-world validation',stats([[au.verified+' / '+au.target,'Verified teacher reviews'],['Pending','External student validation']])+paragraph('Learning gains, production readiness and fairness are not established.','বাস্তব শেখার উন্নতি, প্রোডাকশন প্রস্তুতি ও ফেয়ারনেস এখনও প্রতিষ্ঠিত নয়।'));
}

function panels(d){
 const k=d.kt.find(r=>r.model==='BKT fixed')||d.kt[0],best=[...d.risk].sort((a,b)=>b.roc_auc-a.roc_auc)[0];
 const a=d.ktRun,b=d.riskRun,au=d.status.teacherAudits;
 const v='?v='+encodeURIComponent(d.revision);
 const reportItems=[['Thesis_Draft.pdf','Earlier thesis draft (PDF) — export needs updating','আগের থিসিস খসড়া (PDF) — আপডেট বাকি'],['Thesis_Draft.md','Thesis draft (Markdown)','থিসিস খসড়া (Markdown)'],['kt_metrics.csv','CoMTA aggregate metrics (CSV)','CoMTA ফলাফল (CSV)'],['risk_metrics.csv','OULAD aggregate metrics (CSV)','OULAD ফলাফল (CSV)'],['snapshot.json','Benchmark snapshot & provenance (JSON)','বেঞ্চমার্ক ও উৎস (JSON)'],['Run_Status.md','Experiment run status','পরীক্ষার অগ্রগতি'],['Submission_Checklist.md','Submission checklist','সাবমিশন চেকলিস্ট'],...latestReports.map(([,file,en,bn])=>[file,en,bn])];
 const methodDiagram=(file,alt)=>'<a href="/research-data/'+file+v+'"><img src="/research-data/'+file+v+'" alt="'+escape(alt)+'" style="display:block;width:100%;height:auto;border-radius:10px" loading="lazy"></a>';
 const method=title('Research methodology','গবেষণাপদ্ধতি')+
 card('Research Methodology 01 · Steps 1–4',methodDiagram('conference_methodology_01.webp','Final presentation methodology steps 1–4'))+
 card('1. Research design',paragraph('Research objectives, literature review, research questions and research framework.','গবেষণার উদ্দেশ্য, সাহিত্য পর্যালোচনা, প্রশ্ন ও কাঠামো।'))+
 card('2. Data collection',paragraph('OULAD: academic risk and assessment-performance modeling. CoMTA: conversational response evaluation only; no model training.','OULAD: একাডেমিক ঝুঁকি ও অ্যাসেসমেন্ট পারফরম্যান্স। CoMTA: শুধু কথোপকথনের উত্তর মূল্যায়ন; ট্রেনিং নয়।'))+
 card('3. Data preprocessing',paragraph('Data cleaning, feature engineering, label preparation and sequence construction. Early-risk predictors use only pre-cutoff information.','ডেটা পরিষ্কার, ফিচার তৈরি, লেবেল প্রস্তুতি ও সিকোয়েন্স তৈরি। ঝুঁকি পূর্বাভাসে নির্ধারিত দিনের আগের তথ্য।'))+
 card('4. Data partitioning',stats([['60%','Training'],['20%','Validation'],['20%','Historical test']])+paragraph('Student-wise OULAD split. Model selection uses grouped training CV; thresholds use validation. Historical test was reused and is not independent. CoMTA remains external evaluation only.','OULAD শিক্ষার্থীভিত্তিক ভাগ। ট্রেনিং CV ও ভ্যালিডেশনে মডেল এবং থ্রেশহোল্ড নির্বাচন। আগের টেস্ট পুনর্ব্যবহার হয়েছে; CoMTA শুধু বাহ্যিক মূল্যায়ন।'))+
 card('Research Methodology 02 · Steps 5–8',methodDiagram('conference_methodology_02.webp','Final presentation methodology steps 5–8'))+
 card('5. Model experiments',p('Track A · Early risk prediction (OULAD): LR, RF, HGB, XGBoost, LightGBM and optimized ensemble; Day 14 and Day 28.')+p('Track B · Assessment performance (OULAD): BKT, DKT-LSTM, memory and attention score-sequence proxies plus HGB; not validated concept mastery.')+p('Track C · OULAD-trained models, exploratory CoMTA external evaluation only; different prediction targets.'))+
 card('6. Model evaluation & statistical analysis',paragraph('ROC-AUC, average precision (AP), accuracy, precision, recall, F1, Brier score, calibration, threshold selection and confidence intervals. Report error counts and uncertainty.','ROC-AUC, AP, accuracy, precision, recall, F1, Brier score, calibration, থ্রেশহোল্ড ও confidence interval।'))+
 card('7. Unified student learning profile · proposed',paragraph('Academic risk + learning evidence → proposed student learning profile. Different datasets cannot establish a matched individual learner profile.','একাডেমিক ঝুঁকি ও শেখার প্রমাণ থেকে প্রস্তাবিত শিক্ষার্থী প্রোফাইল; এখনো বাস্তব শিক্ষার্থীভিত্তিক যাচাই হয়নি।'))+
 card('8. Personalized proactive feedback · planned validation',paragraph('Learning-gap identification → personalized feedback → daily learning plan → teacher review and real-student validation. The proposed framework is not yet validated for learning impact.','শেখার ঘাটতি শনাক্ত → ব্যক্তিগত ফিডব্যাক → দৈনিক পরিকল্পনা → শিক্ষক পর্যালোচনা ও বাস্তব শিক্ষার্থী যাচাই।'))+
 note('StudyChat is supplementary historical evidence, not part of this conference methodology. Teacher and real-student validation remain pending.');
 const kt=conferencePanel(d,'kt')+title('Conversational knowledge tracing','কথোপকথনভিত্তিক নলেজ ট্রেসিং')+stats([[fmt(k.roc_auc),'ROC-AUC'],[(k.accuracy*100).toFixed(2)+'%','Accuracy'],[fmt(k.f1),'F1 score'],[d.kt.length+' / 4','Model evaluations']])+meter(d.kt.length,4)+table(d.kt,false)+paragraph('Fixed BKT evaluated; DKT, full AKT and LLM-based KT are pending unless separately supported by new evidence. MathDial is excluded.','ফিক্সড BKT-এর ফলাফল পাওয়া গেছে। অতিরিক্ত DKT, AKT ও LLMKT পরীক্ষার যাচাই বাকি; MathDial বাদ।')+note('ROC-AUC is not accuracy. Annotated concepts do not validate automatic voice assessment.');
 const risk=conferencePanel(d,'risk')+title('Early academic risk prediction','আগাম একাডেমিক ঝুঁকি পূর্বাভাস')+stats([[fmt(best.roc_auc),'Best ROC-AUC'],[best.model,'Best model'],[best.window+' days','Window'],[d.risk.length+' / 6','Evaluations']])+card('ROC-AUC · 14 / 28 days',d.risk.map(x=>'<div class="research-model-row"><span>'+escape(x.model)+' · Day '+x.window+'</span><strong>'+fmt(x.roc_auc)+'</strong></div>'+meter(x.roc_auc,1)).join(''))+table(d.risk,true)+paragraph('Historical common-cohort benchmark at threshold 0.5. Cutoff-specific temporal evaluation, development calibration and sensitivity results are available in Validation and Statistic. Independent prospective and fairness evaluation remain pending.','০.৫ থ্রেশহোল্ডে আগের কমন-কোহর্ট বেঞ্চমার্ক। সময়ভিত্তিক পরীক্ষা, ডেভেলপমেন্ট ক্যালিব্রেশন ও সংবেদনশীলতার ফল Validation ও Statistic-এ রয়েছে। স্বাধীন বাস্তব যাচাই ও ফেয়ারনেস পরীক্ষা বাকি।');
 const audit=title('Who might miss out on support?', 'কারা সহায়তার বাইরে থেকে যেতে পারে?')+
 paragraph('Historical OULAD test. Logistic regression trained on 2013B/J and tested on different students in 2014J. Each check includes students registered by course start who were still enrolled at that cutoff. The groups differ.','OULAD-এর ২০১৩ সালের তথ্য দিয়ে Logistic Regression তৈরি করে ২০১৪J-এর ভিন্ন শিক্ষার্থীদের ওপর পরীক্ষা করা হয়েছে। প্রতিটি সময়ে কোর্স শুরুর মধ্যে নিবন্ধিত ও তখনও কোর্সে থাকা শিক্ষার্থীদের ধরা হয়েছে। দুই দলের সদস্য এক নয়।')+
 d.temporal.results.map(r=>card('Day '+r.day+' · '+num(r.n)+' enrollments',
 paragraph('Of '+num(r.positives)+' enrollments ending in failure or withdrawal, the model flagged '+num(r.caught)+' and missed '+num(r.missed)+'. Another '+num(r.false_alerts)+' alerts involved passing outcomes.',
 'পরে ফেল বা কোর্স ত্যাগের '+num(r.positives)+'টি ঘটনার মধ্যে '+num(r.caught)+'টি শনাক্ত হয়েছে। বাদ পড়েছে '+num(r.missed)+'টি। আরও '+num(r.false_alerts)+'টি সতর্কতার ক্ষেত্রে শিক্ষার্থী পাস করেছেন।')+
 p('ROC-AUC '+fmt(r.roc_auc)+' · 95% CI '+r.auc_ci95.map(fmt).join('–')+' · Recall '+(100*r.recall).toFixed(1)+'%'))).join('')+
 paragraph('Threshold 0.50. Intervals use 1,000 student-level bootstrap samples. Offer optional check-ins and keep help open to everyone. Learning gains in Bangladesh remain untested.','সতর্কতার সীমা ০.৫০। শিক্ষার্থীভিত্তিক ১,০০০টি বুটস্ট্র্যাপ নমুনা দিয়ে অনিশ্চয়তা মাপা হয়েছে। সবার জন্য সহায়তা খোলা রেখে ঐচ্ছিক খোঁজ নেওয়ার প্রস্তাব। বাংলাদেশে শেখার উন্নতি এখনও পরীক্ষা করা হয়নি।');
 const validation=title('Validation & progress','যাচাই ও অগ্রগতি')+audit+stats([[d.kt.length+' / 4','CoMTA evaluations'],[d.risk.length+' / 6','OULAD evaluations']])+card('Independent teacher audit', '<div class="research-value">'+au.verified+' / '+au.target+'</div>'+meter(au.verified,au.target)+paragraph('Verified reports only. Test fixtures are not research evidence.','কেবল যাচাইকৃত শিক্ষকের রিপোর্ট গণনা করা হয়। ডেমোর ফলাফল গবেষণার প্রমাণ নয়।'))+card('Research milestones',d.status.milestones.map(x=>'<div class="research-task"><div class="research-model-row"><strong>'+escape(x.title)+'</strong><span class="research-status">'+escape(x.status)+'</span></div>'+p(x.detail)+'</div>').join(''))+note('Benchmark results are not proof of real learning gains. No verified student-outcome study is recorded.');
 const reports=conferencePanel(d)+title('Reports & research data','রিপোর্ট ও গবেষণার ডেটা')+paragraph('Live aggregate evidence generated from the GitHub research files at each deployment. No private student or reviewer records are published.','প্রতিটি deployment-এ GitHub-এর গবেষণার ফাইল থেকে ফলাফল তৈরি হয়। ব্যক্তিগত শিক্ষার্থী বা রিভিউয়ার তথ্য প্রকাশ করা হয় না।')+'<div class="research-card research-downloads">'+reportItems.map(([file,en,bn])=>langBlock(link('/research-data/'+file+v,en),link('/research-data/'+file+v,bn))).join('')+link('https://github.com/biswasitofficial-svg/Asikon/tree/main/research','GitHub research repository')+link('https://doi.org/10.1145/3706468.3706501','Scarlatos et al. (2025)')+link('https://doi.org/10.1038/sdata.2017.171','Kuzilek et al. (2017)')+link('https://doi.org/10.3389/feduc.2026.1917092','Wu et al. (2026)')+'</div>'+p('Snapshot: '+d.revision.slice(0,12));
 return [['methods',method],['kt',kt],['risk',risk],['validation',validation],['reports',reports],['code',codePanel(d)],['statistic',statisticPanel(d)]].map(([id,content])=>'<sc-if value="{{ tab_'+id+' }}"><section class="research-panel" role="tabpanel" id="research-panel-'+id+'" aria-labelledby="research-tab-'+id+'">'+content+'</section></sc-if>').join('\n');
}
function once(source,needle,replacement){assert.equal(source.split(needle).length,2,'Expected unique landing insertion anchor: '+needle);return source.replace(needle,()=>replacement);}
export function enhanceOriginalLanding(original,snapshot){
 let html=once(original,"MathDial and DKT, AKT and LLMKT","DKT, AKT and LLMKT");
 html=once(html,"MathDial এবং DKT, AKT ও LLMKT","DKT, AKT ও LLMKT");
 html=once(html,'</style>\n</helmet>',css+'\n</style>\n</helmet>');
 const nav='<nav class="research-tabs" role="tablist" aria-label="Research sections"><sc-for list="{{ researchTabs }}" as="tab" hint-placeholder-count="8"><button class="research-tab" type="button" role="tab" id="{{ tab.id }}" aria-controls="{{ tab.panel }}" aria-selected="{{ tab.selected }}" tabindex="{{ tab.tabIndex }}" onClick="{{ tab.go }}" onKeyDown="{{ tab.key }}">{{ tab.label }}</button></sc-for></nav>';
 html=once(html,'<a href="#" aria-label="Asikon home"','<a href="#" aria-label="Asikon home" onClick="{{ returnOverview }}"');
 html=once(html,'</header>\n<sc-if value="{{ isEn }}"',nav+'</header>\n<sc-if value="{{ tab_overview }}"><div role="tabpanel" id="research-panel-overview" aria-labelledby="research-tab-overview"><sc-if value="{{ isEn }}"');
 html=once(html,'</sc-if>\n</div>\n</x-dc>','</sc-if>\n</div></sc-if>\n'+panels(snapshot)+'\n</div>\n</x-dc>');
 html=once(html,"bar: false, headerHidden: false };","bar: false, headerHidden: false, researchTab: 'overview' };");
 html=once(html,'    this.lastHeaderY = 0;','    this.lastHeaderY = 0;\n    this.researchIds = '+JSON.stringify(labels.map(x=>x[0]))+';');
 html=once(html,'  renderVals() {','  selectResearchTab(id) {\n    this.setState({researchTab:id,headerHidden:false,bar:false},()=>{window.scrollTo({top:0,behavior:"auto"}); document.getElementById("research-tab-"+id)?.scrollIntoView({block:"nearest",inline:"nearest"});});\n  }\n  renderVals() {');
 html=once(html,'    return {\n      headerClass:',`    const researchTab = this.state.researchTab;
    const researchTabs = ${JSON.stringify(labels)}.map(([id,labelEn,labelBn],i) => ({
      id:'research-tab-'+id, panel:'research-panel-'+id, label:en?labelEn:labelBn, selected:String(researchTab===id), tabIndex:researchTab===id?'0':'-1',
      go:()=>this.selectResearchTab(id),
      key:(event)=>{ if(!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?this.researchIds.length-1:(i+(event.key==='ArrowRight'?1:-1)+this.researchIds.length)%this.researchIds.length;const target=this.researchIds[next];this.selectResearchTab(target);document.getElementById('research-tab-'+target)?.focus(); }
    }));
    return {
      researchTabs, returnOverview:()=>this.selectResearchTab('overview'), ${labels.map(([id])=>'tab_'+id+": researchTab === '"+id+"'").join(', ')},
      headerClass:`);
 const data=JSON.stringify(snapshot).replaceAll('<','\\u003c');
 return once(html,'</body>','<script id="research-data" type="application/json">'+data+'</script>\n</body>');
}
