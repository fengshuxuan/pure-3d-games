// Epic Space Opera Orbital Synth Arpeggio & Cinematic Choir BGM (Pure WebAudio)
const SPACE_NOTES = {
  E1: 41.20, G1: 49.00, A1: 55.00, B1: 61.74, C2: 65.41, D2: 73.42, E2: 82.41,
  G2: 98.00, A2: 110.00, B2: 123.47, C3: 130.81, D3: 146.83, E3: 164.81, Fs3: 185.00,
  G3: 196.00, A3: 220.00, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, Fs4: 369.99,
  G4: 392.00, A4: 440.00, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, Fs5: 739.99, G5: 783.99
};

// 8-bar cinematic orbital defense theme in E minor (16 steps per bar @ 124 BPM)
const ORBITAL_BARS = [
  { bass: 'E2', pad: ['E3', 'B3', 'G4'],   arp: ['E4', 'G4', 'B4', 'E5', 'B4', 'G4', 'E4', 'B4'], horn: 'E4' },
  { bass: 'C2', pad: ['C3', 'G3', 'E4'],   arp: ['C4', 'E4', 'G4', 'C5', 'G4', 'E4', 'C4', 'G4'], horn: 'G4' },
  { bass: 'G1', pad: ['G3', 'D4', 'B4'],   arp: ['G4', 'B4', 'D5', 'G5', 'D5', 'B4', 'G4', 'D5'], horn: 'Fs4' },
  { bass: 'D2', pad: ['D3', 'A3', 'Fs4'],  arp: ['D4', 'Fs4', 'A4', 'D5', 'A4', 'Fs4', 'D4', 'A4'], horn: 'D4' },
  { bass: 'E2', pad: ['E3', 'B3', 'E4'],   arp: ['E4', 'B4', 'E5', 'G5', 'Fs5', 'E5', 'B4', 'G4'], horn: 'B4' },
  { bass: 'C2', pad: ['C3', 'G3', 'D4'],   arp: ['C4', 'G4', 'C5', 'E5', 'D5', 'C5', 'G4', 'E4'], horn: 'C5' },
  { bass: 'A1', pad: ['A2', 'E3', 'C4'],   arp: ['A3', 'E4', 'A4', 'C5', 'B4', 'A4', 'E4', 'C4'], horn: 'A4' },
  { bass: 'B1', pad: ['B2', 'Fs3', 'B3'],  arp: ['B3', 'Fs4', 'B4', 'D5', 'E5', 'Fs5', 'D5', 'B4'], horn: 'B4' }
];

