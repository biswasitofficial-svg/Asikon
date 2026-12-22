import assert from 'node:assert/strict';

// Only aggregate research evidence enters the public snapshot.
export const latestReports = [
 ['evaluation/real_world_audit.md','real_world_audit.md','Real-world model audit','বাস্তব ব্যবহারের মডেল অডিট'],
 ['evaluation/real_world_audit.json','real_world_audit.json','Real-world audit aggregates (JSON)','বাস্তব ব্যবহারের অডিট (JSON)'],
 ['evaluation/studychat_grouped_cv.md','studychat_grouped_cv.md','StudyChat nested grouped CV report','StudyChat নেস্টেড CV রিপোর্ট'],
 ['evaluation/studychat_grouped_cv.json','studychat_grouped_cv.json','StudyChat nested grouped CV (JSON)','StudyChat নেস্টেড CV (JSON)'],
 ['evaluation/prefix_feature_audit.md','prefix_feature_audit.md','Timestamp-prefix feature audit','টাইমস্ট্যাম্প ফিচার অডিট'],
 ['evaluation/prefix_feature_audit.json','prefix_feature_audit.json','Timestamp-prefix audit (JSON)','টাইমস্ট্যাম্প অডিট (JSON)'],
 ['evaluation/shared_results.json','shared_results.json','Shared historical holdout (JSON)','কমন ফিচারের আগের হোল্ডআউট (JSON)'],
 ['evaluation/calibration_summary.md','calibration_summary.md','Calibration summary','ক্যালিব্রেশন সারাংশ'],
 ['evaluation/calibration_results.json','calibration_results.json','Shared development calibration (JSON)','কমন ফিচার ক্যালিব্রেশন (JSON)'],
 ['evaluation/temporal_calibration_results.json','temporal_calibration_results.json','Temporal risk calibration (JSON)','সময়ভিত্তিক ঝুঁকি ক্যালিব্রেশন (JSON)'],
 ['evaluation/risk_sensitivity.md','risk_sensitivity.md','Course sensitivity and bootstrap analysis','কোর্সভিত্তিক ও বুটস্ট্র্যাপ বিশ্লেষণ'],
 ['evaluation/studychat_audit.json','studychat_audit.json','StudyChat aggregate audit (JSON)','StudyChat ডেটা যাচাই (JSON)'],
 ['evaluation/conversational_prototype.json','conversational_prototype.json','Controlled CS response prototype (JSON)','নিয়ন্ত্রিত CS উত্তর প্রোটোটাইপ (JSON)'],
 ['research_protocol/shared_assessment_protocol.md','shared_assessment_protocol.md','Shared assessment experiment protocol','কমন ফিচার পরীক্ষার প্রোটোকল'],
 ['research_protocol/calibration_protocol.md','calibration_protocol.md','Calibration experiment protocol','ক্যালিব্রেশন প্রোটোকল'],
 ['evaluation/shared_manifest.json','shared_manifest.json','Shared experiment manifest (JSON)','কমন ফিচার পরীক্ষার উৎস (JSON)']
];

