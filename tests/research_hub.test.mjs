import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,readdir,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {buildResearch} from '../research/public/build.mjs';
import {latestReports,parseSensitivity,codeGroups} from '../research/public/latest-evidence.mjs';
const require=createRequire(new URL('../docs/package.json',import.meta.url));
const {JSDOM,ResourceLoader,VirtualConsole}=require('jsdom');
const landingRoot=fileURLToPath(new URL('../docs/landing-page/',import.meta.url));
class LocalAssets extends ResourceLoader {
 fetch(url){const p=new URL(url).pathname;if(p.startsWith('/about-static/')&&(p.endsWith('.js')||p.endsWith('.css')))return readFile(path.join(landingRoot,p));return null;}
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<100;i++){const v=fn();if(v)return v;await pause(30);}throw Error('Landing DOM did not become ready');}
test('original logo, hero, bilingual UI and research navigation are preserved; metrics use canonical evidence',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'asikon-research-'));
 let dom;
 try{
 const d=await buildResearch(tmp);
 const html=await readFile(path.join(tmp,'index.html'),'utf8');
 const original=await readFile(path.join(landingRoot,'index.html'),'utf8');
 // The full bilingual original content remains intact except the excluded dataset wording and its original image/logo asset paths unchanged.
 const start='<sc-if value="{{ isEn }}" hint-placeholder-val="{{ true }}">';
 const end='</sc-if>\n</div>\n</x-dc>';
 const originalContent=original.slice(original.indexOf(start),original.indexOf(end)+8).replace('MathDial and DKT','DKT').replace('MathDial এবং DKT','DKT');
 assert(html.includes(originalContent),'original bilingual hero/sections must stay unchanged except obsolete dataset wording');
 assert(html.includes('f23a5045f9dd3ce185dff3d3492ba932.png'));
 assert(html.includes('21024cfcddc8f943ef9bb22fde991a3a.png'));
 assert(!html.includes('class="mark">A'));
 const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));vc.on('error',(...e)=>errors.push(e.join(' ')));
 dom=new JSDOM(html,{runScripts:'dangerously',resources:new LocalAssets(),url:'https://asikon.vercel.app/',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.fetch=async()=>({ok:true,text:async()=>html});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});w.ResizeObserver=class{observe(){} disconnect(){}};}});
 const doc=dom.window.document;
 try {await until(()=>doc.querySelector('#research-tab-overview'));} catch(e) {console.log(errors);console.log(doc.body.innerHTML.slice(0,3500));throw e;}
 assert.deepEqual(errors,[]);
 assert.equal(doc.querySelectorAll('[role=tab]').length,8);
 assert(doc.querySelector('main[lang=en] .landing-title'));
 const ids=['methods','kt','risk','validation','reports','code','statistic','overview'];
 for(const id of ids){
  doc.getElementById('research-tab-'+id).click();
  await until(()=>doc.getElementById('research-panel-'+id));
  assert.equal(doc.getElementById('research-tab-'+id).getAttribute('aria-selected'),'true');
  assert.equal(doc.querySelectorAll('[role=tabpanel]').length,1);
  if(id==='kt')assert(doc.querySelector('#research-panel-kt').textContent.includes(d.kt[0].roc_auc.toFixed(3)));
  if(id==='risk'){assert.equal(doc.querySelectorAll('#research-panel-risk tbody tr').length,d.risk.length+d.conference.risk.length);assert(doc.getElementById('research-panel-risk').textContent.includes('74.72%'));}
  if(id==='validation')for(const row of d.temporal.results){
    const panel=doc.querySelector('#research-panel-validation').textContent;
    for(const key of ['missed','caught','false_alerts'])assert(panel.includes(row[key].toLocaleString('en-US')));
  }
  if(id==='validation')assert(doc.querySelector('#research-panel-validation').textContent.includes(d.status.teacherAudits.verified+' / '+d.status.teacherAudits.target));
  if(id==='code'){
   const panel=doc.getElementById('research-panel-code');
   assert.equal(doc.querySelector('#research-tab-code').textContent,'Code');
   assert(panel.querySelector('details pre code').textContent.includes('eligible=np.flatnonzero(rec>=.75)'));
   for(const group of codeGroups)for(const [file] of group.files){
     assert([...panel.querySelectorAll('a')].some(a=>a.href.endsWith('/research/'+file)),file);
   }
  }
  if(id==='statistic'){
   const panel=doc.getElementById('research-panel-statistic');
   assert.equal(doc.querySelector('#research-tab-statistic').textContent,'Statistic');
   for(const h of d.latest.sensitivity){
    assert(panel.textContent.includes((100*h.policies[3].recall).toFixed(2)+'%'));
    assert(panel.textContent.includes(h.policies[3].false_alerts.toLocaleString('en-US')));
   }
   assert(panel.textContent.includes('95% paired bootstrap interval'));
   assert(panel.textContent.includes('No')||panel.textContent.includes('pending'));
   assert(panel.textContent.includes('historical holdout'));
   assert(panel.textContent.includes('CoMTA'));
   assert(!panel.textContent.includes('NaN'));
   for(const h of d.latest.shared.historical){
    assert.equal(h.assessmentRows,d.latest.shared.counts[h.domain].holdout.rows);
    assert(panel.textContent.includes(h.assessmentRows.toLocaleString('en-US')+' assessment rows'));
   }
   assert(panel.textContent.includes('Combined'));
   assert(panel.textContent.includes('Real-world readiness audit'));
   assert(panel.textContent.includes('96.57% accuracy and zero recall'));
   assert(panel.textContent.includes('All 24 paraphrases were unscored'));
   assert(panel.textContent.includes('409 rows'));
   for(const r of d.latest.realAudit.studychat_cv.rows) assert(panel.textContent.includes(r.mean_fold_ap.toFixed(4)));
   assert(panel.querySelector('a[href^="/research-data/real_world_audit.md"]'));

   for(const h of d.latest.shared.historical)for(const r of h.rows)assert(panel.textContent.includes(r.auc.toFixed(3)));
  }
  if(id==='reports')assert(doc.querySelector('#research-panel-reports a[href^="/research-data/Thesis_Draft.pdf"]'));
 }
 assert(doc.querySelector('main[lang=en] .landing-title'));
 doc.querySelector('#research-tab-overview').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 await until(()=>doc.querySelector('#research-panel-methods'));
 assert.equal(doc.querySelector('#research-tab-methods').getAttribute('aria-selected'),'true');
 doc.querySelector('[aria-label="Asikon home"]').click();
 await until(()=>doc.querySelector('#research-panel-overview'));
 const bn=[...doc.querySelectorAll('button')].find(x=>x.textContent==='বাং'); if(bn){bn.click();await until(()=>doc.querySelector('#research-tab-overview')?.textContent==='ওভারভিউ');doc.querySelector('#research-tab-code').click();await until(()=>doc.querySelector('#research-panel-code'));assert.equal(doc.querySelector('#research-tab-code').textContent,'কোড');doc.querySelector('#research-tab-statistic').click();await until(()=>doc.querySelector('#research-panel-statistic'));assert.equal(doc.querySelector('#research-tab-statistic').textContent,'পরিসংখ্যান');}
 assert.deepEqual((await readdir(path.join(tmp,'research-data'))).sort(),['Run_Status.md','Submission_Checklist.md','Thesis_Draft.md','Thesis_Draft.pdf','kt_metrics.csv','risk_metrics.csv','snapshot.json','conference_results.json','conference_report.md','conference_risk_report.md','conference_graph.webp','conference_methodology_01.webp','conference_methodology_02.webp','early-access.html','research-home-qr.svg',...latestReports.map(([,file])=>file)].sort());
 } finally {dom?.window.close();await rm(tmp,{recursive:true,force:true});}
});

test('course statistics use validated counts and paired intervals, not rounded display values',async()=>{
 const base=new URL('../research/evaluation/',import.meta.url);
 const report=await readFile(new URL('risk_sensitivity.md',base),'utf8');
 const temporal=JSON.parse(await readFile(new URL('temporal_calibration_results.json',base),'utf8'));
 const d=parseSensitivity(report,temporal);
 assert.equal(d[0].policies[3].caught,3828);
 assert.equal(d[1].policies[3].false_alerts,2911);
 assert.equal(d[1].policies[3].recall,3606/4797);
 assert(d.every(x=>x.courseVersusGlobalCI95.recall[0]<0&&x.courseVersusGlobalCI95.recall[1]>0));
 assert.throws(()=>parseSensitivity(report.replace('28 [4797','28 [1'),temporal));
});
