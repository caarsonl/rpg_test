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

  _tone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.14, delay = 0) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  playSwing(comboStep) {
    this._tone(comboStep === 1 ? 340 : 280, 95, 0.14, 'sawtooth', 0.08);
  }

  playRangedShot() {
    this._tone(780, 220, 0.16, 'triangle', 0.11);
  }

  playHit(isCrit = false) {
    this._tone(isCrit ? 240 : 160, 48, isCrit ? 0.16 : 0.12, 'square', isCrit ? 0.19 : 0.15);
  }

  playDodge() {
    this._tone(220, 460, 0.13, 'sine', 0.09);
  }

  playEnemyWarn() {
    this._tone(420, 680, 0.22, 'sawtooth', 0.09);
  }

  playBossSlam() {
    this._tone(110, 32, 0.42, 'sawtooth', 0.22);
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

  playHeal() {
    this._tone(520, 780, 0.14, 'sine', 0.1, 0);
    this._tone(780, 1040, 0.18, 'sine', 0.1, 0.1);
  }

  playCraft() {
    this._tone(360, 540, 0.12, 'triangle', 0.12, 0);
    this._tone(640, 960, 0.18, 'triangle', 0.12, 0.09);
  }

  playCoin() {
    this._tone(920, 1320, 0.1, 'sine', 0.09, 0);
    this._tone(1320, 1680, 0.12, 'sine', 0.08, 0.07);
  }

  playLevelUp() {
    this._tone(440, 440, 0.12, 'triangle', 0.14, 0);
    this._tone(554, 554, 0.12, 'triangle', 0.14, 0.11);
    this._tone(659, 659, 0.14, 'triangle', 0.14, 0.22);
    this._tone(880, 880, 0.32, 'triangle', 0.16, 0.34);
  }

  playNpcGreet() {
    this._tone(540, 660, 0.09, 'sine', 0.07);
  }

  playGeigerClick() {
    this._tone(1800, 900, 0.018, 'square', 0.035);
  }
}
