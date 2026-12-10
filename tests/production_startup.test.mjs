import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from '../docs/node_modules/jsdom/lib/api.js';
const html=await readFile(new URL('../docs/dist/index.html',import.meta.url),'utf8');
const bundle=await readFile(new URL('../docs/dist/phase1.js',import.meta.url),'utf8');
for(const offline of [false,true]) test('unmodified production bundle renders '+(offline?'silent offline shell':'signed-out form'),async(t)=>{
 const dom=new JSDOM(html,{url:'https://asikon.test/',runScripts:'outside-only',pretendToBeVisual:true});t.after(()=>dom.window.close());
 const w=dom.window,errors=[],ready=[];w.scrollTo=()=>{};
 w.addEventListener('error',e=>errors.push(e.message));
 w.document.addEventListener('asikon:ready',()=>ready.push(w.document.getElementById('app-root').textContent));
 Object.assign(w,{Headers,Request,Response,AbortController,fetch:async input=>{
  if(offline)throw new Error('Test network unavailable');
  if(String(input)==='/api/config')return Response.json({configured:true,supabaseUrl:'https://example.supabase.co',supabaseKey:'sb_publishable_test_only'});
  return Response.json({error:'Test service unavailable'},{status:503});
 }});
 w.eval(bundle);await new Promise(resolve=>setTimeout(resolve,100));
 assert.deepEqual(errors,[]);const text=w.document.getElementById('app-root').textContent;
 if(offline) {
  assert.equal(text,'','Offline startup must not show a user-facing technical error');
  assert.equal(ready.length,0);
 } else {
  assert.match(text,/Welcome back/);
  assert.ok(ready.length>0);
  assert.ok(ready.every(text=>!text.includes('Opening your study space…')));
 }
});
