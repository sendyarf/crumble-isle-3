// All sound is synthesized with WebAudio here. No audio files, no network.

export class Synth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.rumbleGain = null;
    this.rumbleSource = null;
    this.lastMineAt = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    this.ctx = new AudioContextClass();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.makeNoiseBuffer();
    this.startRumble();
    return this.ctx;
  }

  makeNoiseBuffer() {
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.05);
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  startRumble() {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    filter.Q.value = 0.6;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
    this.rumbleGain = gain;
    this.rumbleSource = source;
  }

  setRumble(level) {
    if (!this.ctx || !this.rumbleGain) return;
    const target = Math.max(0, Math.min(0.55, level));
    this.rumbleGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.18);
  }

  tone(frequency, duration, options = {}) {
    if (!this.ensure()) return;
    const { type = 'square', volume = 0.18, slideTo = null, delay = 0, attack = 0.005 } = options;
    const ctx = this.ctx;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noiseBurst(duration, options = {}) {
    if (!this.ensure()) return;
    const { volume = 0.25, frequency = 900, type = 'lowpass', delay = 0 } = options;
    const ctx = this.ctx;
    const now = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(frequency, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, frequency * 0.35), now + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  mineTick(hard = false) {
    const now = performance.now();
    if (now - this.lastMineAt < 110) return;
    this.lastMineAt = now;
    this.tone(hard ? 190 : 260, 0.05, { type: 'square', volume: 0.035, slideTo: hard ? 150 : 210 });
    this.noiseBurst(0.035, { volume: 0.05, frequency: 2200, type: 'highpass' });
  }

  breakCrunch() {
    this.noiseBurst(0.22, { volume: 0.28, frequency: 1400 });
    this.tone(140, 0.16, { type: 'sawtooth', volume: 0.1, slideTo: 60 });
  }

  placeClick() {
    this.tone(520, 0.07, { type: 'triangle', volume: 0.12, slideTo: 660 });
    this.noiseBurst(0.04, { volume: 0.05, frequency: 1800, type: 'highpass' });
  }

  crumbleBreak(x, y, z, camera) {
    if (camera) {
      const distance = Math.hypot(camera.x - x, camera.y - y, camera.z - z);
      if (distance > 26) return;
    }
    this.noiseBurst(0.5, { volume: 0.16, frequency: 500 });
    this.tone(90, 0.4, { type: 'sawtooth', volume: 0.05, slideTo: 40 });
  }

  shardChime(index) {
    const base = 620 + index * 55;
    this.tone(base, 0.35, { type: 'sine', volume: 0.18 });
    this.tone(base * 1.5, 0.5, { type: 'sine', volume: 0.12, delay: 0.06 });
    this.tone(base * 2, 0.6, { type: 'triangle', volume: 0.07, delay: 0.12 });
  }

  anchorPulse() {
    this.tone(220, 0.5, { type: 'sine', volume: 0.2, slideTo: 660 });
    this.tone(440, 0.6, { type: 'triangle', volume: 0.12, slideTo: 880, delay: 0.05 });
    this.noiseBurst(0.3, { volume: 0.08, frequency: 1200, type: 'highpass' });
  }

  fallWhoosh() {
    this.noiseBurst(0.65, { volume: 0.2, frequency: 900, type: 'bandpass' });
    this.tone(320, 0.55, { type: 'sine', volume: 0.09, slideTo: 70 });
  }

  respawnGlitch() {
    this.tone(140, 0.3, { type: 'sawtooth', volume: 0.1, slideTo: 900 });
    this.noiseBurst(0.25, { volume: 0.12, frequency: 3000, type: 'highpass' });
  }

  winSting() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((note, i) => {
      this.tone(note, 0.55, { type: 'triangle', volume: 0.13, delay: i * 0.11 });
      this.tone(note / 2, 0.7, { type: 'sine', volume: 0.09, delay: i * 0.11 });
    });
    this.tone(1568, 0.9, { type: 'sine', volume: 0.08, delay: 0.5 });
  }

  loseSting() {
    const notes = [392, 349.23, 293.66, 220];
    notes.forEach((note, i) => {
      this.tone(note, 0.5, { type: 'sawtooth', volume: 0.09, delay: i * 0.16 });
    });
    this.noiseBurst(1.2, { volume: 0.12, frequency: 260 });
  }
}
