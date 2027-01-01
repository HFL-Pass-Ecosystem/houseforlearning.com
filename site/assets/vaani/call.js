// Browser call client of the voice guide. Works two ways:
//  - browser speech: the browser transcribes (Web Speech API) and speaks (speechSynthesis).
//  - service speech: 16 kHz PCM16 microphone audio goes to the voice service and audio comes back to play.
// Half-duplex by default: the microphone is ignored while the agent speaks, so it cannot answer its own
// voice from the speakers. Pass bargeIn: true only for headset use.
const TAIL_MS = 700, ECHO_WINDOW_MS = 4000, END_SILENCE_MS = 1500; // a short pause is not the end of a turn
const words = (t) => (t.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []);

export function isEcho(heard, spoken) {
  const h = words(heard), pool = new Set(words(spoken));
  return h.length >= 3 && h.filter((w) => pool.has(w)).length / h.length >= 0.75;
}

export function isNoise(text, confidence) {
  const w = words(text);
  if (w.every((x) => /^(h+m+|m+|mh+m+|u+h+|u+m+|a+h+|e+r+|huh|beep|bleep)$/i.test(x))) return true; // includes "mm-hm"
  return confidence > 0 && confidence < 0.45;
}

// The most human-sounding voice the device has: neural and online voices first, old desktop voices last.
export function pickVoice(voices, lang, want) {
  const base = (lang || 'en').slice(0, 2).toLowerCase();
  const score = (v) => {
    const l = v.lang.replace('_', '-');
    let s = l === lang ? 30 : l === 'en-GB' && lang === 'en-IN' ? 10 : 0;
    if (/natural|neural/i.test(v.name)) s += 60;
    if (/premium|enhanced|siri/i.test(v.name)) s += 40;
    if (/google/i.test(v.name)) s += 30;
    if (/online/i.test(v.name) || v.localService === false) s += 10;
    if (/desktop|espeak|compact/i.test(v.name)) s -= 40;
    return s;
  };
  return voices.find((v) => want && v.name === want) ||
         voices.filter((v) => v.lang.toLowerCase().startsWith(base)).sort((a, b) => score(b) - score(a))[0] || null;
}

// Chrome's online voices fall silent part-way through a long utterance, so speak a sentence at a time.
export function sentences(text, max = 160) {
  const out = [];
  for (let s of text.match(/[^.!?\u0964\u061f\u3002]+(?:[.!?\u0964\u061f\u3002]+|$)\s*/g) || [text]) {
    while (s.length > max) {
      let cut = Math.max(s.lastIndexOf(', ', max), s.lastIndexOf('; ', max)) + 1;
      if (cut < 40) cut = s.lastIndexOf(' ', max);
      if (cut < 1) cut = max;
      out.push(s.slice(0, cut).trim()); s = s.slice(cut);
    }
    s = s.trim();
    if (!s) continue;
    if (out.length && out[out.length - 1].length + s.length < max) out[out.length - 1] += ' ' + s;  // short ones stay together
    else out.push(s);
  }
  return out;
}

export class VaaniCall {
  constructor({ agentId, key, onEvent, onLevel, server, lang, bargeIn, worklet }) {
    this.bargeIn = !!bargeIn; this.pending = 0; this.deafUntil = 0; this.said = ''; this.last = { text: '', at: 0 }; this.closed = false; this.held = []; this.holdTimer = null; this.endSilenceMs = END_SILENCE_MS;
    this.chosenLang = lang || '';
    this.server = server || location.origin; this.worklet = worklet || new URL('/static/mic-worklet.js', this.server).href; this.agentId = agentId; this.key = key; this.onEvent = onEvent || (() => {}); this.onLevel = onLevel || (() => {});
    this.speaking = false; this.queue = []; this.sources = []; this.playAt = 0;
  }

  async start() {
    const u = new URL(this.server), proto = u.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${proto}://${u.host}/ws/call/${this.agentId}?key=${encodeURIComponent(this.key || '')}`);
    this.ws.binaryType = 'arraybuffer';
    this.ctx = new AudioContext();
    this.ws.onmessage = (m) => (typeof m.data === 'string' ? this.handle(JSON.parse(m.data)) : this.playPcm(m.data));
    this.ws.onclose = () => { this.cleanup(); this.onEvent({ type: 'closed' }); };
  }

  async handle(ev) {
    if (this.dead) return;
    this.onEvent(ev);
    if (ev.type === 'call_started') {
      this.clientTts = ev.client_tts; this.voice = ev.voice; this.lang = this.chosenLang || ev.language || 'en-IN';
      if (ev.client_stt) this.startRecognition(); else await this.startMic();
    } else if (ev.type === 'speak') this.say(ev.text);
    else if (ev.type === 'clear' || ev.type === 'interrupted') this.stopAudio();
    else if (ev.type === 'hangup' || ev.type === 'call_ended') setTimeout(() => this.hangup(), 1500);
  }

