// audio.js — ORBITAL procedural WebAudio: no audio files.
// Master bus: high-pass 35 Hz -> compressor -> destination.
// One shared 2 s white-noise buffer. Pitch jitter +-10% on repeated SFX.
// AudioContext is created on the first user gesture (browser autoplay rule).
// Mute persists in localStorage.

const MUTE_KEY = 'orbital-muted';

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bus = null;
    this.noiseBuf = null;
    this.ambientNodes = null;
    // localStorage access itself can throw (blocked storage); never let
    // the mute read break startup.
    let muted = false;
    try {
      muted = typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
    } catch { /* ignore — stay unmuted */ }
    this.muted = muted;
    this.starCombo = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      // Bus: sources -> bus -> high-pass 35 Hz -> compressor -> master -> out.
      this.bus = this.ctx.createGain();
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 35;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.bus.connect(hp);
      hp.connect(comp);
      comp.connect(this.master);
      this.master.connect(this.ctx.destination);
      // shared noise buffer (2 s white noise)
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.startAmbient();
      return true;
    } catch {
      return false;
    }
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* ignore */ }
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  }

  isMuted() { return this.muted; }

  jitter(base) { return base * (0.9 + Math.random() * 0.2); }

  blip({ type = 'sine', f0 = 440, f1 = null, dur = 0.15, gain = 0.25, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(this.jitter(f0), t0);
    if (f1 !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(this.bus);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.3, gain = 0.3, fType = 'lowpass', f0 = 1200, f1 = null, q = 1, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const flt = this.ctx.createBiquadFilter();
    flt.type = fType;
    flt.frequency.setValueAtTime(f0, t0);
    if (f1 !== null) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    flt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.bus);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  startAmbient() {
    if (!this.ctx || this.ambientNodes) return;
    // soft pad: two detuned sines, very low gain
    const g = this.ctx.createGain();
    g.gain.value = 0.035;
    const o1 = this.ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = 110;
    const o2 = this.ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = 110 * 1.005;
    const o3 = this.ctx.createOscillator();
    o3.type = 'sine';
    o3.frequency.value = 164.81;
    o1.connect(g);
    o2.connect(g);
    o3.connect(g);
    g.connect(this.bus);
    o1.start();
    o2.start();
    o3.start();
    this.ambientNodes = { g, o1, o2, o3 };
  }

  // --- SFX (all guarded: no ctx / muted = silent no-op) ---
  launch() {
    if (!this.ensure()) return;
    this.noise({ dur: 0.35, gain: 0.35, fType: 'bandpass', f0: 900, f1: 2400, q: 1.2 });
    this.blip({ type: 'sine', f0: 320, f1: 90, dur: 0.3, gain: 0.22 });
  }

  collect() {
    if (!this.ensure()) return;
    this.starCombo = Math.min(this.starCombo + 1, 6);
    const base = 660 * Math.pow(1.122, this.starCombo - 1);
    this.blip({ type: 'sine', f0: base, dur: 0.22, gain: 0.3 });
    this.blip({ type: 'sine', f0: base * 2, dur: 0.12, gain: 0.12, when: 0.02 });
  }

  resetCombo() { this.starCombo = 0; }

  crash() {
    if (!this.ensure()) return;
    this.noise({ dur: 0.5, gain: 0.5, fType: 'lowpass', f0: 900, f1: 120 });
    this.blip({ type: 'sine', f0: 140, f1: 40, dur: 0.45, gain: 0.5 });
  }

  win() {
    if (!this.ensure()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.blip({ type: 'triangle', f0: f, dur: 0.35, gain: 0.25, when: i * 0.09 }));
  }

  click() {
    if (!this.ensure()) return;
    this.blip({ type: 'square', f0: 1200, dur: 0.05, gain: 0.08 });
  }

  portal() {
    if (!this.ensure()) return;
    this.blip({ type: 'sine', f0: 300, f1: 1400, dur: 0.25, gain: 0.2 });
  }

  pulse() {
    if (!this.ensure()) return;
    this.blip({ type: 'sawtooth', f0: 900, f1: 180, dur: 0.18, gain: 0.18 });
    this.noise({ dur: 0.15, gain: 0.15, fType: 'highpass', f0: 2000 });
  }

  denied() {
    if (!this.ensure()) return;
    this.blip({ type: 'square', f0: 180, dur: 0.12, gain: 0.12 });
  }
}

export const audio = new AudioEngine();
