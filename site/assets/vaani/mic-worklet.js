// Microphone downsampler for voice guide calls (16 kHz PCM). A file of this site, so the page policy can allow it as its own.
class Down extends AudioWorkletProcessor {
        constructor() { super(); this.buf = []; this.ratio = sampleRate / 16000; this.pos = 0; }
        process(inputs) {
          const ch = inputs[0][0]; if (!ch) return true;
          let level = 0;
          for (; this.pos < ch.length; this.pos += this.ratio) { const s = ch[Math.floor(this.pos)]; level = Math.max(level, Math.abs(s)); this.buf.push(s); }
          this.pos -= ch.length;
          if (this.buf.length >= 320) {
            const out = new Int16Array(this.buf.length);
            for (let i = 0; i < this.buf.length; i++) out[i] = Math.max(-1, Math.min(1, this.buf[i])) * 0x7fff;
            this.port.postMessage({ pcm: out.buffer, level }, [out.buffer]); this.buf = [];
          }
          return true;
        }
      }
      registerProcessor('down', Down);
