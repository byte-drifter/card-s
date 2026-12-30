// Synthesized tactile card & table sounds via Web Audio API (zero external audio files)

import { store } from './store.js';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = store.get('fft_muted') === '1';
    this.minimized = false;
  }

  // Free4Talk requires all audio to stop while the app is minimized.
  setMinimized(on) {
    this.minimized = on;
    if (!this.ctx) return;
    (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  _ensureCtx() {
    if (this.muted || this.minimized) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    store.set('fft_muted', this.muted ? '1' : '0');
    return this.muted;
  }

  _noiseBurst(ctx, duration, freq, gainLevel) {
    const sampleRate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainLevel, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  _tone(ctx, freq, startOffset, duration, type = 'sine', peak = 0.08) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const t = ctx.currentTime + startOffset;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  play(sound) {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    switch (sound) {
      case 'card':
        this._noiseBurst(ctx, 0.085, 1900, 0.18);
        this._tone(ctx, 210, 0, 0.055, 'triangle', 0.045);
        break;
      case 'deal':
        for (let i = 0; i < 4; i++) {
          setTimeout(() => {
            if (!this.muted && !this.minimized && this.ctx) this._noiseBurst(this.ctx, 0.06, 2200 + i * 220, 0.11);
          }, i * 55);
        }
        break;
      case 'bid':
        this._tone(ctx, 520, 0, 0.12, 'triangle', 0.065);
        this._tone(ctx, 680, 0.06, 0.14, 'sine', 0.045);
        break;
      case 'trick':
        this._noiseBurst(ctx, 0.11, 1400, 0.16);
        this._tone(ctx, 392, 0.04, 0.14, 'triangle', 0.055);
        this._tone(ctx, 523, 0.12, 0.22, 'sine', 0.055);
        break;
      case 'trump':
        this._tone(ctx, 440, 0, 0.18, 'triangle', 0.075);
        this._tone(ctx, 554.37, 0.08, 0.22, 'triangle', 0.075);
        this._tone(ctx, 659.25, 0.16, 0.36, 'sine', 0.085);
        break;
      case 'pair':
      case 'double':
        this._tone(ctx, 587.33, 0, 0.15, 'triangle', 0.08);
        this._tone(ctx, 880, 0.09, 0.28, 'sine', 0.08);
        break;
      case 'round':
        [523.25, 659.25, 783.99].forEach((f, idx) => this._tone(ctx, f, idx * 0.09, 0.3, 'triangle', 0.065));
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => this._tone(ctx, f, idx * 0.1, 0.45, 'triangle', 0.08));
        break;
      case 'chat':
        this._tone(ctx, 740, 0, 0.08, 'sine', 0.025);
        break;
      default:
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
