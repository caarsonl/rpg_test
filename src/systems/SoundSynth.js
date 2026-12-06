export class SoundSynth {
  constructor() {
    this.ctx = null;
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this._ensureContext();
  }

  _tone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.14) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSwing(comboStep) {
    this._tone(comboStep === 1 ? 340 : 280, 95, 0.14, 'sawtooth', 0.08);
  }

  playHit() {
    this._tone(160, 48, 0.12, 'square', 0.16);
  }

  playDodge() {
    this._tone(220, 460, 0.13, 'sine', 0.09);
  }

  playEnemyWarn() {
    this._tone(420, 680, 0.22, 'sawtooth', 0.09);
  }

  playPlayerHurt() {
    this._tone(140, 55, 0.22, 'sawtooth', 0.18);
  }

  playHarvestTick() {
    this._tone(520, 620, 0.05, 'sine', 0.04);
  }

  playHarvestDone() {
    this._tone(440, 880, 0.22, 'triangle', 0.12);
  }

  playSurge() {
    this._tone(90, 520, 0.35, 'sawtooth', 0.18);
  }

  playGeigerClick() {
    this._tone(1800, 900, 0.018, 'square', 0.035);
  }
}
