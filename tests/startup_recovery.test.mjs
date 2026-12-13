import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {JSDOM} from '../docs/node_modules/jsdom/lib/api.js';

test('bootstrap queues diagnostics without rendering a startup landing screen',async(t)=>{
  const dom=new JSDOM('<div id="app-root"></div>',{pretendToBeVisual:true,runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const window=dom.window;let intervalCalls=0,registered=false,updated=false;
  window.setInterval=()=>{intervalCalls++;return 2;};
  Object.defineProperty(window.navigator,'serviceWorker',{value:{register:async()=>{registered=true;return {update:async()=>{updated=true;}};}}});
  window.eval(await readFile(new URL('../docs/student-app/bootstrap.js',import.meta.url),'utf8'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(registered,true);assert.equal(updated,true);
  window.dispatchEvent(new window.ErrorEvent('error',{error:new Error('early boot failure')}));
  assert.equal(window.__ASIKON_PENDING_ERRORS.length,1);
  assert.match(window.__ASIKON_PENDING_ERRORS[0].message,/early boot failure/);
  window.document.dispatchEvent(new window.Event('asikon:ready'));
  assert.equal(window.__ASIKON_DIAGNOSTIC_READY,true);
  assert.equal(window.document.getElementById('app-root').textContent,'');
  assert.equal(intervalCalls,0,'bootstrap should not poll the DOM');
});

test('recovery refreshes only Asikon caches and preserves account storage',async()=>{
  const html=await readFile(new URL('../docs/student-app/recover.html',import.meta.url),'utf8');
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const deleted=[],unregistered=[];
  let destination='';
  const cache={keys:async()=>['asikon-old-shell','unrelated-cache'],delete:async key=>{deleted.push(key);}};
  const context={Promise,window:{caches:cache},caches:cache,location:{origin:'https://asikon.test',replace:url=>{destination=url;}},navigator:{serviceWorker:{getRegistrations:async()=>[
    {scope:'https://asikon.test/',unregister:async()=>{unregistered.push('app');}},
    {scope:'https://asikon.test/other/',unregister:async()=>{unregistered.push('other');}}
  ]}},document:{getElementById:()=>({})},localStorage:{clear(){throw new Error('Account storage must be preserved');},removeItem(){throw new Error('Account storage must be preserved');}}};
  vm.runInNewContext(script,context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(deleted,['asikon-old-shell']);assert.deepEqual(unregistered,['app']);
  assert.equal(destination,'/?release=phase2-8');
});

test('service worker activation completes without waiting on client navigation',async()=>{
  const handlers={};let completion,claimed=false,navigated=false;
  const context={self:{addEventListener:(name,handler)=>{handlers[name]=handler;},clients:{claim:async()=>{claimed=true;},matchAll:async()=>[{navigate:()=>{navigated=true;return new Promise(()=>{});}}]}},caches:{keys:async()=>['asikon-old-shell'],delete:async()=>true},URL};
  vm.runInNewContext(await readFile(new URL('../docs/student-app/sw.js',import.meta.url),'utf8'),context);
  handlers.activate({waitUntil:promise=>{completion=promise;}});
  let timer;
  try {
    await Promise.race([completion,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Activation deadlocked on navigation')),100);})]);
    assert.equal(claimed,true);assert.equal(navigated,false);
  } finally {clearTimeout(timer);}
});

test('app entry is a blank shell without unnecessary loading or recovery UI',async(t)=>{
 const html=await readFile(new URL('../docs/student-app/index.html',import.meta.url),'utf8');
 const dom=new JSDOM(html,{url:'https://asikon.test/',runScripts:'outside-only',pretendToBeVisual:true});t.after(()=>dom.window.close());
 const window=dom.window;
 assert.equal(window.document.getElementById('app-root').textContent,'');
 assert.equal(window.document.getElementById('boot-recovery'),null);
 assert.doesNotMatch(html,/Opening Asikon|Opening your study space|Refresh Asikon|Independent inline recovery/);
 assert.equal(window.document.querySelector('script[src*="bootstrap.js"]').getAttribute('src'),'/bootstrap.js?v=4');
 assert.equal(window.document.querySelector('link[rel="stylesheet"][href*="phase1.css"]').getAttribute('media'),null);
});

test('service worker times out stalled navigation and returns visible HTML without a cached shell',async()=>{
 const handlers={},timers=[];let response;
 const context={self:{location:{origin:'https://asikon.test'},addEventListener:(n,h)=>handlers[n]=h},caches:{match:async()=>undefined},fetch:()=>new Promise(()=>{}),setTimeout:callback=>{timers.push(callback);return 1;},clearTimeout(){},URL,Response,AbortController};
 vm.runInNewContext(await readFile(new URL('../docs/student-app/sw.js',import.meta.url),'utf8'),context);
 handlers.fetch({request:{url:'https://asikon.test/',method:'GET',mode:'navigate',headers:{has:()=>false}},respondWith:p=>{response=p;}});
 timers[0]();const fallback=await response;assert.equal(fallback.status,503);assert.match(fallback.headers.get('content-type'),/text\/html/);assert.doesNotMatch(await fallback.text(),/Refresh Asikon|reopen Asikon/);
});

test('stalled navigation uses a cached shell and a failed optional asset cannot stall worker installation',async()=>{
 const handlers={},timers=[];let install,answer;
 const cached=new Response('<h1>Cached Asikon</h1>',{headers:{'content-type':'text/html'}});
 const context={self:{location:{origin:'https://asikon.test'},addEventListener:(n,h)=>handlers[n]=h,skipWaiting(){}},caches:{match:async()=>cached,open:async()=>({put:async()=>{}})},fetch:()=>new Promise(()=>{}),setTimeout:callback=>{timers.push(callback);return 1;},clearTimeout(){},URL,Response,AbortController};
 vm.runInNewContext(await readFile(new URL('../docs/student-app/sw.js',import.meta.url),'utf8'),context);
 handlers.install({waitUntil:p=>install=p});await new Promise(resolve=>setImmediate(resolve));timers.splice(0).forEach(f=>f());await install;
 handlers.fetch({request:{url:'https://asikon.test/',method:'GET',mode:'navigate',headers:{has:()=>false}},respondWith:p=>answer=p});timers.splice(0).forEach(f=>f());assert.equal(await (await answer).text(),'<h1>Cached Asikon</h1>');
});

test('uncaught errors after readiness are emitted for admin-only diagnostics',async(t)=>{
 const dom=new JSDOM('<div id="app-root">Home</div>',{runScripts:'outside-only'});t.after(()=>dom.window.close());
 const w=dom.window;let diagnostic=null;
 w.addEventListener('asikon:diagnostic',event=>{diagnostic=event.detail;});
 w.eval(await readFile(new URL('../docs/student-app/bootstrap.js',import.meta.url),'utf8'));
 w.document.dispatchEvent(new w.Event('asikon:ready'));
 w.dispatchEvent(new w.ErrorEvent('error',{error:new Error('render failure')}));
 assert.equal(diagnostic.message,'render failure');
 assert.equal(w.document.getElementById('app-root').textContent,'Home');
 assert.equal(w.document.getElementById('boot-recovery'),null);
});

test('service worker and app entry receive one automatic content-derived cache key',async()=>{
 const html=await readFile(new URL('../docs/student-app/index.html',import.meta.url),'utf8');
 const sw=await readFile(new URL('../docs/student-app/sw.js',import.meta.url),'utf8');
 const build=await readFile(new URL('../docs/build.mjs',import.meta.url),'utf8');
 assert.ok(html.includes('phase1.js?v=__BUILD_ID__'),'app entry must use a build-time content hash');
 assert.ok(sw.includes('asikon-shell-__BUILD_ID__'),'service-worker cache must use the same build-time hash');
 assert.ok(sw.includes('phase1.js?v=__BUILD_ID__'),'service worker must pre-cache the same hashed app bundle');
 assert.ok(build.includes('createHash("sha256")'),'build must derive cache versions from bundle contents');
 assert.ok(build.includes('await listFiles(output)') && build.includes('readFile(path.join(output, file))'),'build hash must include every deployed file, including stylesheet contents');
 assert.ok(build.includes('replaceAll("__BUILD_ID__"'),'build must inject the hash into runtime files');
});
