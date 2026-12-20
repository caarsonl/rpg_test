export class SoundSynth {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.volume = 0.7;
    this.muted = false;
    this.ambientStarted = false;
    this.ambientGain = null;
    this._loadAudioPrefs();
  }

  _loadAudioPrefs() {
    try {
      const raw = localStorage.getItem('ashline_audio_v1');
      if (raw) {
        const d = JSON.parse(raw);
        if (typeof d.volume === 'number' && Number.isFinite(d.volume)) {
          this.volume = Math.max(0, Math.min(1, d.volume));
        }
        if (typeof d.muted === 'boolean') this.muted = d.muted;
      }
    } catch {
      // ignore
    }
  }

  _saveAudioPrefs() {
    try {
      localStorage.setItem('ashline_audio_v1', JSON.stringify({ volume: this.volume, muted: this.muted }));
    } catch {
      // ignore
    }
  }

  setVolume(v) {
    const num = Number(v);
    this.volume = Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0.7;
    this._syncMasterGain();
    this._saveAudioPrefs();
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    this._syncMasterGain();
    this._saveAudioPrefs();
  }

  _syncMasterGain() {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this._ensureContext();
    if (ctx && !this.ambientStarted) {
      this._startAmbientFalloutHum(ctx);
    }
  }

  _startAmbientFalloutHum(ctx) {
    try {
      // Subtle low eerie radioactive wind/reactor drone
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      this.ambientGain = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.value = 54;
      osc2.type = 'triangle';
      osc2.frequency.value = 81.5;

      filter.type = 'lowpass';
      filter.frequency.value = 180;
      this.ambientGain.gain.value = 0.028;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(this.ambientGain);
      this.ambientGain.connect(this.masterGain);
      osc1.start();
      osc2.start();
      this.ambientStarted = true;
    } catch {
      // ignore audio init restrictions
    }
  }

  _tone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.14, delay = 0) {
    if (this.muted || this.volume <= 0.01) return;
    const ctx = this._ensureContext();
    if (!ctx || !this.masterGain) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(this.masterGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  playSwing(comboStep) {
    this._tone(comboStep === 3 ? 240 : comboStep === 1 ? 360 : 300, 88, comboStep === 3 ? 0.19 : 0.13, 'sawtooth', comboStep === 3 ? 0.12 : 0.08);
  }

  playRifleBurst() {
    this._tone(960, 290, 0.09, 'sawtooth', 0.09, 0);
    this._tone(1040, 310, 0.09, 'triangle', 0.08, 0.065);
  }

  playRangedShot() {
    this._tone(820, 210, 0.16, 'triangle', 0.12);
  }

  playHit(isCrit = false) {
    this._tone(isCrit ? 260 : 160, 44, isCrit ? 0.17 : 0.12, 'square', isCrit ? 0.2 : 0.14);
    if (isCrit) this._tone(740, 1180, 0.09, 'sine', 0.08, 0.02);
  }

  playEnemyDeath(isBoss = false) {
    if (isBoss) {
      this._tone(150, 28, 0.58, 'sawtooth', 0.24, 0);
      this._tone(320, 56, 0.44, 'square', 0.14, 0.06);
      this._tone(660, 990, 0.3, 'triangle', 0.12, 0.18);
    } else {
      this._tone(210, 48, 0.2, 'sawtooth', 0.13, 0);
      this._tone(110, 38, 0.22, 'triangle', 0.1, 0.04);
    }
  }

  playDodge() {
    this._tone(220, 480, 0.13, 'sine', 0.09);
  }

  playPerfectDodge() {
    // Iconic slow-mo bullet-time bass drop + crystalline chime
    this._tone(520, 68, 0.42, 'sine', 0.22, 0);
    this._tone(880, 1480, 0.22, 'triangle', 0.14, 0.05);
  }

  playRiftPortal() {
    this._tone(120, 440, 0.36, 'sawtooth', 0.14, 0);
    this._tone(440, 880, 0.38, 'sine', 0.12, 0.15);
  }

  playLegendaryDrop() {
    this._tone(523, 523, 0.12, 'triangle', 0.14, 0);
    this._tone(659, 659, 0.12, 'triangle', 0.14, 0.1);
    this._tone(784, 784, 0.14, 'triangle', 0.14, 0.2);
    this._tone(1046, 1318, 0.34, 'sine', 0.16, 0.3);
  }

  playEnemyWarn() {
    this._tone(420, 680, 0.22, 'sawtooth', 0.09);
  }

  playBossSlam() {
    this._tone(110, 30, 0.45, 'sawtooth', 0.22);
  }

  playPlayerHurt() {
    this._tone(140, 52, 0.22, 'sawtooth', 0.18);
  }

  playHarvestTick() {
    this._tone(520, 620, 0.05, 'sine', 0.04);
  }

  playHarvestDone() {
    this._tone(440, 880, 0.22, 'triangle', 0.12);
  }

  playSurge() {
    this._tone(90, 540, 0.35, 'sawtooth', 0.18);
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
    this._tone(1850, 880, 0.018, 'square', 0.042);
  }
}
