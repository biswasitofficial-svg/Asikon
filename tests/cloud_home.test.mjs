import test from 'node:test';import assert from 'node:assert/strict';import {build} from '../docs/node_modules/esbuild/lib/main.js';import vm from 'node:vm';
const bundle=await build({entryPoints:[new URL('../docs/src/cloud.js',import.meta.url).pathname],bundle:true,format:'iife',globalName:'cloud',write:false,plugins:[{name:'fake-supabase',setup(b){b.onResolve({filter:/^@supabase\/supabase-js$/},()=>({path:'fixture',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const createClient=()=>globalThis.fixture;'}));}}]});
test('Home uses one bounded RPC and details use explicit bounded ranges',async()=>{
 const calls=[];const profile={id:'student-a',timezone:'UTC'};
 const fixture={rpc:async name=>{calls.push({rpc:name});return {data:{profile,home_summary:{next_tasks:[]},checkins:[],teacher_reviews:[],announcements:[]}};},from:name=>{calls.push({table:name});const q={select:()=>q,order:()=>q,range:async(from,to)=>{calls.push({range:[from,to]});return {data:[]};},then:(ok)=>Promise.resolve({data:[]}).then(ok)};return q;}};
 const context=vm.createContext({fixture,AbortController,setTimeout,clearTimeout,fetch:async()=>({ok:true,json:async()=>({configured:true,supabaseUrl:'https://example.test',supabaseKey:'public'})})});
 vm.runInContext(bundle.outputFiles[0].text,context);await context.cloud.connect();
 const home=await context.cloud.snapshot({route:'home'});assert.equal(home.profile.id,'student-a');assert.equal(home._route,'home');assert.equal(calls.length,1);assert.equal(calls[0].rpc,'asikon_home_summary');
 calls.length=0;const detail=await context.cloud.snapshot({route:'learn',limit:200});assert.equal(detail._route,'learn');assert.ok(calls.some(c=>c.table==='asikon_attempts'));assert.ok(calls.filter(c=>c.range).every(c=>c.range[0]===0&&c.range[1]===199));
 calls.length=0;const profileData=await context.cloud.snapshot({route:'profile',limit:200});assert.equal(profileData._route,'profile');
 const profileTables=calls.filter(c=>c.table).map(c=>c.table).sort();
 assert.deepEqual(profileTables,['asikon_activity_events','asikon_attempts','asikon_call_preferences','asikon_checkins','asikon_courses','asikon_focus_sessions','asikon_practice_questions','asikon_tasks','asikon_topics'].sort());
 assert.ok(!profileTables.includes('asikon_voice_sessions'));assert.ok(!profileTables.includes('asikon_conversation_sessions'));
});