export class SpaceAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.bgmEnabled = true;
    this.master = null;
    this.bgmBus = null;
    this.sfxBus = null;
    this.delay = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.bgmTimer = null;
    this.stepIdx = 0;
    this.combatBoost = 0;
    this.isActive = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.38;
    this.master.connect(this.ctx.destination);

    // Space Opera BGM bus + cavernous orbital echo delay
    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = this.bgmEnabled ? 0.54 : 0.0;
    this.bgmBus.connect(this.master);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.enabled ? 1.0 : 0.0;
    this.sfxBus.connect(this.master);

    this.delay = this.ctx.createDelay(0.8);
    this.delay.delayTime.value = 0.363; // dotted-eighth at 124 BPM
    const fb = this.ctx.createGain();
    fb.gain.value = 0.34;
    const damp = this.ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;
    this.delay.connect(damp);
    damp.connect(fb);
    fb.connect(this.delay);
    damp.connect(this.bgmBus);

    // Subtle deep orbital cockpit ion hum
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.06;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 54;
    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.sfxBus);
    this.engineOsc.start();

    this._startSpaceBGM();
  }

  _startSpaceBGM() {
    if (this.bgmTimer) return;
    // 124 BPM -> 121ms per sixteenth step
    this.bgmTimer = setInterval(() => {
      if (!this.ctx || !this.bgmEnabled || this.ctx.state !== 'running') return;
      const bar = ORBITAL_BARS[Math.floor(this.stepIdx / 16) % ORBITAL_BARS.length];
      const sub = this.stepIdx % 16;
      const now = this.ctx.currentTime + 0.015;
      const intense = this.isActive ? (0.65 + this.combatBoost * 0.35) : 0.35;

      // Crystalline 16th-note sci-fi synth arpeggio (Interstellar / Ace Combat pulse)
      const arpNote = bar.arp[sub % bar.arp.length];
      if (arpNote && SPACE_NOTES[arpNote]) {
        const accent = sub % 4 === 0 ? 1.25 : 0.78;
        this._playArp(SPACE_NOTES[arpNote], now, 0.14, 0.075 * accent * intense, 1300 + intense * 1800);
      }

      // Driving orchestral sub-bass pulse on 8th notes
      if (sub % 2 === 0 && SPACE_NOTES[bar.bass]) {
        const vol = sub % 4 === 0 ? 0.18 : 0.11;
        this._playSubBass(SPACE_NOTES[bar.bass], now, 0.22, vol * intense);
      }

      // Deep cinematic space kick on beats 1, 3 (and syncopated combat pulse)
      if (sub === 0 || sub === 8 || (this.isActive && sub === 14)) {
        this._playOrbitalPulse(now, sub === 0 ? 0.28 : 0.2);
      }

      // Soaring wide orbital choir pad + heroic brass horn on bar downbeat
      if (sub === 0) {
        bar.pad.forEach((n, idx) => {
          if (SPACE_NOTES[n]) this._playSpacePad(SPACE_NOTES[n], now, 1.9, 0.048, (idx - 1) * 5);
        });
        if (this.isActive && bar.horn && SPACE_NOTES[bar.horn]) {
          this._playBrassLead(SPACE_NOTES[bar.horn], now, 1.35, 0.075);
        }
      }

      this.stepIdx = (this.stepIdx + 1) % (ORBITAL_BARS.length * 16);
    }, 121);
  }

  _playArp(freq, t, dur, vol, cutoff) {
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    filt.type = 'lowpass';
    filt.Q.value = 2.4;
    filt.frequency.setValueAtTime(cutoff, t);
    filt.frequency.exponentialRampToValueAtTime(480, t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.bgmBus);
    g.connect(this.delay);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  _playSubBass(freq, t, dur, vol) {
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(320 + this.combatBoost * 260, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.bgmBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _playSpacePad(freq, t, dur, vol, detune) {
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    osc.detune.setValueAtTime(detune, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1150, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.42);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.bgmBus);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  _playBrassLead(freq, t, dur, vol) {
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(420, t);
    filt.frequency.linearRampToValueAtTime(1850, t + 0.25);
    filt.frequency.exponentialRampToValueAtTime(650, t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.bgmBus);
    g.connect(this.delay);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  _playOrbitalPulse(t, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(112, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.15);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(this.bgmBus);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(flag ? 1.0 : 0.0, this.ctx.currentTime, 0.04);
    }
  }

  setBgmEnabled(flag) {
    this.bgmEnabled = flag;
    if (this.bgmBus && this.ctx) {
      this.bgmBus.gain.setTargetAtTime(flag ? (this.isActive ? 0.58 : 0.38) : 0.0, this.ctx.currentTime, 0.05);
    }
  }

  updateEngine(boostNorm, active) {
    this.combatBoost = Math.min(1, Math.max(0, boostNorm || 0));
    this.isActive = !!active;
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(52 + boostNorm * 38, t, 0.08);
    this.engineGain.gain.setTargetAtTime(active ? (0.055 + boostNorm * 0.045) : 0.02, t, 0.1);
    if (this.bgmBus && this.bgmEnabled) {
      this.bgmBus.gain.setTargetAtTime(active ? 0.58 : 0.38, t, 0.25);
    }
  }

  _tone(f0, f1, dur, type = 'sawtooth', vol = 0.16, delay = 0) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playLaser() {
    this._tone(920, 240, 0.09, 'sawtooth', 0.1);
    this._tone(1320, 420, 0.07, 'triangle', 0.07);
  }

  playLockBeep(lockIndex) {
    const f = 760 + lockIndex * 115;
    this._tone(f, f * 1.12, 0.07, 'sine', 0.15);
  }

  playMissileSalvo(count) {
    for (let i = 0; i < Math.min(count, 6); i++) {
      this._tone(420 + i * 40, 140, 0.22, 'sawtooth', 0.11, i * 0.045);
    }
  }

  playExplosion(big = false) {
    this._tone(big ? 120 : 180, 26, big ? 0.65 : 0.34, 'sawtooth', big ? 0.34 : 0.22);
    this._tone(big ? 75 : 110, 22, big ? 0.55 : 0.26, 'square', big ? 0.22 : 0.14);
  }

  playRoll() {
    this._tone(240, 520, 0.22, 'triangle', 0.14);
  }

  playPlayerHit() {
    this._tone(160, 48, 0.28, 'square', 0.28);
  }

  playWaveAlert() {
    this._tone(520, 780, 0.16, 'triangle', 0.16, 0);
    this._tone(780, 1040, 0.22, 'triangle', 0.18, 0.14);
  }
}
