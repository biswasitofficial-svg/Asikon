import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {JSDOM} from '../docs/node_modules/jsdom/lib/api.js';

test('bootstrap recovers an empty app and registers updates before login',async(t)=>{
  const dom=new JSDOM('<div id="app-root">Opening Asikon</div><aside id="boot-recovery" hidden></aside>',{pretendToBeVisual:true,runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  const window=dom.window,timers=[];
  window.setTimeout=callback=>{timers.push(callback);return 1;};
  window.setInterval=callback=>{timers.push(callback);return 2;};
  let registered=false,updated=false;
  Object.defineProperty(window.navigator,'serviceWorker',{value:{register:async()=>{registered=true;return {update:async()=>{updated=true;}};}}});
  window.eval(await readFile(new URL('../docs/bootstrap.js',import.meta.url),'utf8'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(registered,true);assert.equal(updated,true);
  const recovery=window.document.getElementById('boot-recovery');
  timers[0]();assert.equal(recovery.hidden,false);
  window.document.dispatchEvent(new window.Event('asikon:ready'));
  assert.equal(recovery.hidden,true);
  window.document.getElementById('app-root').textContent='';
  timers[1]();assert.equal(recovery.hidden,false);
});

test('recovery refreshes only Asikon caches and preserves account storage',async()=>{
  const html=await readFile(new URL('../docs/recover.html',import.meta.url),'utf8');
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
  assert.equal(destination,'/?release=phase1-11');
});

test('service worker activation completes without waiting on client navigation',async()=>{
  const handlers={};let completion,claimed=false,navigated=false;
  const context={self:{addEventListener:(name,handler)=>{handlers[name]=handler;},clients:{claim:async()=>{claimed=true;},matchAll:async()=>[{navigate:()=>{navigated=true;return new Promise(()=>{});}}]}},caches:{keys:async()=>['asikon-old-shell'],delete:async()=>true},URL};
  vm.runInNewContext(await readFile(new URL('../docs/sw.js',import.meta.url),'utf8'),context);
  handlers.activate({waitUntil:promise=>{completion=promise;}});
  let timer;
  try {
    await Promise.race([completion,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Activation deadlocked on navigation')),100);})]);
    assert.equal(claimed,true);assert.equal(navigated,false);
  } finally {clearTimeout(timer);}
});