export const codeGroups = [
 {en:'Data and feature engineering',bn:'ডেটা ও ফিচার ইঞ্জিনিয়ারিং',files:[
  ['scripts/prefix_feature_audit.py','Timestamp-safe prefix feature extraction','টাইমস্ট্যাম্প অনুযায়ী ফিচার তৈরি'],
  ['scripts/studychat_grouped_cv.py','Nested grouped feature and regularization selection','শিক্ষার্থীভিত্তিক নেস্টেড ফিচার নির্বাচন'],
  ['scripts/real_world_audit.py','Aggregate workload analysis and synthetic response stress test','সতর্কতার কাজের চাপ ও নিয়ন্ত্রিত উত্তর পরীক্ষা'],
  ['scripts/studychat.py','StudyChat linkage, quality audit and student partitions','StudyChat ডেটা যাচাই, লিঙ্কেজ ও শিক্ষার্থীভিত্তিক ভাগ'],
  ['scripts/shared_experiment.py','Common score features, three training sources, held-out evaluation','কমন স্কোর ফিচার, তিনটি ট্রেনিং উৎস ও হোল্ডআউট মূল্যায়ন'],
  ['src/datasets.py','Dataset preparation and provenance','ডেটাসেট প্রস্তুতি ও উৎস']
 ]},
 {en:'Knowledge tracing',bn:'নলেজ ট্রেসিং',files:[
  ['src/kt.py','Fixed BKT and annotated CoMTA evaluation','ফিক্সড BKT ও CoMTA মূল্যায়ন'],
  ['src/conversational_kt.py','Controlled computer-science question and answer prototype','নিয়ন্ত্রিত কম্পিউটার সায়েন্স প্রশ্নোত্তর প্রোটোটাইপ'],
  ['src/feedback.py','Evidence-linked feedback prototype','প্রমাণ-সংযুক্ত ফিডব্যাক প্রোটোটাইপ']
 ]},
 {en:'Academic risk and calibration',bn:'একাডেমিক ঝুঁকি ও ক্যালিব্রেশন',files:[
  ['src/risk.py','OULAD enrollment risk model and cutoff features','OULAD ঝুঁকি মডেল ও সময়সীমার ফিচার'],
  ['scripts/calibration_experiment.py','Grouped folds and shared-score probability calibration','শিক্ষার্থীভিত্তিক ফোল্ড ও কমন স্কোর ক্যালিব্রেশন'],
  ['scripts/temporal_calibration.py','Day 14 and 28 risk experiments','১৪ ও ২৮ দিনের ঝুঁকি পরীক্ষা'],
  ['scripts/risk_sensitivity.py','Course-specific thresholds and paired bootstrap','কোর্সভিত্তিক থ্রেশহোল্ড ও পেয়ার্ড বুটস্ট্র্যাপ']
 ]},
 {en:'Reproducibility and tests',bn:'পুনরুৎপাদন ও টেস্ট',files:[
  ['tests/test_real_world_audit.py','Confusion-matrix and response stress regression tests','কনফিউশন ম্যাট্রিক্স ও উত্তর স্ট্রেস টেস্ট'],
  ['tests/test_studychat_grouped_cv.py','Nested grouped CV regression tests','নেস্টেড CV টেস্ট'],
  ['tests/test_prefix_feature_audit.py','Future event exclusion tests','ভবিষ্যৎ ইভেন্ট বাদ দেওয়ার টেস্ট'],
  ['tests/test_conversational_kt.py','Controlled response and BKT regression tests','নিয়ন্ত্রিত উত্তর ও BKT টেস্ট'],
  ['tests/test_calibration_experiment.py','Student separation and calibration regression tests','শিক্ষার্থী আলাদা রাখা ও ক্যালিব্রেশন টেস্ট'],
  ['requirements.txt','Python dependencies','Python ডিপেন্ডেন্সি'],
  ['research_protocol/shared_assessment_protocol.md','Shared assessment experiment design','কমন ফিচার পরীক্ষার নকশা'],
  ['research_protocol/calibration_protocol.md','Calibration and threshold protocol','ক্যালিব্রেশন ও থ্রেশহোল্ড প্রোটোকল']
 ]}
];

const domains=['StudyChat','OULAD'];
const sources=['StudyChat','OULAD','Combined'];
const metricKeys=['auc','average_precision','accuracy','precision','recall','f1','brier'];
function metric(row){
 const out=Object.fromEntries([...metricKeys,'flagged','false_alerts','missed'].map(k=>[k,row[k]]));
 metricKeys.forEach(k=>assert(Number.isFinite(out[k])&&out[k]>=0&&out[k]<=1,k));
 ['flagged','false_alerts','missed'].forEach(k=>assert(Number.isInteger(out[k])&&out[k]>=0,k));
 return out;
}
function checkCounts(r,n,pos){
 const tp=pos-r.missed;
 assert(tp>=0&&r.false_alerts<=n-pos);
 assert.equal(tp+r.false_alerts,r.flagged);
 assert(Math.abs(tp/pos-r.recall)<1e-8);
}
const numbers=s=>s.trim().split(/\s+/).map(Number);
const difference=(n,d)=>n/d;

