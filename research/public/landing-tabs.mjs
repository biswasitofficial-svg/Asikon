import assert from 'node:assert/strict';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>Number(x).toFixed(3), num=x=>Number(x).toLocaleString('en-US');
const labels=[
 ['overview','Overview','ওভারভিউ'],['methods','Methodology','পদ্ধতি'],['kt','Knowledge Tracing','নলেজ ট্রেসিং'],['risk','Risk Prediction','ঝুঁকি পূর্বাভাস'],['validation','Validation','যাচাই'],['reports','Reports & Data','রিপোর্ট ও ডেটা']
];
const css=`
/* Additive research tab styles; all original landing layout/theme rules remain untouched. */
.research-tabs{max-width:740px;margin:auto;padding:0 16px 9px;display:flex;gap:6px;overflow-x:auto;scrollbar-width:thin;scrollbar-color:var(--line-strong) transparent;font-family:Inter,'Hind Siliguri',sans-serif}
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
function panels(d){
 const k=d.kt.find(r=>r.model==='BKT fixed')||d.kt[0],best=[...d.risk].sort((a,b)=>b.roc_auc-a.roc_auc)[0];
 const a=d.ktRun,b=d.riskRun,au=d.status.teacherAudits;
 const v='?v='+encodeURIComponent(d.revision);
 const reportItems=[['Thesis_Draft.pdf','Thesis draft (PDF) — not final','থিসিস খসড়া (PDF) — চূড়ান্ত নয়'],['Thesis_Draft.md','Thesis draft (Markdown)','থিসিস খসড়া (Markdown)'],['kt_metrics.csv','CoMTA aggregate metrics (CSV)','CoMTA ফলাফল (CSV)'],['risk_metrics.csv','OULAD aggregate metrics (CSV)','OULAD ফলাফল (CSV)'],['snapshot.json','Benchmark snapshot & provenance (JSON)','বেঞ্চমার্ক ও উৎস (JSON)'],['Run_Status.md','Experiment run status','পরীক্ষার অগ্রগতি'],['Submission_Checklist.md','Submission checklist','সাবমিশন চেকলিস্ট']];
 const method=title('Research methodology','গবেষণাপদ্ধতি')+card('Track A · CoMTA',stats([[num(a.usable_dialogues),'Usable dialogues'],[num(a.usable_turns),'Annotated turns'],[num(a.concepts),'Knowledge concepts'],[num(a.excluded_turns),'Excluded turns']])+paragraph('Fixed BKT, dialogue-group scoring, current concept annotations and previous correctness labels. CoMTA is restricted to internal non-commercial evaluation; training and redistribution are prohibited.','ফিক্সড BKT, ডায়ালগভিত্তিক মূল্যায়ন ও পূর্ববর্তী উত্তরের সঠিকতা ব্যবহার করা হয়েছে। CoMTA-তে ট্রেনিং ও পুনর্বিতরণের বিধিনিষেধ রয়েছে।'))+card('Track B · OULAD',stats([[num(b.enrollments),'Enrollments'],[num(b.students),'Students'],[num(b.train_enrollments),'Train enrollments'],[num(b.test_enrollments),'Test enrollments']])+paragraph('Student-disjoint split. Clicks, active days, sites, submitted assessments and last submission day; exclusive 14/28-day windows. Target: Fail or Withdrawn. Scores excluded because release dates are unavailable.','শিক্ষার্থীভিত্তিক আলাদা split। ক্লিক, সক্রিয় দিন, সাইট ও জমা দেওয়া assessment; ১৪/২৮ দিনের তথ্য। লক্ষ্য: Fail অথবা Withdrawn।'))+note('Separate dataset populations; unified profile is a synthetic prototype, not a validated shared student record.');
 const kt=title('Conversational knowledge tracing','কথোপকথনভিত্তিক নলেজ ট্রেসিং')+stats([[fmt(k.roc_auc),'ROC-AUC'],[(k.accuracy*100).toFixed(2)+'%','Accuracy'],[fmt(k.f1),'F1 score'],[d.kt.length+' / 4','Model evaluations']])+meter(d.kt.length,4)+table(d.kt,false)+paragraph('Fixed BKT evaluated; DKT, full AKT and LLM-based KT are pending unless separately supported by new evidence. MathDial is excluded.','ফিক্সড BKT-এর ফলাফল পাওয়া গেছে। অতিরিক্ত DKT, AKT ও LLMKT পরীক্ষার যাচাই বাকি; MathDial বাদ।')+note('ROC-AUC is not accuracy. Annotated concepts do not validate automatic voice assessment.');
 const risk=title('Early academic risk prediction','আগাম একাডেমিক ঝুঁকি পূর্বাভাস')+stats([[fmt(best.roc_auc),'Best ROC-AUC'],[best.model,'Best model'],[best.window+' days','Window'],[d.risk.length+' / 6','Evaluations']])+card('ROC-AUC · 14 / 28 days',d.risk.map(x=>'<div class="research-model-row"><span>'+escape(x.model)+' · Day '+x.window+'</span><strong>'+fmt(x.roc_auc)+'</strong></div>'+meter(x.roc_auc,1)).join(''))+table(d.risk,true)+paragraph('The fixed 0.5 threshold is illustrative. Confidence intervals, calibration, fairness and prospective local validation are pending. The common cohort is eligible through day 28, limiting day-14 generalization.','০.৫ threshold উদাহরণমূলক। Confidence interval, calibration, fairness ও স্থানীয় যাচাই বাকি। ২৮ দিন পর্যন্ত enrollment-এর শর্ত ১৪ দিনের ফলাফলের সাধারণীকরণ সীমিত করে।');
 const audit=title('Who might miss out on support?', 'কারা সহায়তার বাইরে থেকে যেতে পারে?')+
 paragraph('Historical OULAD test. Logistic regression trained on 2013B/J and tested on different students in 2014J. Each check includes students registered by course start who were still enrolled at that cutoff. The groups differ.','OULAD-এর ২০১৩ সালের তথ্য দিয়ে Logistic Regression তৈরি করে ২০১৪J-এর ভিন্ন শিক্ষার্থীদের ওপর পরীক্ষা করা হয়েছে। প্রতিটি সময়ে কোর্স শুরুর মধ্যে নিবন্ধিত ও তখনও কোর্সে থাকা শিক্ষার্থীদের ধরা হয়েছে। দুই দলের সদস্য এক নয়।')+
 d.temporal.results.map(r=>card('Day '+r.day+' · '+num(r.n)+' enrollments',
 paragraph('Of '+num(r.positives)+' enrollments ending in failure or withdrawal, the model flagged '+num(r.caught)+' and missed '+num(r.missed)+'. Another '+num(r.false_alerts)+' alerts involved passing outcomes.',
 'পরে ফেল বা কোর্স ত্যাগের '+num(r.positives)+'টি ঘটনার মধ্যে '+num(r.caught)+'টি শনাক্ত হয়েছে। বাদ পড়েছে '+num(r.missed)+'টি। আরও '+num(r.false_alerts)+'টি সতর্কতার ক্ষেত্রে শিক্ষার্থী পাস করেছেন।')+
 p('ROC-AUC '+fmt(r.roc_auc)+' · 95% CI '+r.auc_ci95.map(fmt).join('–')+' · Recall '+(100*r.recall).toFixed(1)+'%'))).join('')+
 paragraph('Threshold 0.50. Intervals use 1,000 student-level bootstrap samples. Offer optional check-ins and keep help open to everyone. Learning gains in Bangladesh remain untested.','সতর্কতার সীমা ০.৫০। শিক্ষার্থীভিত্তিক ১,০০০টি বুটস্ট্র্যাপ নমুনা দিয়ে অনিশ্চয়তা মাপা হয়েছে। সবার জন্য সহায়তা খোলা রেখে ঐচ্ছিক খোঁজ নেওয়ার প্রস্তাব। বাংলাদেশে শেখার উন্নতি এখনও পরীক্ষা করা হয়নি।');
 const validation=title('Validation & progress','যাচাই ও অগ্রগতি')+audit+stats([[d.kt.length+' / 4','CoMTA evaluations'],[d.risk.length+' / 6','OULAD evaluations']])+card('Independent teacher audit', '<div class="research-value">'+au.verified+' / '+au.target+'</div>'+meter(au.verified,au.target)+paragraph('Verified reports only. Test fixtures are not research evidence.','কেবল যাচাইকৃত শিক্ষকের রিপোর্ট গণনা করা হয়। ডেমোর ফলাফল গবেষণার প্রমাণ নয়।'))+card('Research milestones',d.status.milestones.map(x=>'<div class="research-task"><div class="research-model-row"><strong>'+escape(x.title)+'</strong><span class="research-status">'+escape(x.status)+'</span></div>'+p(x.detail)+'</div>').join(''))+note('Benchmark results are not proof of real learning gains. No verified student-outcome study is recorded.');
 const reports=title('Reports & research data','রিপোর্ট ও গবেষণার ডেটা')+paragraph('Live aggregate evidence generated from the GitHub research files at each deployment. No private student or reviewer records are published.','প্রতিটি deployment-এ GitHub-এর গবেষণার ফাইল থেকে ফলাফল তৈরি হয়। ব্যক্তিগত শিক্ষার্থী বা রিভিউয়ার তথ্য প্রকাশ করা হয় না।')+'<div class="research-card research-downloads">'+reportItems.map(([file,en,bn])=>langBlock(link('/research-data/'+file+v,en),link('/research-data/'+file+v,bn))).join('')+link('https://github.com/biswasitofficial-svg/Asikon/tree/main/research','GitHub research repository')+link('https://doi.org/10.1145/3706468.3706501','Scarlatos et al. (2025)')+link('https://doi.org/10.1038/sdata.2017.171','Kuzilek et al. (2017)')+link('https://doi.org/10.3389/feduc.2026.1917092','Wu et al. (2026)')+'</div>'+p('Snapshot: '+d.revision.slice(0,12));
 return [['methods',method],['kt',kt],['risk',risk],['validation',validation],['reports',reports]].map(([id,content])=>'<sc-if value="{{ tab_'+id+' }}"><section class="research-panel" role="tabpanel" id="research-panel-'+id+'" aria-labelledby="research-tab-'+id+'">'+content+'</section></sc-if>').join('\n');
}
function once(source,needle,replacement){assert.equal(source.split(needle).length,2,'Expected unique landing insertion anchor: '+needle);return source.replace(needle,()=>replacement);}
export function enhanceOriginalLanding(original,snapshot){
 let html=once(original,"MathDial and DKT, AKT and LLMKT","DKT, AKT and LLMKT");
 html=once(html,"MathDial এবং DKT, AKT ও LLMKT","DKT, AKT ও LLMKT");
 html=once(html,'</style>\n</helmet>',css+'\n</style>\n</helmet>');
 const nav='<nav class="research-tabs" role="tablist" aria-label="Research sections"><sc-for list="{{ researchTabs }}" as="tab" hint-placeholder-count="6"><button class="research-tab" type="button" role="tab" id="{{ tab.id }}" aria-controls="{{ tab.panel }}" aria-selected="{{ tab.selected }}" tabindex="{{ tab.tabIndex }}" onClick="{{ tab.go }}" onKeyDown="{{ tab.key }}">{{ tab.label }}</button></sc-for></nav>';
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
