import assert from 'node:assert/strict';
import {openTurn,todayPrompt,prepareTurn} from './pilot-call.js';
const questions=['fractions-1','fractions-2'].map(id=>({id,practice_key:'a'}));
const prompt=todayPrompt({id:1,course_id:2,title:'Fractions',practice_key:'a'},questions,[{topic_id:1,question_id:'fractions-1',correct:true}]);
assert.equal(prompt.id,'fractions-2');
for(const scenario of ['denied','hang','pause','silence']){
  let player,recordings=0,volume=1,requests=0;
  const timers=new Map(), nodes={},buttons=[{},{setAttribute(){}},{click(){this.onclick()}},{}];
  const track={enabled:true,stop(){this.stopped=true}};
  const stream={getAudioTracks:()=>[track],getTracks:()=>[track]};
  const dialog={style:{},dataset:{},setAttribute(){},showModal(){},close(){},remove(){},
    querySelector:k=>nodes[k]??={pause(){}},querySelectorAll:()=>buttons};
  globalThis.document={body:{append(){}},querySelector(){},createElement:()=>dialog,addEventListener(){},removeEventListener(){}};
  globalThis.window=document;
  globalThis.setInterval=(cb,n)=>{timers.set(n,cb);return n};
  globalThis.clearInterval=n=>timers.delete(n);
  navigator.mediaDevices={async getUserMedia(){
    requests++;
    if(scenario==='denied') throw new DOMException('denied','NotAllowedError');
    return stream;
  }};
  globalThis.Audio=class {constructor(){player=this}pause(){}async play(){}};
  globalThis.AudioContext=class {
    resume(){} async close(){}
    createMediaStreamSource(){return {connect(){}}}
    createAnalyser(){return {getFloatTimeDomainData(a){a.fill(volume)}}}
  };
  globalThis.MediaRecorder=class {
    start(){recordings++;this.state='recording'}
    stop(){this.state='inactive';this.ondataavailable({data:new Blob(['mock'])});this.onstop()}
  };
  openTurn(prompt,async()=>({audio:new Blob(['fixture'])}));
  assert.equal(requests,0);
  await buttons[0].onclick();
  const state=()=>nodes.h2.textContent;
  if(scenario==='denied'){
    assert.equal(state(),'Call stopped');
    assert.equal(recordings,0);
    continue;
  }
  assert.equal(state(),'speaking');
  assert.equal(track.enabled,false);
  assert.equal(recordings,0);
  player.onended();
  if(scenario==='hang') buttons[3].onclick();
  await new Promise(resolve=>setTimeout(resolve,330));
  if(scenario==='hang'){
    assert.equal(recordings,0);
    assert.ok(track.stopped);
    continue;
  }
  const feed=(v,n)=>{volume=v;while(n--)timers.get(50)?.()};
  assert.equal(recordings,1);
  if(scenario==='pause'){
    feed(.1,15);feed(0,20);
    assert.equal(state(),'listening');
    buttons[1].onclick();
    assert.equal(track.enabled,false);
    feed(0,45);
    buttons[1].onclick();
    feed(.1,10);feed(0,36);
    assert.equal(state(),'done');
  }else{
    feed(0,240);
    assert.equal(state(),'Call stopped');
  }
  assert.ok(track.stopped);
  assert.equal(timers.size,0);
  buttons[3].onclick();
}
console.log('Passed selection, permission denial, playback gating, hang-up, pause, mute, silence and one turn');

let available=true, requests=0;
const client={storage:{from:()=>({
  list:async path=>{assert.equal(path,'2/1');return {data:available?[{name:prompt.id+'.mp3'}]:[]}},
  download:async path=>{assert.equal(path,'2/1/fractions-2.mp3');return {data:new Blob(['demo'])}}
})},rpc:async()=>({data:'reserved'})};
const ask=async body=>{
  requests++;
  assert.equal(body.language,'bn');
  assert.equal(body.topic,'Fractions');
  return {question:'হর কী? লব কী?'};
};
assert.ok((await prepareTurn(prompt,client,ask,()=>true)).audio);
assert.equal(requests,0);
available=false;
assert.equal((await prepareTurn(prompt,client,ask,()=>true)).text,'হর কী?');
assert.equal(requests,1);
await assert.rejects(prepareTurn(prompt,client,async()=>({question:null}),()=>true));
console.log('Passed course demo lookup, AI selection, one question and provider failure');
