// NEON RUSH — audio.js
// All sound is synthesized with WebAudio: no audio files, no network.
// A continuous engine voice whose pitch follows the speed, a tiny synth
// SFX kit (coin, near-miss whoosh, crash, crate, jingles) and a slow
// synthwave bass pulse under play.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.bassTimer = null;
    this.bassStep = 0;
    this.engine = null;
  }

  // Must be called from a user gesture at least once; afterwards the
  // context stays alive and every SFX just plays.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  // One oscillator blip: frequency slides from `from` to `to`.
  blip({ from = 440, to = 220, seconds = 0.12, type = 'square', volume = 0.2, delay = 0 }) {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, from), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  // Filtered noise burst; `sweepTo` bends the filter for a whoosh.
  noise({ seconds = 0.3, volume = 0.3, cutoff = 1200, sweepTo = 0 }) {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = sweepTo ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + seconds);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(t0);
  }

  // The engine: two detuned oscillators through a lowpass, started and
  // stopped with the run; setEngine bends the pitch with the speed.
  startEngine() {
    if (!this.ctx || this.engine) return;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.045;
    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    oscA.start();
    oscB.start();
    this.engine = { oscA, oscB, filter, gain };
  }

  setEngine(speedNorm, boosting) {
    if (!this.engine || !this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedNorm * 115 + (boosting ? 14 : 0);
    this.engine.oscA.frequency.setTargetAtTime(freq, t, 0.08);
    this.engine.oscB.frequency.setTargetAtTime(freq * 0.5 + 3, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(360 + speedNorm * 700, t, 0.1);
  }

  stopEngine() {
    if (!this.engine) return;
    try {
      this.engine.oscA.stop();
      this.engine.oscB.stop();
    } catch { /* already stopped */ }
    this.engine = null;
  }

  coin(chain) {
    // The pickup note climbs with the chain: the risk-reward is audible.
    const base = 620 + Math.min(chain, 8) * 60;
    this.blip({ from: base, to: base * 1.5, seconds: 0.09, type: 'sine', volume: 0.16 });
  }

  nearMiss() {
    this.noise({ seconds: 0.22, volume: 0.20, cutoff: 500, sweepTo: 2600 });
  }

  overtake() {
    this.blip({ from: 340, to: 520, seconds: 0.08, type: 'triangle', volume: 0.10 });
  }

  crash() {
    this.noise({ seconds: 0.45, volume: 0.38, cutoff: 800 });
    this.blip({ from: 200, to: 34, seconds: 0.4, type: 'sawtooth', volume: 0.24 });
  }

  crateDrop() {
    this.blip({ from: 180, to: 70, seconds: 0.14, type: 'square', volume: 0.07 });
  }

  crateSmash() {
    this.noise({ seconds: 0.25, volume: 0.26, cutoff: 1500 });
    this.blip({ from: 300, to: 60, seconds: 0.2, type: 'square', volume: 0.14 });
  }

  stageClear() {
    this.blip({ from: 523, to: 523, seconds: 0.09, type: 'triangle', volume: 0.16 });
    this.blip({ from: 659, to: 659, seconds: 0.09, type: 'triangle', volume: 0.16, delay: 0.09 });
    this.blip({ from: 784, to: 784, seconds: 0.16, type: 'triangle', volume: 0.18, delay: 0.18 });
  }

  duelAlarm() {
    this.blip({ from: 110, to: 220, seconds: 0.5, type: 'sawtooth', volume: 0.18 });
    this.blip({ from: 110, to: 220, seconds: 0.5, type: 'sawtooth', volume: 0.18, delay: 0.55 });
  }

  duelWin() {
    this.blip({ from: 392, to: 392, seconds: 0.1, type: 'triangle', volume: 0.16 });
    this.blip({ from: 523, to: 523, seconds: 0.1, type: 'triangle', volume: 0.16, delay: 0.1 });
    this.blip({ from: 659, to: 659, seconds: 0.1, type: 'triangle', volume: 0.16, delay: 0.2 });
    this.blip({ from: 1046, to: 1046, seconds: 0.24, type: 'triangle', volume: 0.18, delay: 0.3 });
  }

  gameOver() {
    this.blip({ from: 392, to: 392, seconds: 0.18, type: 'triangle', volume: 0.18 });
    this.blip({ from: 311, to: 311, seconds: 0.18, type: 'triangle', volume: 0.18, delay: 0.2 });
    this.blip({ from: 233, to: 160, seconds: 0.5, type: 'triangle', volume: 0.2, delay: 0.4 });
  }

  // A slow minor-key bass pulse. Scheduled with a plain timer so it
  // keeps time even while the game is paused.
  startBassLoop() {
    if (!this.ctx || this.bassTimer !== null) return;
    const notes = [55, 55, 65.41, 49, 55, 55, 82.41, 73.42];
    this.bassStep = 0;
    this.bassTimer = window.setInterval(() => {
      if (this.muted) return;
      const freq = notes[this.bassStep % notes.length];
      this.bassStep += 1;
      this.blip({ from: freq, to: freq, seconds: 0.42, type: 'triangle', volume: 0.13 });
    }, 300);
  }

  stopBassLoop() {
    if (this.bassTimer !== null) {
      window.clearInterval(this.bassTimer);
      this.bassTimer = null;
    }
  }
}
