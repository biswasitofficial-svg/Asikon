// Audio travels directly to the voice provider. Only approved summaries are saved.
export class VoiceCheckin {
 constructor({request,onState=()=>{},onDraft=()=>{},onAudioBlocked=()=>{},onAudioReady=()=>{},reconnectGraceMs=12000,clock=()=>Date.now(),rtc=()=>new RTCPeerConnection(),media=()=>{
  const devices=typeof navigator!=='undefined'?navigator.mediaDevices:null;
  if(!devices?.getUserMedia){const error=new Error('Microphone access is unavailable in this browser. Open Asikon over HTTPS in a supported browser.');error.name='NotSupportedError';throw error;}
  return devices.getUserMedia({audio:true});
 }}) {
  Object.assign(this,{request,onState,onDraft,onAudioBlocked,onAudioReady,reconnectGraceMs,clock,rtc,media});this.state='idle';this.generation=0;this.startedAt=null;this.endedAt=null;this.speakerEnabled=true;this.connectionRecoveryTimer=null;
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
    const remoteStream=e.streams?.[0];
    if(!remoteStream)return;
    this.audio.srcObject=remoteStream;this.audio.muted=!this.speakerEnabled;
    try {
     const playback=this.audio.play();
     if(playback?.then) playback.then(()=>this.onAudioReady()).catch(()=>{
      this.onAudioBlocked();
      this.onState(this.state,'Audio playback is paused. Tap Resume audio to hear the call.');
     });
     else this.onAudioReady();
    } catch {
     this.onAudioBlocked();
     this.onState(this.state,'Audio playback is paused. Tap Resume audio to hear the call.');
    }
   };
   stream.getTracks().forEach(track=>peer.addTrack(track,stream));
   const channel=this.channel=peer.createDataChannel('asikon-events');
   channel.onmessage=e=>{try {const event=JSON.parse(e.data);if(event.type==='response.function_call_arguments.done'&&event.name==='draft_study_summary'){const args=JSON.parse(event.arguments);if(typeof args.summary==='string') this.onDraft(args.summary.slice(0,1200));}
    if(event.type==='error') this.onState(this.state,'The voice service reported a problem. You can end and retry.');}catch{}};
   peer.onconnectionstatechange=()=>{
    const connection=peer.connectionState;
    if(connection==='connected') {
     clearTimeout(this.connectionRecoveryTimer);this.connectionRecoveryTimer=null;
     if(this.state==='active')this.onState('active','Voice call reconnected.');
     return;
    }
    if(connection==='disconnected') {
     if(this.state==='active'&&this.connectionRecoveryTimer===null) {
      this.onState('active','Connection interrupted. Trying to reconnect…');
      this.connectionRecoveryTimer=setTimeout(()=>{
       this.connectionRecoveryTimer=null;
       if(this.peer===peer&&this.state==='active'&&peer.connectionState==='disconnected')this.end('Connection could not be restored. Your microphone has been disconnected. You can review your notes and start a new call.');
      },this.reconnectGraceMs);
     }
     return;
    }
    if(['failed','closed'].includes(connection)&&this.state!=='ended')this.end('Connection ended. You can review your notes and try another call.');
   };
   const offer=await peer.createOffer();await peer.setLocalDescription(offer);
   const result=await this.request('voice-session',{sdp:offer.sdp,consent:true});
   if(generation!==this.generation) {await this.request('voice-session',{session_id:result.session_id},'PATCH');return;}
   this.sessionId=result.session_id;this.endsAt=Math.min(this.clock()+900000,Date.parse(result.ends_at));
   if(!Number.isFinite(this.endsAt)||this.endsAt<=this.clock()) throw Error('This voice session has expired. Please retry.');
   await peer.setRemoteDescription({type:'answer',sdp:result.sdp});
   if(generation!==this.generation)return;
   window.AsikonAndroid?.voiceStarted();
   this.startedAt=this.clock();this.setState('active','Voice check-in connected.');this.warned=false;
   if(peer.connectionState==='disconnected')peer.onconnectionstatechange?.();
   this.timer=setInterval(()=>this.tick(),1000);
  } catch(error) {
   const microphoneMessages={
    NotAllowedError:'Microphone permission was denied. Allow microphone access in your browser settings, then try again.',
    PermissionDeniedError:'Microphone permission was denied. Allow microphone access in your browser settings, then try again.',
    SecurityError:'Microphone access was blocked. Open Asikon over HTTPS and allow microphone access.',
    NotFoundError:'No microphone was found. Connect or enable a microphone, then try again.',
    DevicesNotFoundError:'No microphone was found. Connect or enable a microphone, then try again.',
    NotReadableError:'The microphone is busy or unavailable. Close other apps using it, then try again.',
    TrackStartError:'The microphone is busy or unavailable. Close other apps using it, then try again.',
    NotSupportedError:'Microphone access is unavailable in this browser. Open Asikon over HTTPS in a supported browser.'
   };
   const message=microphoneMessages[error?.name]||error?.message||'The voice call could not start. Please try again.';
   await this.end(message);
   if(message!==error?.message){const friendly=new Error(message);friendly.name=error?.name||'Error';friendly.cause=error;throw friendly;}
   throw error;
  }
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
  if(!this.audio)throw Error('Call audio is not ready yet.');
  await this.audio.play();
  this.onAudioReady();
  return true;
 }
 async end(message='Voice check-in ended. Review your summary.') {
  window.AsikonAndroid?.voiceEnded();
  ++this.generation;clearInterval(this.timer);this.timer=null;clearTimeout(this.connectionRecoveryTimer);this.connectionRecoveryTimer=null;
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
