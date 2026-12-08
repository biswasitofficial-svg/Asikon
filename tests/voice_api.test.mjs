import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);const handler=require('../docs/api/voice-session.js');
const uid='11111111-1111-4111-8111-111111111111',sid='22222222-2222-4222-8222-222222222222';
const res=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(s){this.code=s;return this;},json(b){this.body=b;return this;}});
test('voice API validates identity and consent, hides keys, reserves quota and checks summary ownership',async(t)=>{
 const saved={...process.env};t.after(()=>{for(const k of Object.keys(process.env))if(!(k in saved))delete process.env[k];Object.assign(process.env,saved);});
 Object.assign(process.env,{SUPABASE_URL:'https://db.example.test',SUPABASE_PUBLISHABLE_KEY:'public-test-key',SUPABASE_SERVICE_ROLE_KEY:'private-test-key',OPENAI_API_KEY:'provider-test-key'});
 let owned=true,calls=[];
 t.mock.method(globalThis,'fetch',async(url,options={})=>{
  calls.push({url:String(url),options});
  if(String(url).endsWith('/auth/v1/user'))return Response.json({id:uid,email_confirmed_at:'2026-01-01'});
  if(String(url).includes('/rpc/asikon_reserve_voice'))return Response.json({id:sid,ends_at:new Date(Date.now()+900000).toISOString()});
  if(String(url)==='https://api.openai.com/v1/realtime/calls')return new Response('v=0\r\nanswer');
  if(options.method==='PATCH')return Response.json([]);
  if(String(url).includes('&select=id'))return Response.json(owned?[{id:sid}]:[]);
  return Response.json([]);
 });
 let r=res();await handler({method:'GET',headers:{}},r);assert.equal(r.code,401);
 r=res();await handler({method:'GET',headers:{authorization:'Bearer student-token'}},r);assert.deepEqual(r.body,{configured:true,max_seconds:900});assert.equal(r.headers['Cache-Control'],'no-store, max-age=0');
 const req=body=>({method:'POST',headers:{authorization:'Bearer student-token'},body});
 r=res();await handler(req({sdp:'v=0\r\noffer'}),r);assert.equal(r.code,400);assert.ok(!calls.some(c=>c.url.includes('realtime/calls')));
 r=res();await handler(req({sdp:'v=0\r\noffer',consent:true}),r);assert.equal(r.code,200);assert.equal(r.body.session_id,sid);assert.ok(!JSON.stringify(r.body).includes('provider-test-key'));
 const patch=body=>({method:'PATCH',headers:{authorization:'Bearer student-token'},body});
 owned=false;r=res();await handler(patch({session_id:sid,summary:'Not mine',approved:true}),r);assert.equal(r.code,404);
 owned=true;r=res();await handler(patch({session_id:sid,summary:'My approved study summary',approved:false}),r);assert.equal(r.code,400);
 r=res();await handler(patch({session_id:sid,summary:'My approved study summary',approved:true}),r);assert.equal(r.code,200);assert.ok(calls.some(c=>c.options.method==='PATCH'&&JSON.parse(c.options.body).summary_approved_at));
});
