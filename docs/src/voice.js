// Legacy WebRTC/OpenAI Realtime voice is intentionally disabled.
// Study calls use device/browser speech and the authenticated Workers AI text tutor.
export class VoiceCheckin {
  constructor({onState=()=>{},onDraft=()=>{}}={}) {
    this.onState=onState;this.onDraft=onDraft;this.state="idle";
    this.elapsedSeconds=0;this.speakerEnabled=true;this.sessionId=null;
  }
  async start() {
    this.state="ended";
    this.onState("ended","Paid real-time voice is disabled. Use the free Asikon study call.");
    throw new Error("Paid real-time voice is disabled. Use the free Asikon study call.");
  }
  async end(message="Voice session ended.") {
    this.state="ended";this.onState("ended",message);
    return true;
  }
  requestSummary() {}
  setSpeakerEnabled(enabled) { this.speakerEnabled=Boolean(enabled);return this.speakerEnabled; }
  mute() { return false; }
  async save() { throw new Error("Use the free study-call summary review to save your progress."); }
}
