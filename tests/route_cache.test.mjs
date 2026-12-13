import test from 'node:test';import assert from 'node:assert/strict';
import {createRouteCache} from '../docs/student-app/src/route-cache.js';
test('visited routes reuse data, concurrent loads deduplicate and expiry refreshes',async()=>{
 let calls=0,now=0,resolve;const cache=createRouteCache(async({route})=>{++calls;return new Promise(r=>resolve=()=>r({_route:route}));},{now:()=>now,maxAge:60000});
 const a=cache.get('profile'),b=cache.get('profile');assert.equal(a,b);await Promise.resolve();assert.equal(calls,1);resolve();await a;
 assert.equal((await cache.get('profile'))._route,'profile');assert.equal(calls,1);
 now=60001;assert.equal(cache.peek('profile'),null);
});
test('clearing after an account change or mutation prevents stale cache writes',async()=>{
 let resolve;const cache=createRouteCache(()=>new Promise(r=>resolve=r));const old=cache.get('profile');await Promise.resolve();cache.clear();resolve({profile:{name:'Previous account'}});await old;
 assert.equal(cache.peek('profile'),null);
});
test('failed page requests can be retried',async()=>{
 let count=0;const cache=createRouteCache(async()=>{if(!count++)throw Error('Offline');return {_route:'learn'};});
 await assert.rejects(cache.get('learn'),/Offline/);assert.equal((await cache.get('learn'))._route,'learn');
});
