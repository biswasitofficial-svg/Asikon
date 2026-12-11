export class FreeVoiceCall {
  constructor({
    request, sendTurn, language = "en", onState = () => {}, onCaption = () => {},
    onLevel = () => {}, onTimer = () => {}, onSupportOfferAccepted = () => {}, mediaDevices,
    SpeechRecognitionClass, speechSynthesis, AudioContextClass,
    createUtterance, clock = () => Date.now(),
    setIntervalFn = setInterval, clearIntervalFn = clearInterval,
    setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout,
    requestFrame = globalThis.requestAnimationFrame?.bind(globalThis),
    cancelFrame = globalThis.cancelAnimationFrame?.bind(globalThis),
  }) {
    this.request = request;
    this.sendTurn = sendTurn;
    this.language = language === "bn" ? "bn-BD" : "en-US";
    this.onState = onState;
    this.onCaption = onCaption;
    this.onLevel = onLevel;
    this.onTimer = onTimer;
    this.onSupportOfferAccepted = onSupportOfferAccepted;
    this.supportOfferPending = false;
    this.mediaDevices = mediaDevices || (typeof navigator !== "undefined" ? navigator.mediaDevices : null);
    this.SpeechRecognitionClass = SpeechRecognitionClass || (typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null);
    this.speechSynthesis = speechSynthesis || (typeof window !== "undefined" ? window.speechSynthesis : null);
    this.AudioContextClass = AudioContextClass || (typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : null);
    this.createUtterance = createUtterance || (text => new SpeechSynthesisUtterance(text));
    this.clock = clock;
    this.setIntervalFn = setIntervalFn;
    this.clearIntervalFn = clearIntervalFn;
    this.setTimeoutFn = setTimeoutFn;
    this.clearTimeoutFn = clearTimeoutFn;
    this.requestFrame = requestFrame;
    this.cancelFrame = cancelFrame;
    this.state = "idle";
    this.muted = false;
    this.processing = false;
    this.stream = null;
    this.audioContext = null;
    this.analyser = null;
    this.recognition = null;
    this.sessionId = "";
    this.startedAt = 0;
    this.timerHandle = null;
    this.heartbeatHandle = null;
    this.frameHandle = null;
    this.restartHandle = null;
    this.stopped = false;
    this.serverSessionEnded = false;
  }

  setState(state, message = "") {
    this.state = state;
    this.onState(state, message);
  }

  async start(consent = false) {
    if (this.state === "listening" || this.state === "thinking" || this.state === "speaking") return true;
    if (!consent) {
      this.setState("idle", "Please accept the browser voice processing notice before starting.");
      return false;
    }
    if (!this.SpeechRecognitionClass || !this.speechSynthesis || !this.AudioContextClass ||
        !this.mediaDevices?.getUserMedia) {
      this.setState("unsupported", "Voice calling is not supported in this browser. You can continue with text chat.");
      return false;
    }
    this.stopped = false;
    this.serverSessionEnded = false;
    this.setState("requesting", "Allow microphone access to start your voice call.");
    try {
      this.stream = await this.mediaDevices.getUserMedia({ audio: true });
      this.audioContext = new this.AudioContextClass();
      const source = this.audioContext.createMediaStreamSource(this.stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);
      const result = await this.request("voice-session", { action: "start", consent: true });
      this.sessionId = result.session_id;
      if (!this.sessionId) throw new Error("The voice session could not be started.");
      this.startedAt = this.clock();
      this.timerHandle = this.setIntervalFn(() => this.onTimer(Math.max(0, Math.floor((this.clock() - this.startedAt) / 1000))), 1000);
      this.heartbeatHandle = this.setIntervalFn(() => this.heartbeat(), 15000);
      this.startMeter();
      this.createRecognition();
      this.startRecognition();
      this.setState("listening", "Listening. Speak naturally; your browser converts speech to text.");
      return true;
    } catch (error) {
      const message = this.permissionMessage(error);
      await this.cleanup(Boolean(this.sessionId));
      this.setState("error", message);
      throw new Error(message, { cause: error });
    }
  }

  permissionMessage(error) {
    const name = error?.name || "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError")
      return "Microphone permission was denied. Allow microphone access in your browser settings, then try again.";
    if (name === "NotFoundError" || name === "DevicesNotFoundError")
      return "No microphone was found. Connect or enable a microphone, then try again.";
    if (name === "NotReadableError" || name === "TrackStartError")
      return "The microphone is busy or unavailable. Close other apps using it, then try again.";
    return error?.message || "The voice call could not start. You can continue with text chat.";
  }

  createRecognition() {
    const recognition = new this.SpeechRecognitionClass();
    recognition.lang = this.language;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = event => {
      let finalText = "";
      let interimText = "";
      for (let i = event.resultIndex || 0; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result?.[0]?.transcript || "";
        if (result.isFinal) finalText += text;
        else interimText += text;
      }
      if (interimText) this.onCaption(interimText, "student", true);
      if (finalText.trim()) {
        this.processing = true;
        this.onCaption(finalText.trim(), "student", false);
        try { recognition.stop(); } catch {}
        this.handleTurn(finalText.trim()).catch(error => this.end(error.message));
      }
    };
    recognition.onerror = event => {
      if (this.stopped || this.muted || event.error === "aborted" || event.error === "no-speech") return;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        this.end("Speech recognition permission was denied. Allow microphone access or continue with text chat.");
      } else {
        this.end("Speech recognition paused. " + (event.error || "Please try again or use text chat."));
      }
    };
    recognition.onend = () => {
      if (!this.stopped && !this.muted && !this.processing && this.state !== "ended") this.scheduleRecognition();
    };
    this.recognition = recognition;
  }

  startRecognition() {
    if (this.stopped || this.muted || !this.recognition) return;
    try {
      this.recognition.start();
      if (this.state !== "thinking" && this.state !== "speaking") this.setState("listening", "Listening…");
    } catch (error) {
      if (error?.name !== "InvalidStateError") this.setState("error", this.permissionMessage(error));
    }
  }

  scheduleRecognition() {
    if (this.restartHandle) this.clearTimeoutFn(this.restartHandle);
    this.restartHandle = this.setTimeoutFn(() => {
      this.restartHandle = null;
      if (!this.stopped && !this.muted && !this.processing) this.startRecognition();
    }, 250);
  }

  async handleTurn(text) {
    if(this.supportOfferPending) {
      const answer=String(text||"").trim().toLowerCase();
      if(/^(?:(?:yes|yeah|yep|sure|okay|ok)(?:\\b|[,.! ]|$)|(?:হ্যাঁ|জি|ঠিক আছে)(?:[,.! ]|$))/i.test(answer)) {
        try { this.onSupportOfferAccepted(); } catch {}
      }
      this.supportOfferPending=false;
    }
    this.processing = true;
    this.setState("thinking", "Thinking…");
    try {
      const reply = await this.sendTurn(text, this.sessionId);
      if (this.stopped) return;
      let spoken = String(reply?.reply || reply || "").trim();
      if (!spoken) throw new Error("The tutor did not return a response. Please try again.");
      if (reply?.support_offer) { spoken += " Want a 10-minute revision?"; this.supportOfferPending=true; }
      this.onCaption(spoken, "assistant", false);
      this.setState("speaking", "Asikon is speaking…");
      this.processing = false;
      const utterance = this.createUtterance(spoken);
      utterance.lang = this.language;
      utterance.onend = () => {
        if (this.stopped) return;
        this.processing = false;
        if (!this.muted) {
          this.setState("listening", "Listening…");
          this.startRecognition();
        }
      };
      utterance.onerror = () => {
        if (this.stopped) return;
        this.processing = false;
        if (!this.muted) {
          this.setState("listening", "Listening…");
          this.startRecognition();
        }
      };
      this.speechSynthesis.cancel();
      this.speechSynthesis.speak(utterance);
    } catch (error) {
      this.processing = false;
      throw error;
    }
  }

  async heartbeat() {
    if (this.stopped || !this.sessionId) return;
    try {
      const result = await this.request("voice-session", { action: "heartbeat", session_id: this.sessionId });
      if (!result.active || result.remaining_seconds <= 0) {
        this.serverSessionEnded = true;
        await this.end("Your daily voice time is used up. You can continue in text chat.");
      }
    } catch (error) {
      await this.end(error?.message || "The voice connection ended. You can continue in text chat.");
    }
  }

  startMeter() {
    if (!this.analyser || !this.requestFrame) return;
    const data = new Uint8Array(this.analyser.fftSize);
    const tick = () => {
      if (this.stopped || !this.analyser) return;
      this.analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (const value of data) {
        const sample = (value - 128) / 128;
        sum += sample * sample;
      }
      this.onLevel(this.muted ? 0 : Math.min(1, Math.sqrt(sum / data.length) * 3.5));
      this.frameHandle = this.requestFrame(tick);
    };
    this.frameHandle = this.requestFrame(tick);
  }

  mute() {
    if (this.stopped) return this.muted;
    this.muted = !this.muted;
    for (const track of this.stream?.getAudioTracks?.() || []) track.enabled = !this.muted;
    if (this.muted) {
      this.processing = false;
      try { this.recognition?.abort?.(); } catch {}
      this.speechSynthesis?.cancel?.();
      this.setState("listening", "Microphone muted.");
    } else {
      this.setState("listening", "Microphone on. Listening…");
      this.createRecognition();
      this.startRecognition();
    }
    return this.muted;
  }

  async end(message = "Call ended.") {
    if (this.stopped) return;
    this.stopped = true;
    this.setState("ending", message);
    try { this.recognition?.abort?.(); } catch {}
    this.speechSynthesis?.cancel?.();
    await this.cleanup(true);
    this.setState("ended", message);
  }

  async cleanup(notifyServer) {
    this.stopped = true;
    for (const handle of [this.timerHandle, this.heartbeatHandle]) {
      if (handle) this.clearIntervalFn(handle);
    }
    if (this.restartHandle) this.clearTimeoutFn(this.restartHandle);
    this.timerHandle = this.heartbeatHandle = this.restartHandle = null;
    if (this.frameHandle && this.cancelFrame) this.cancelFrame(this.frameHandle);
    this.frameHandle = null;
    this.onLevel(0);
    if (notifyServer && this.sessionId && !this.serverSessionEnded) {
      try { await this.request("voice-session", { action: "end", session_id: this.sessionId }); } catch {}
    }
    for (const track of this.stream?.getTracks?.() || []) track.stop();
    this.stream = null;
    try { await this.audioContext?.close?.(); } catch {}
    this.audioContext = null;
    this.analyser = null;
    this.recognition = null;
    this.sessionId = "";
  }
}
