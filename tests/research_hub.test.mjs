import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,readdir,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {buildResearch} from '../research/public/build.mjs';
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
 assert.equal(doc.querySelectorAll('[role=tab]').length,6);
 assert(doc.querySelector('main[lang=en] .landing-title'));
 const ids=['methods','kt','risk','validation','reports','overview'];
 for(const id of ids){
  doc.getElementById('research-tab-'+id).click();
  await until(()=>doc.getElementById('research-panel-'+id));
  assert.equal(doc.getElementById('research-tab-'+id).getAttribute('aria-selected'),'true');
  assert.equal(doc.querySelectorAll('[role=tabpanel]').length,1);
  if(id==='kt')assert(doc.querySelector('#research-panel-kt').textContent.includes(d.kt[0].roc_auc.toFixed(3)));
  if(id==='risk')assert.equal(doc.querySelectorAll('#research-panel-risk tbody tr').length,d.risk.length);
  if(id==='validation')for(const row of d.temporal.results){
    const panel=doc.querySelector('#research-panel-validation').textContent;
    for(const key of ['missed','caught','false_alerts'])assert(panel.includes(row[key].toLocaleString('en-US')));
  }
  if(id==='validation')assert(doc.querySelector('#research-panel-validation').textContent.includes(d.status.teacherAudits.verified+' / '+d.status.teacherAudits.target));
  if(id==='reports')assert(doc.querySelector('#research-panel-reports a[href^="/research-data/Thesis_Draft.pdf"]'));
 }
 assert(doc.querySelector('main[lang=en] .landing-title'));
 doc.querySelector('#research-tab-overview').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 await until(()=>doc.querySelector('#research-panel-methods'));
 assert.equal(doc.querySelector('#research-tab-methods').getAttribute('aria-selected'),'true');
 doc.querySelector('[aria-label="Asikon home"]').click();
 await until(()=>doc.querySelector('#research-panel-overview'));
 const bn=[...doc.querySelectorAll('button')].find(x=>x.textContent==='বাং'); if(bn){bn.click();await until(()=>doc.querySelector('#research-tab-overview')?.textContent==='ওভারভিউ');}
 assert.deepEqual((await readdir(path.join(tmp,'research-data'))).sort(),['Run_Status.md','Submission_Checklist.md','Thesis_Draft.md','Thesis_Draft.pdf','kt_metrics.csv','risk_metrics.csv','snapshot.json'].sort());
 } finally {dom?.window.close();await rm(tmp,{recursive:true,force:true});}
});
