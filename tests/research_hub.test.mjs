import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,readdir,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {buildResearch} from '../research/public/build.mjs';
const require=createRequire(new URL('../docs/package.json',import.meta.url));
const {JSDOM}=require('jsdom');
test('research snapshot is generated from canonical evidence and all tabs work',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'asikon-research-'));
 try{
 const d=await buildResearch(tmp);
 assert(d.kt.length>0);assert(d.risk.length>0);
 assert(d.ktRun.usable_turns>0);assert(d.riskRun.enrollments>0);
 const html=await readFile(path.join(tmp,'index.html'),'utf8');
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://asikon.vercel.app/'});
 const doc=dom.window.document;
 assert(doc.querySelector('#summary').textContent.includes(d.kt[0].roc_auc.toFixed(3)));
 assert(doc.querySelector('#summary').textContent.includes(Math.max(...d.risk.map(r=>r.roc_auc)).toFixed(3)));
 assert.equal(doc.querySelector('#audit-count').textContent,d.status.teacherAudits.verified+' / '+d.status.teacherAudits.target);
 assert.equal(doc.querySelectorAll('#risk-results tbody tr').length,d.risk.length);
 for(const tab of doc.querySelectorAll('[role=tab]')){
  tab.click();assert.equal(tab.getAttribute('aria-selected'),'true');
  assert.equal(doc.querySelectorAll('[role=tabpanel]:not([hidden])').length,1);
  assert.equal(doc.getElementById(tab.getAttribute('aria-controls')).hidden,false);
 }
 doc.querySelector('#tab-overview').click();
 doc.querySelector('#tab-overview').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 assert.equal(doc.querySelector('#tab-methods').getAttribute('aria-selected'),'true');
 assert.deepEqual((await readdir(path.join(tmp,'research-data'))).sort(),['Run_Status.md','Submission_Checklist.md','Thesis_Draft.md','Thesis_Draft.pdf','kt_metrics.csv','risk_metrics.csv','snapshot.json'].sort());
 dom.window.close();
 } finally {await rm(tmp,{recursive:true,force:true});}
});
