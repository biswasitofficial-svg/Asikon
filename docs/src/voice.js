// Audio travels directly to the voice provider. Only approved summaries are saved.
export class VoiceCheckin {
 constructor({request,onState=()=>{},onDraft=()=>{},onAudioBlocked=()=>{},onAudioReady=()=>{},clock=()=>Date.now(),rtc=()=>new RTCPeerConnection(),media=()=>navigator.mediaDevices.getUserMedia({audio:true})}) {
  Object.assign(this,{request,onState,onDraft,onAudioBlocked,onAudioReady,clock,rtc,media});this.state='idle';this.generation=0;this.startedAt=null;this.endedAt=null;this.speakerEnabled=true;
 }
 setState(state,message='') {this.state=state;this.onState(state,message);}
 async start(consent) {
  if(['connecting','active'].includes(this.state)) return;
  if(!consent) throw Error('Please accept voice processing before starting.');
  this.sessionId=null;this.startedAt=null;this.endedAt=null;this.speakerEnabled=true;
  const generation=++this.generation;
  this.setState('connecting','Connecting your voice check-in…');
  try {
   const available=await this.request('voice-session',undefined,'GET');
   if(!available.configured) throw Error('Voice check-ins are not configured yet. Use a text check-in for now.');
   const stream=await this.media();
   if(generation!==this.generation) {stream.getTracks().forEach(t=>t.stop());return;}
   this.stream=stream;const peer=this.peer=this.rtc();
   this.audio=document.createElement('audio');this.audio.autoplay=true;this.audio.muted=!this.speakerEnabled;
   peer.ontrack=e=>{
    this.audio.srcObject=e.streams[0];this.audio.muted=!this.speakerEnabled;
    try {
     const playback=this.audio.play();
     if(playback?.then) playback.then(()=>this.onAudioReady()).catch(()=>{
      this.onAudioBlocked();
      this.onState(this.state,'Audio playback needs your tap to resume.');
     });
     else this.onAudioReady();
    } catch {
     this.onAudioBlocked();
     this.onState(this.state,'Audio playback needs your tap to resume.');
    }
   };
   stream.getTracks().forEach(track=>peer.addTrack(track,stream));
   const channel=this.channel=peer.createDataChannel('asikon-events');
   channel.onmessage=e=>{try {const event=JSON.parse(e.data);if(event.type==='response.function_call_arguments.done'&&event.name==='draft_study_summary'){const args=JSON.parse(event.arguments);if(typeof args.summary==='string') this.onDraft(args.summary.slice(0,1200));}
    if(event.type==='error') this.onState(this.state,'The voice service reported a problem. You can end and retry.');}catch{}};
   peer.onconnectionstatechange=()=>{if(['failed','disconnected'].includes(peer.connectionState)) this.end('Connection ended. You can save your summary and try again.');};
   const offer=await peer.createOffer();await peer.setLocalDescription(offer);
   const result=await this.request('voice-session',{sdp:offer.sdp,consent:true});
   if(generation!==this.generation) {await this.request('voice-session',{session_id:result.session_id},'PATCH');return;}
   this.sessionId=result.session_id;this.endsAt=Math.min(this.clock()+900000,Date.parse(result.ends_at));
   if(!Number.isFinite(this.endsAt)||this.endsAt<=this.clock()) throw Error('This voice session has expired. Please retry.');
   await peer.setRemoteDescription({type:'answer',sdp:result.sdp});
   window.AsikonAndroid?.voiceStarted();
   this.startedAt=this.clock();this.setState('active','Voice check-in connected.');this.warned=false;
   this.timer=setInterval(()=>this.tick(),1000);
  } catch(error) {await this.end(error.message);throw error;}
 }
 tick() {
  const left=Math.max(0,Math.ceil((this.endsAt-this.clock())/1000));
  if(left<=60&&!this.warned) {this.warned=true;this.requestSummary();}
  if(left===0) {this.end('Your 15-minute session has ended. Review your summary.');return;}
  this.onState('active',Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+' remaining');
 }
 requestSummary() {if(this.channel?.readyState==='open') this.channel.send(JSON.stringify({type:'response.create',response:{instructions:'Summarize the student’s progress, unresolved concepts and next practice task using draft_study_summary. Remind them to review it.'}}));}
 get elapsedSeconds() {const end=this.endedAt??this.clock();return this.startedAt!==null?Math.max(0,Math.floor((end-this.startedAt)/1000)):0;}
 setSpeakerEnabled(enabled) {this.speakerEnabled=Boolean(enabled);if(this.audio)this.audio.muted=!this.speakerEnabled;window.AsikonAndroid?.setSpeakerEnabled(this.speakerEnabled);return this.speakerEnabled;}
 mute() {const track=this.stream?.getAudioTracks()[0];if(track) track.enabled=!track.enabled;return track ? !track.enabled : false;}
 async resumeAudio() {
  if(!this.audio) throw Error('Call audio is not ready yet.');
  await this.audio.play();
  this.onAudioReady();
  return true;
 }
 async end(message='Voice check-in ended. Review your summary.') {
  window.AsikonAndroid?.voiceEnded();
  ++this.generation;clearInterval(this.timer);this.timer=null;
  this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;
  if(this.peer) {this.peer.onconnectionstatechange=null;this.peer.close();this.peer=null;}
  this.channel=null;
  if(this.audio){this.audio.pause();this.audio.srcObject=null;this.audio=null;}
  if(this.startedAt!==null&&this.endedAt===null)this.endedAt=this.clock();
  this.setState('ended',message);
  const id=this.sessionId;
  if(id) await this.request('voice-session',{session_id:id},'PATCH').catch(()=>{});
 }
 async save(summary) {
  if(!this.sessionId) throw Error('Start a voice session before saving a summary.');
  await this.end();
  return this.request('voice-session',{session_id:this.sessionId,summary,approved:true},'PATCH');
 }
}
