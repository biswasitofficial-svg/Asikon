import test from 'node:test';import assert from 'node:assert/strict';
import {VoiceCheckin} from '../docs/src/voice.js';
const originalWindow=globalThis.window, originalDocument=globalThis.document;
function fixture(request,options={}) {
 const track={enabled:true,stopped:false,stop(){this.stopped=true;}};
 const channel={readyState:'open',sent:[],send(s){this.sent.push(JSON.parse(s));}};
 const peer={closed:false,connectionState:'new',createDataChannel:()=>channel,addTrack(){},createOffer:async()=>({sdp:'v=0\r\noffer'}),setLocalDescription:async()=>{},setRemoteDescription:async()=>{},close(){this.closed=true;this.connectionState='closed';}};
 const audio=options.audio||{play:async()=>{},pause(){},srcObject:null};
 globalThis.document={createElement:()=>audio};
 const states=[];let now=0;
 const voice=new VoiceCheckin({request,onState:(...s)=>states.push(s),onAudioBlocked:options.onAudioBlocked,onAudioReady:options.onAudioReady,reconnectGraceMs:options.reconnectGraceMs,rtc:()=>peer,clock:()=>now,media:options.media||async()=>({getTracks:()=>[track],getAudioTracks:()=>[track]})});
 return {voice,track,peer,channel,states,setNow:n=>now=n,audio};
}
test('voice consent, configuration, 14-minute summary, hard stop and approved save',async()=>{
 globalThis.window={};globalThis.document={createElement:()=>({play:async()=>{},pause(){},srcObject:null})};
 try {
 let calls=[];
 const f=fixture(async(path,body,method)=>{calls.push({path,body,method});if(method==='GET')return {configured:true};if(method==='PATCH')return {saved:true};return {session_id:'11111111-1111-4111-8111-111111111111',sdp:'v=0\r\nanswer',ends_at:new Date(900000).toISOString()};});
 await assert.rejects(f.voice.start(false),/accept/);assert.equal(calls.length,0);
 await f.voice.start(true);assert.equal(f.voice.state,'active');
 assert.equal(f.voice.elapsedSeconds,0);assert.equal(f.voice.setSpeakerEnabled(false),false);assert.equal(f.voice.audio.muted,true);assert.equal(f.voice.setSpeakerEnabled(true),true);assert.equal(f.voice.audio.muted,false);
 assert.equal(f.voice.mute(),true);assert.equal(f.track.enabled,false);assert.equal(f.voice.mute(),false);assert.equal(f.track.enabled,true);
 f.setNow(840000);f.voice.tick();assert.equal(f.voice.elapsedSeconds,840);assert.equal(f.channel.sent[0].type,'response.create');
 f.setNow(900000);f.voice.tick();assert.equal(f.voice.elapsedSeconds,900);assert.equal(f.track.stopped,true);assert.equal(f.peer.closed,true);assert.equal(f.voice.state,'ended');
 await f.voice.save('Review equivalent fractions tomorrow.');assert.equal(calls.at(-1).body.approved,true);
 const unavailable=fixture(async()=>({configured:false}));await assert.rejects(unavailable.voice.start(true),/not configured/);assert.equal(unavailable.peer.closed,false);
 } finally {globalThis.window=originalWindow;globalThis.document=originalDocument;}
});
test('cancel during microphone permission stops late microphone stream',async()=>{
 globalThis.window={};globalThis.document={createElement:()=>({})};
 try {let release;const track={stopped:false,stop(){this.stopped=true;}};
 const v=new VoiceCheckin({request:async()=>({configured:true}),media:()=>new Promise(r=>release=r)});
 const pending=v.start(true);await new Promise(r=>setTimeout(r,0));await v.end();release({getTracks:()=>[track]});await pending;assert.equal(track.stopped,true);assert.equal(v.state,'ended');
 } finally {globalThis.window=originalWindow;globalThis.document=originalDocument;}
});


const voiceRequest=async(path,body,method)=>{
 if(method==='GET')return {configured:true};
 if(method==='PATCH')return {saved:true};
 return {session_id:'22222222-2222-4222-8222-222222222222',sdp:'v=0\\r\\nanswer',ends_at:new Date(900000).toISOString()};
};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('blocked remote audio can be resumed by a user gesture',async()=>{
 globalThis.window={};
 let attempts=0,blocked=0,ready=0;
 const audio={muted:false,srcObject:null,pause(){},play:async()=>{attempts++;if(attempts===1)throw Object.assign(new Error('blocked'),{name:'NotAllowedError'});}};
 try {
  const f=fixture(voiceRequest,{audio,onAudioBlocked:()=>blocked++,onAudioReady:()=>ready++});
  await f.voice.start(true);
  f.peer.ontrack({streams:[{id:'remote-audio'}]});
  await wait(0);
  assert.equal(audio.srcObject.id,'remote-audio');
  assert.equal(blocked,1);
  await f.voice.resumeAudio();
  assert.equal(attempts,2);
  assert.equal(ready,1);
  await f.voice.end();
 } finally {globalThis.window=originalWindow;globalThis.document=originalDocument;}
});

test('microphone denial and unavailable hardware show clear recoverable errors',async()=>{
 globalThis.window={};
 try {
  const denied=fixture(voiceRequest,{media:async()=>{throw Object.assign(new Error('Permission denied'),{name:'NotAllowedError'});}});
  await assert.rejects(denied.voice.start(true),/Microphone permission was denied/);
  assert.equal(denied.voice.state,'ended');
  assert.match(denied.states.at(-1)[1],/Allow microphone access/);
  const missing=fixture(voiceRequest,{media:async()=>{throw Object.assign(new Error('No device'),{name:'NotFoundError'});}});
  await assert.rejects(missing.voice.start(true),/No microphone was found/);
  assert.equal(missing.voice.state,'ended');
 } finally {globalThis.window=originalWindow;globalThis.document=originalDocument;}
});

test('a brief network disconnect can recover without ending the call',async()=>{
 globalThis.window={};
 try {
  const f=fixture(voiceRequest,{reconnectGraceMs:30});
  await f.voice.start(true);
  f.peer.connectionState='disconnected';f.peer.onconnectionstatechange();
  assert.match(f.states.at(-1)[1],/Trying to reconnect/);
  f.peer.connectionState='connected';f.peer.onconnectionstatechange();
  assert.equal(f.voice.state,'active');
  assert.match(f.states.at(-1)[1],/reconnected/);
  await f.voice.end();
 } finally {globalThis.window=originalWindow;globalThis.document=originalDocument;}
});

test('a network disconnect that does not recover ends the call and stops the microphone',async()=>{
 globalThis.window={};
 try {
  const f=fixture(voiceRequest,{reconnectGraceMs:5});
  await f.voice.start(true);
  f.peer.connectionState='disconnected';f.peer.onconnectionstatechange();
  await wait(20);
  assert.equal(f.voice.state,'ended');
  assert.equal(f.track.stopped,true);
 } finally {globalThis.window=originalWindow;globalThis.document=originalDocument;}
});
