import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {enhanceOriginalLanding} from './landing-tabs.mjs';
import {earlyAccessLanding,buildEarlyAccess} from './early-access.mjs';
import {loadLatestEvidence,latestReports} from './latest-evidence.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=(p)=>readFile(path.join(root,p),'utf8');
const parse=(csv)=>{const [header,...rows]=csv.trim().split(/\r?\n/).map(r=>r.split(','));return rows.map(row=>{assert.equal(row.length,header.length);return Object.fromEntries(header.map((k,i)=>[k,['model','fold'].includes(k)?row[i]:Number(row[i])]));});};
export async function buildResearch(output) {
 const [ktText,riskText,ktRun,riskRun,status,html]=await Promise.all([
 read('evaluation/kt_metrics.csv'),read('evaluation/risk_metrics.csv'),read('evaluation/kt_run.json'),read('evaluation/risk_run.json'),read('public/status.json'),readFile(path.join(root,'../docs/landing-page/index.html'),'utf8')]);
 const kt=parse(ktText).filter(r=>r.fold==='pooled'),risk=parse(riskText),a=JSON.parse(ktRun),b=JSON.parse(riskRun),s=JSON.parse(status);
 for(const row of [...kt,...risk])for(const k of ['roc_auc','pr_auc_ap','accuracy','precision','recall','f1','brier'])assert(Number.isFinite(row[k])&&row[k]>=0&&row[k]<=1,k);
 assert(kt.length>0&&risk.length>0);assert(kt.every(r=>r.n===a.usable_turns));assert(risk.every(r=>r.n===b.test_enrollments));assert.equal(b.train_enrollments+b.test_enrollments,b.enrollments);
 assert.equal(new Set(risk.map(r=>r.model+':'+r.window)).size,risk.length);
 assert(Number.isInteger(s.teacherAudits.verified)&&s.teacherAudits.verified>=0);
 const temporal=JSON.parse(await read('evaluation/temporal_audit.json'));
 assert.equal(temporal.archive_sha256,b.archive_sha256);
 assert.deepEqual(temporal.results.map(x=>x.day),[14,28]);
 for(const r of temporal.results){
   assert.equal(r.caught+r.missed,r.positives);
   assert.equal(r.caught+r.false_alerts,r.flagged);
   assert(r.positives+r.false_alerts<=r.n && Math.abs(r.caught/r.positives-r.recall)<1e-8);
   assert(r.auc_ci95[0]<=r.roc_auc && r.roc_auc<=r.auc_ci95[1]);
 }
 const latest=await loadLatestEvidence(read);
 assert.equal(latest.shared.manifest.sha256.OULAD,b.archive_sha256);
 const conference=JSON.parse(await read('conference-2026/headline_results.json'));
 assert.equal(conference.historical_holdout_reused,true);
 assert.deepEqual(conference.risk.map(r=>r.day),[14,28]);
 assert(conference.comta.oulad_bkt_proxy.n===conference.comta.fixed_baseline.n);
 const snapshot={temporal,kt,risk,ktRun:a,riskRun:b,status:s,latest,conference,revision:process.env.VERCEL_GIT_COMMIT_SHA||process.env.GITHUB_SHA||'local'};
 await mkdir(output,{recursive:true});await writeFile(path.join(output,'index.html'),earlyAccessLanding(enhanceOriginalLanding(html,snapshot)));
 const report=path.join(output,'research-data');await mkdir(report,{recursive:true});
 await writeFile(path.join(report,'snapshot.json'),JSON.stringify(snapshot,null,2)+'\n');
 // Explicit public allowlist: aggregate metrics and draft only; no raw data, model files, or student records.
 for(const [src,dest] of [['evaluation/kt_metrics.csv','kt_metrics.csv'],['evaluation/risk_metrics.csv','risk_metrics.csv'],['evaluation/Run_Status.md','Run_Status.md'],['thesis/Thesis_Draft.md','Thesis_Draft.md'],['thesis/Thesis_Draft.pdf','Thesis_Draft.pdf'],['research_protocol/SUBMISSION_CHECKLIST.md','Submission_Checklist.md'],...latestReports.map(([src,dest])=>[src,dest])])await cp(path.join(root,src),path.join(report,dest));
 for(const [src,dest] of [
  ['headline_results.json','conference_results.json'],
  ['README.md','conference_report.md'],
  ['risk-feature-optimization/ASIKON_Risk_Optimization_Report.md','conference_risk_report.md'],
  ['risk-feature-optimization/ASIKON_FINAL_PPT_Matched_Data_Analysis.webp','conference_graph.webp'],
  ['risk-feature-optimization/ASIKON_Methodology_01_Final_Original_Style.webp','conference_methodology_01.webp'],
  ['risk-feature-optimization/ASIKON_Methodology_02_Final.webp','conference_methodology_02.webp']
 ])await cp(path.join(root,'conference-2026',src),path.join(report,dest));
 await buildEarlyAccess(output);
 return snapshot;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await buildResearch(path.resolve(process.argv[2]||'public-dist'));