// Parse the exact aggregate console output preserved in the committed report.
// Derive recall, precision and F1 from integer counts rather than rounded display values.
export function parseSensitivity(report,temporal){
 const output=report.match(/\n```\n([\s\S]+?)\n```/);
 assert(output,'Sensitivity report is missing its reproduction output');
 const result=[];
 for(const day of [14,28]){
  const next=day===14?'(?=^28 \\[)':'(?![\\s\\S])';
  const block=output[1].match(new RegExp('^'+day+' \\[([^\\]]+)\\][\\s\\S]*?'+next,'m'));
  assert(block,'Missing sensitivity results at Day '+day);
  const count=numbers(block[1]), t=temporal.results[String(day)];
  assert.equal(count.length,9);
  assert(count.every(Number.isSafeInteger));
  const [positives,...pairs]=count;
  assert.equal(positives,t.positives);
  const policies=['fixed','global','extended','course'].map((policy,i)=>{
   const [tp,fp]=pairs.slice(i*2,i*2+2);
   assert(tp>=0&&tp<=positives&&fp>=0&&fp<=t.enrollments-positives);
   return {policy,caught:tp,missed:positives-tp,false_alerts:fp,flagged:tp+fp,
    recall:difference(tp,positives),precision:difference(tp,tp+fp),f1:difference(2*tp,positives+tp+fp)};
  });
  const ci=block[0].match(/^3 1 \[\[([^\]]+)\]\s*\[([^\]]+)\]\]/m);
  assert(ci,'Missing paired course-versus-global interval');
  const lower=numbers(ci[1]),upper=numbers(ci[2]);
  assert.equal(lower.length,3);assert.equal(upper.length,3);
  assert(lower.every((x,i)=>Number.isFinite(x)&&x<=upper[i]&&x>=-1&&upper[i]<=1));
  const courses=[...block[0].matchAll(/^([A-Z]{3}) (\d+) (\d+) (\[\[.*\]\])$/gm)].map(m=>{
   const [global,course]=JSON.parse(m[4]);
   assert([global,course].every(xs=>xs.length===3&&xs.every(x=>Number.isFinite(x)&&x>=0&&x<=1)));
   return {module:m[1],enrollments:Number(m[2]),positives:Number(m[3]),global:{recall:global[0],precision:global[1],f1:global[2]},course:{recall:course[0],precision:course[1],f1:course[2]}};
  });
  assert(courses.length>0);
  assert.equal(courses.reduce((sum,row)=>sum+row.enrollments,0),t.enrollments);
  assert.equal(courses.reduce((sum,row)=>sum+row.positives,0),positives);
  result.push({day,enrollments:t.enrollments,students:t.students,positives,policies,courseVersusGlobalCI95:{recall:[lower[0],upper[0]],precision:[lower[1],upper[1]],f1:[lower[2],upper[2]]},courses});
 }
 return result;
}

