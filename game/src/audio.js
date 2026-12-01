// NOVA SALVAGE — audio.js
// All sound is synthesized with WebAudio: no audio files, no network.
// A tiny synth SFX kit plus a low bass loop that pulses under play.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.bassTimer = null;
    this.bassStep = 0;
  }

  // Must be called from a user gesture at least once; afterwards the context
  // stays alive and every SFX just plays.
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

  // One oscillator blip: frequency slides from `from` to `to` over `seconds`.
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

  // Filtered noise burst for explosions.
  noise({ seconds = 0.3, volume = 0.3, cutoff = 1200 }) {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(t0);
  }

  shoot() {
    this.blip({ from: 880, to: 320, seconds: 0.07, type: 'square', volume: 0.08 });
  }

  enemyDie() {
    this.noise({ seconds: 0.22, volume: 0.22, cutoff: 1600 });
    this.blip({ from: 220, to: 40, seconds: 0.2, type: 'sawtooth', volume: 0.14 });
  }

  bigExplosion() {
    this.noise({ seconds: 0.55, volume: 0.38, cutoff: 900 });
    this.blip({ from: 160, to: 28, seconds: 0.45, type: 'sawtooth', volume: 0.22 });
  }

  pickup(chain) {
    // The pickup note climbs with the chain: the risk-reward is audible.
    const base = 520 + Math.min(chain, 8) * 55;
    this.blip({ from: base, to: base * 1.5, seconds: 0.1, type: 'sine', volume: 0.18 });
  }

  graze() {
    this.blip({ from: 1400, to: 1900, seconds: 0.06, type: 'sine', volume: 0.1 });
  }

  hit() {
    this.noise({ seconds: 0.4, volume: 0.35, cutoff: 700 });
    this.blip({ from: 320, to: 50, seconds: 0.35, type: 'sawtooth', volume: 0.25 });
  }

  waveClear() {
    this.blip({ from: 523, to: 523, seconds: 0.09, type: 'triangle', volume: 0.16 });
    this.blip({ from: 659, to: 659, seconds: 0.09, type: 'triangle', volume: 0.16, delay: 0.09 });
    this.blip({ from: 784, to: 784, seconds: 0.16, type: 'triangle', volume: 0.18, delay: 0.18 });
  }

  bossAlarm() {
    this.blip({ from: 110, to: 220, seconds: 0.5, type: 'sawtooth', volume: 0.2 });
    this.blip({ from: 110, to: 220, seconds: 0.5, type: 'sawtooth', volume: 0.2, delay: 0.55 });
  }

  gameOver() {
    this.blip({ from: 392, to: 392, seconds: 0.18, type: 'triangle', volume: 0.18 });
    this.blip({ from: 311, to: 311, seconds: 0.18, type: 'triangle', volume: 0.18, delay: 0.2 });
    this.blip({ from: 233, to: 180, seconds: 0.5, type: 'triangle', volume: 0.2, delay: 0.4 });
  }

  // A slow minor-key bass pulse. Scheduled with a plain timer so it keeps
  // time even while the game is paused.
  startBassLoop() {
    if (!this.ctx || this.bassTimer !== null) return;
    const notes = [55, 55, 65.41, 49, 55, 55, 82.41, 73.42];
    this.bassStep = 0;
    this.bassTimer = window.setInterval(() => {
      if (this.muted) return;
      const freq = notes[this.bassStep % notes.length];
      this.bassStep += 1;
      this.blip({ from: freq, to: freq, seconds: 0.42, type: 'triangle', volume: 0.14 });
    }, 300);
  }

  stopBassLoop() {
    if (this.bassTimer !== null) {
      window.clearInterval(this.bassTimer);
      this.bassTimer = null;
    }
  }
}
