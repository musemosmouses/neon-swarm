// NEON SWARM — all sound is synthesized live with WebAudio: no audio files, no network.
// Short blips and noise bursts for shots, hits and pickups, plus a quiet bass pulse loop.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  // Call from a user gesture (click / key). Safe to call repeatedly; no-ops when
  // the browser blocks audio (headless screenshots) instead of throwing.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(muted ? 0 : 0.5, this.ctx.currentTime);
    }
  }

  // One oscillator blip, optionally sliding down in pitch.
  blip(freq, dur, type, vol, slideTo) {
    if (!this.ctx || !this.master) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Audio must never break the game loop.
    }
  }

  // Filtered white-noise burst, for explosions and impacts.
  noise(dur, vol, filterFreq) {
    if (!this.ctx || !this.master) return;
    try {
      const t = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t);
    } catch {
      // Audio must never break the game loop.
    }
  }

  shoot() {
    this.blip(720, 0.07, 'square', 0.10, 340);
  }

  enemyShoot() {
    this.blip(220, 0.1, 'sawtooth', 0.07, 140);
  }

  explode(big) {
    this.noise(big ? 0.5 : 0.28, big ? 0.5 : 0.3, big ? 900 : 1400);
    this.blip(big ? 160 : 220, 0.3, 'sine', 0.25, 40);
  }

  shard() {
    this.blip(1180, 0.09, 'sine', 0.12, 1760);
  }

  powerup() {
    this.blip(523, 0.1, 'triangle', 0.18);
    setTimeout(() => this.blip(659, 0.1, 'triangle', 0.18), 90);
    setTimeout(() => this.blip(784, 0.16, 'triangle', 0.2), 180);
  }

  hurt() {
    this.blip(320, 0.35, 'sawtooth', 0.3, 60);
    this.noise(0.25, 0.3, 700);
  }

  waveHorn() {
    this.blip(392, 0.12, 'triangle', 0.2);
    setTimeout(() => this.blip(523, 0.12, 'triangle', 0.2), 110);
    setTimeout(() => this.blip(659, 0.22, 'triangle', 0.22), 220);
  }

  gameOver() {
    const notes = [392, 330, 262, 196];
    notes.forEach((f, i) => setTimeout(() => this.blip(f, 0.3, 'triangle', 0.22), i * 170));
  }

  click() {
    this.blip(880, 0.05, 'sine', 0.12);
  }

  // Quiet bass pulse: an 8-step loop, one note per 240 ms, scheduled on a timer.
  // Cosmetic only — it never touches game state or the seeded RNG.
  startMusic() {
    this.ensure();
    if (!this.ctx || this.musicTimer) return;
    const bass = [55, 0, 65.41, 0, 55, 0, 49, 58.27];
    this.musicStep = 0;
    this.musicTimer = setInterval(() => {
      if (this.muted) return;
      const f = bass[this.musicStep % bass.length];
      this.musicStep++;
      if (f) this.blip(f, 0.22, 'triangle', 0.09);
    }, 240);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