export async function loadLatestEvidence(read){
 const readJson=async p=>JSON.parse(await read('evaluation/'+p+'.json'));
 const [shared,calibration,temporal,audit,prototype,manifest,sensitivityReport]=await Promise.all([
  readJson('shared_results'),readJson('calibration_results'),readJson('temporal_calibration_results'),readJson('studychat_audit'),readJson('conversational_prototype'),readJson('shared_manifest'),read('evaluation/risk_sensitivity.md')
 ]);
 assert.equal(shared.stage,'locked historical holdout evaluation');
 assert.equal(calibration.folds,5);
 assert.equal(prototype.new_training,false);
 assert.equal(prototype.student_validation,false);
 assert.equal(prototype.production_deployment,false);
 assert.equal(audit.zip_sha256,manifest.sha256.StudyChat);
 const historical=domains.map(domain=>{
  const count=shared.counts[domain].holdout;
  const rows=sources.map(source=>{
   const test=shared.models[source].test[domain];
   const m=metric(test.max_f1);checkCounts(m,count.rows,count.positives);
   return {source,model:shared.models[source].winner,...m,uncertainty:test.uncertainty_max_f1};
  });
  const baselines=Object.entries(shared.baselines[domain]).map(([source,values])=>({source,...metric(values)}));
  return {domain,students:count.students,assessmentRows:count.rows,positives:count.positives,prevalence:count.prevalence,rows,baselines};
 });
 // Both the development and already evaluated historical test counts are shown explicitly.
 for(const domain of domains){
  const groups=shared.counts[domain];
  for(const split of ['train','validation','calibration','holdout']){
   assert(Number.isSafeInteger(groups[split].students)&&groups[split].students>0);
   assert(Number.isSafeInteger(groups[split].rows)&&groups[split].rows>0);
  }
  assert.equal(groups.train.students+groups.validation.students+groups.calibration.students,calibration.counts[domain].students);
  assert.equal(groups.train.rows+groups.validation.rows+groups.calibration.rows,calibration.counts[domain].rows);
 }
 const studychatCalibration=[...sources,'StudyChat-balanced'].map(source=>{
  const result=calibration.results[source].StudyChat;
  return {source,policies:['raw','sigmoid','isotonic'].map(method=>{
   const row=metric(result[method].recall75);
   checkCounts(row,calibration.counts.StudyChat.rows,calibration.counts.StudyChat.positives);
   return {method,...row};
  })};
 });
 const temporalCalibration=[14,28].map(day=>{
  const t=temporal.results[String(day)];
  const hgb=t.models.HGB_leaf7;
  const rows=[['raw','fixed'],['raw','recall75'],['isotonic','recall75']].map(([method,policy])=>{
   const m=metric(hgb[method][policy]);checkCounts(m,t.enrollments,t.positives);
   return {method,policy,...m,ece10:hgb[method][policy].ece10};
  });
  return {day,enrollments:t.enrollments,students:t.students,positives:t.positives,rows};
 });
 const sensitivity=parseSensitivity(sensitivityReport,temporal);
 const [prefix,cv,realAudit]=await Promise.all([readJson('prefix_feature_audit'),readJson('studychat_grouped_cv'),readJson('real_world_audit')]);
 assert.deepEqual(prefix.studychat.partition_students,{train:audit.student_split.train,validation:audit.student_split.validation,calibration:audit.student_split.calibration,holdout:audit.student_split.reserved});
 assert.equal(cv.source_sha256,manifest.sha256.StudyChat);
 assert.deepEqual(cv.audit.loaded_partitions,['train','validation']);
 assert.equal(cv.audit.holdout_scored,false);
 assert.equal(realAudit.production_ready,false);
 assert.equal(realAudit.prospective_student_trial,false);
 assert.deepEqual(realAudit.studychat_cv.cohort,cv.cohort);
 for(const row of realAudit.studychat_cv.rows){
   const avg=fn=>cv.repeats.reduce((sum,r)=>sum+fn(r.results[row.model]),0)/cv.repeats.length;
   assert(Math.abs(row.mean_fold_ap-avg(r=>r.fold_mean.average_precision))<1e-10);
   assert(Math.abs(row.mean_pooled_auc-avg(r=>r.pooled_oof.roc_auc))<1e-10);
 }
 for(const row of [...realAudit.risk_historical,...realAudit.risk_development,...realAudit.shared_historical]){
   assert.equal(row.tp+row.fn,row.positives);
   assert.equal(row.tp+row.fp+row.tn+row.fn,row.n);
   assert(Math.abs(row.false_alerts_per_100-100*row.fp/row.n)<1e-10);
 }
 for(const row of Object.values(realAudit.synthetic_response_stress))assert.equal(row.scored+row.abstained,row.cases);
 
 // Verify all source links target existing committed files; excerpt is literal source.
 await Promise.all(codeGroups.flatMap(group=>group.files.map(([path])=>read(path))));
 const script=await read('scripts/shared_experiment.py');
 const snippet=script.match(/^def thresholds\(.*?\n(?=\ndef )/ms)?.[0].trimEnd();
 assert(snippet&&snippet.includes('eligible=np.flatnonzero(rec>=.75)'),'Threshold excerpt changed');
 return {
  updated:realAudit.date,realAudit,prefix:{studychat:prefix.studychat,oulad:prefix.oulad,models:Object.fromEntries(Object.entries(prefix.models).map(([k,v])=>[k,v.validation]))},shared:{endpoint:shared.endpoint,features:shared.features,counts:shared.counts,historical,manifest,developmentCounts:calibration.counts,studychatCalibration},
  temporalCalibration,sensitivity,studychat:{matched:audit.f24.matched+audit.s25.matched,chats:audit.f24.chats+audit.s25.chats,interactions:audit.f24.interactions+audit.s25.interactions,source:audit.source},
  prototype:{questions:prototype.questions,concept_categories:prototype.concept_categories,tests_passed:prototype.tests_passed,tests_total:prototype.tests_total,status:prototype.status},thresholdExcerpt:snippet
 };
}