  // ---------------------------------------------------------------- browser speech
  startRecognition() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { this.onEvent({ type: 'error', error: 'This browser has no speech recognition. Use Chrome or Edge, or type below.' }); return; }
    const rec = new SR(); this.rec = rec;
    rec.lang = this.lang; rec.continuous = true; rec.interimResults = true;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i], text = r[0].transcript.trim();
        if (text) this.heard(text, r.isFinal, r[0].confidence);
      }
    };
    rec.onend = () => { if (this.canListen()) this.listen(); };
    this.listen();
  }

  canListen() { return !this.closed && this.ws && this.ws.readyState === 1 && (this.bargeIn || !this.deaf()); }
  deaf() { return this.speaking || Date.now() < this.deafUntil; }
  listen() { if (this.rec) try { this.rec.start(); } catch (_) {} }

  heard(text, isFinal, confidence) {
    if (!this.bargeIn && this.deaf()) return;
    const echo = (this.speaking || Date.now() < this.deafUntil + ECHO_WINDOW_MS) && isEcho(text, this.said);
    if (echo) return;
    // headset mode only: the caller talks over the agent
    if (this.speaking && words(text).length >= 3) { this.stopAudio(); this.send({ type: 'barge_in' }); }
    if (!isFinal) { this.onEvent({ type: 'transcript', role: 'user', text, final: false }); if (this.held.length) this.wait(); return; }
    if (isNoise(text, confidence)) return;
    if (text === this.last.text && Date.now() - this.last.at < 4000) return; // same sentence delivered twice
    this.last = { text, at: Date.now() };
    this.held.push(text);
    this.wait();
  }

  wait() { clearTimeout(this.holdTimer); this.holdTimer = setTimeout(() => this.done(), this.endSilenceMs); }

  // the caller has finished: after a real pause, or at once when they tap the box
  done() {
    clearTimeout(this.holdTimer);
    if (!this.held.length) return;
    const text = this.held.join(' '); this.held = [];
    this.send({ type: 'text', text });
  }

  say(text) { sentences(text).forEach((part) => this.utter(part)); }

  utter(text) {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = this.lang; u.rate = (this.voice && this.voice.speed) || 1;
    const want = this.voice && this.voice.voice_id;
    this.said = (this.said + ' ' + text).slice(-1200);
    this.pending++; this.speaking = true;
    if (!this.bargeIn && this.rec) try { this.rec.abort(); } catch (_) {}
    let done = false, timer = null;
    const finish = () => {
      if (done) return;
      done = true; clearTimeout(timer);
      if (this.pending > 0 && --this.pending === 0) this.quiet();
    };
    u.onend = finish; u.onerror = finish;
    // some browsers never report the end of a long sentence: do not stay deaf for ever
    timer = setTimeout(finish, 6000 + (text.length * 120) / (u.rate || 1) + this.pending * 8000);
    const speak = () => {
      if (this.closed) return finish();
      u.voice = pickVoice(speechSynthesis.getVoices(), this.lang, want);
      speechSynthesis.speak(u);
    };
    // Chrome loads its better voices a moment after the page: speaking too early gets the robotic default
    if (speechSynthesis.getVoices().length || !speechSynthesis.addEventListener) return speak();
    let went = false;
    const go = () => { if (!went) { went = true; speak(); } };
    speechSynthesis.addEventListener('voiceschanged', go, { once: true });
    setTimeout(go, 1200);
  }

  quiet() {
    this.speaking = false; this.deafUntil = Date.now() + TAIL_MS;
    setTimeout(() => { if (!this.bargeIn && this.canListen()) this.listen(); }, TAIL_MS + 20);
  }

  interrupt() { if (this.speaking) { this.stopAudio(); this.send({ type: 'barge_in' }); } }

  // ---------------------------------------------------------------- provider speech
  async startMic() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (this.dead) { this.stream.getTracks().forEach((t) => t.stop()); return; }   // closed while permission was asked
    await this.ctx.audioWorklet.addModule(this.worklet);   // the site's own copy when the page gives one
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, 'down');
    this.node.port.onmessage = (m) => { this.onLevel(m.data.level); if (this.ws.readyState === 1) this.ws.send(!this.bargeIn && this.deaf() ? new ArrayBuffer(m.data.pcm.byteLength) : m.data.pcm); };
    this.src.connect(this.node);
  }

  playPcm(buf) {
    const pcm = new Int16Array(buf), f = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) f[i] = pcm[i] / 0x8000;
    const b = this.ctx.createBuffer(1, f.length, 16000); b.copyToChannel(f, 0);
    const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination);
    this.playAt = Math.max(this.playAt, this.ctx.currentTime + 0.05);
    s.start(this.playAt); this.playAt += b.duration; this.speaking = true;
    s.onended = () => { this.sources = this.sources.filter((x) => x !== s); if (!this.sources.length && this.speaking) this.quiet(); };
    this.sources.push(s);
  }

  stopAudio() {
    speechSynthesis.cancel();
    this.sources.forEach((s) => { try { s.stop(); } catch (_) {} });
    this.sources = []; this.playAt = 0; this.pending = 0;
    if (this.speaking) this.quiet();
  }

  // ---------------------------------------------------------------- controls
  send(obj) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }
  type(text) { this.send({ type: 'text', text }); }
  hangup() { this.dead = true; this.send({ type: 'hangup' }); try { this.ws.close(); } catch (_) {} this.cleanup(); }
  cleanup() {
    this.closed = true; clearTimeout(this.holdTimer); this.held = [];
    this.stopAudio();
    if (this.rec) { this.rec.onend = null; try { this.rec.stop(); } catch (_) {} }
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.close();
  }
}
