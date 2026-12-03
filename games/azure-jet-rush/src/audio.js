// Sunlit Tropical House / Marimba & Steel-Drum Lagoon BGM + Hydro-Jet Audio (Pure WebAudio)
const TROP_NOTES = {
  G1: 49.00, C2: 65.41, D2: 73.42, E2: 82.41, G2: 98.00, A2: 110.00, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, Fs3: 185.00, G3: 196.00, A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, Fs5: 739.99, G5: 783.99, A5: 880.00
};

// Uplifting 8-bar Tropical Lagoon progression in G major (16 steps per bar @ 114 BPM)
const TROPICAL_BARS = [
  { bass: 'G2', chord: ['G3', 'B3', 'D4', 'Fs4'], marimba: ['G5', null, null, 'D5', null, null, 'B4', null, 'D5', null, 'E5', null, 'D5', null, null, null] },
  { bass: 'D2', chord: ['D3', 'Fs3', 'A3', 'D4'], marimba: ['Fs5', null, null, 'D5', null, null, 'A4', null, 'B4', null, 'D5', null, 'E5', null, null, null] },
  { bass: 'E2', chord: ['E3', 'G3', 'B3', 'D4'],  marimba: ['G5', null, null, 'E5', null, null, 'B4', null, 'D5', null, 'E5', null, 'G5', null, 'Fs5', null] },
  { bass: 'C2', chord: ['C3', 'E3', 'G3', 'B3'],  marimba: ['E5', null, null, 'C5', null, null, 'G4', null, 'A4', null, 'B4', null, 'D5', null, null, null] },
  { bass: 'G2', chord: ['G3', 'B3', 'D4', 'A4'],  marimba: ['B4', null, 'D5', null, 'G5', null, 'Fs5', null, 'D5', null, 'E5', null, 'G5', null, null, null] },
  { bass: 'D2', chord: ['D3', 'Fs3', 'A3', 'E4'], marimba: ['A5', null, null, 'Fs5', null, null, 'D5', null, 'E5', null, 'Fs5', null, 'D5', null, null, null] },
  { bass: 'C2', chord: ['C3', 'E3', 'G3', 'D4'],  marimba: ['E5', null, 'G5', null, 'E5', null, 'D5', null, 'C5', null, 'D5', null, 'E5', null, null, null] },
  { bass: 'D2', chord: ['D3', 'Fs3', 'A3', 'D4'], marimba: ['Fs5', null, 'E5', null, 'D5', null, 'B4', null, 'A4', null, 'B4', null, 'D5', null, null, null] }
];

export class HydroAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.bgmEnabled = true;
    this.master = null;
    this.bgmBus = null;
    this.sfxBus = null;
    this.delay = null;
    this.noiseBuf = null;
    this.engineOsc = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.surfGain = null;
    this.bgmTimer = null;
    this.stepIdx = 0;
    this.sparkle = 0.25;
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
    this.master.gain.value = 0.4;
    this.master.connect(this.ctx.destination);

    // Tropical House BGM bus + sunny island stereo echo
    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = this.bgmEnabled ? 0.56 : 0.0;
    this.bgmBus.connect(this.master);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.enabled ? 1.0 : 0.0;
    this.sfxBus.connect(this.master);

    this.delay = this.ctx.createDelay(0.6);
    this.delay.delayTime.value = 0.394; // dotted-8th at 114 BPM
    const fb = this.ctx.createGain();
    fb.gain.value = 0.26;
    const damp = this.ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2600;
    this.delay.connect(damp);
    damp.connect(fb);
    fb.connect(this.delay);
    damp.connect(this.bgmBus);

    // Short shaker / snap noise buffer
    const nLen = Math.floor(this.ctx.sampleRate * 0.2);
    this.noiseBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;

    // Water-jet turbine hum
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.075;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 74;
    this.engineOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxBus);
    this.engineOsc.start();

    // Filtered ocean surf / water rushing bed
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      ch[i] = (last + 0.04 * w) / 1.04;
      last = ch[i];
      ch[i] *= 2.5;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const surfFilter = this.ctx.createBiquadFilter();
    surfFilter.type = 'bandpass';
    surfFilter.frequency.value = 1100;
    surfFilter.Q.value = 0.6;

    this.surfGain = this.ctx.createGain();
    this.surfGain.gain.value = 0.11;

    src.connect(surfFilter);
    surfFilter.connect(this.surfGain);
    this.surfGain.connect(this.sfxBus);
    src.start();

    this._startTropicalBGM();
  }

  _startTropicalBGM() {
    if (this.bgmTimer) return;
    // 114 BPM -> 131ms per sixteenth step
    this.bgmTimer = setInterval(() => {
      if (!this.ctx || !this.bgmEnabled || this.ctx.state !== 'running') return;
      const bar = TROPICAL_BARS[Math.floor(this.stepIdx / 16) % TROPICAL_BARS.length];
      const sub = this.stepIdx % 16;
      const now = this.ctx.currentTime + 0.015;

      // Four-on-the-floor warm tropical kick
      if (sub % 4 === 0) {
        this._playTropicalKick(now, this.isActive ? 0.28 : 0.18);
      }
      // Crisp tropical finger snap on beats 2 & 4
      if (sub === 4 || sub === 12) {
        this._playSnap(now, this.isActive ? 0.1 : 0.065);
      }
      // Sunny off-beat cabasa shaker groove
      if (sub % 2 === 1) {
        this._playShaker(now, sub % 4 === 3 ? 0.04 : 0.022);
      }

      // Bouncy Tropical House warm sub-bass (syncopated on 0, 6, 10, 14)
      if ((sub === 0 || sub === 6 || sub === 10 || sub === 14) && TROP_NOTES[bar.bass]) {
        this._playWarmBass(TROP_NOTES[bar.bass], now, 0.24, 0.2);
      }

      // Warm electric-piano sunlit chord stabs (syncopated island rhythm: 0, 3, 6, 11)
      if (sub === 0 || sub === 3 || sub === 6 || sub === 11) {
        bar.chord.forEach((n, idx) => {
          if (TROP_NOTES[n]) this._playSunChord(TROP_NOTES[n], now + idx * 0.008, 0.34, 0.036);
        });
      }

      // Joyful Marimba / Steel-Drum lead hook
      const mNote = bar.marimba[sub];
      if (mNote && TROP_NOTES[mNote]) {
        this._playMarimba(TROP_NOTES[mNote], now, 0.36, 0.13 + this.sparkle * 0.04);
      }

      this.stepIdx = (this.stepIdx + 1) % (TROPICAL_BARS.length * 16);
    }, 131);
  }

  _playMarimba(freq, t, dur, vol) {
    // Classic wooden marimba + shimmering steel-drum 2nd overtone
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 2.0, t);

    g1.gain.setValueAtTime(0.001, t);
    g1.gain.linearRampToValueAtTime(vol, t + 0.007);
    g1.gain.exponentialRampToValueAtTime(0.001, t + dur);

    g2.gain.setValueAtTime(0.001, t);
    g2.gain.linearRampToValueAtTime(vol * (0.3 + this.sparkle * 0.22), t + 0.005);
    g2.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.42);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.bgmBus);
    g1.connect(this.delay);
    g2.connect(this.bgmBus);
    g2.connect(this.delay);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.03);
    osc2.stop(t + dur * 0.5 + 0.03);
  }

  _playWarmBass(freq, t, dur, vol) {
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(340, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.bgmBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _playSunChord(freq, t, dur, vol) {
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1400 + this.sparkle * 900, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.bgmBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _playTropicalKick(t, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.bgmBus);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  _playSnap(t, vol) {
    if (!this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 2.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.bgmBus);
    g.connect(this.delay);
    src.start(t);
    src.stop(t + 0.08);
  }

  _playShaker(t, vol) {
    if (!this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bgmBus);
    src.start(t);
    src.stop(t + 0.045);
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
      this.bgmBus.gain.setTargetAtTime(flag ? (this.isActive ? 0.6 : 0.38) : 0.0, this.ctx.currentTime, 0.05);
    }
  }

  update(speedNorm, turboNorm, airborne, active) {
    this.isActive = !!active;
    this.sparkle = Math.min(1, Math.max(0.2, (speedNorm || 0) * 0.4 + (turboNorm || 0) * 0.5 + (airborne ? 0.35 : 0)));
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 66 + speedNorm * 62 + turboNorm * 45 + (airborne ? 24 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(280 + speedNorm * 580 + turboNorm * 900, t, 0.06);
    this.engineGain.gain.setTargetAtTime(active ? (0.075 + turboNorm * 0.055) : 0.025, t, 0.1);
    this.surfGain.gain.setTargetAtTime(active ? (airborne ? 0.04 : 0.12 + turboNorm * 0.09) : 0.05, t, 0.08);
    if (this.bgmBus && this.bgmEnabled) {
      this.bgmBus.gain.setTargetAtTime(active ? 0.6 : 0.38, t, 0.25);
    }
  }

  _tone(f0, f1, dur, type = 'triangle', vol = 0.18, delay = 0) {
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

  playLaunch() {
    this._tone(240, 680, 0.24, 'triangle', 0.2);
  }

  playSplash() {
    this._tone(160, 48, 0.28, 'sine', 0.28);
    this._tone(320, 90, 0.18, 'triangle', 0.14);
  }

  playStunt() {
    this._tone(587, 880, 0.14, 'triangle', 0.2, 0);
    this._tone(880, 1174, 0.18, 'sine', 0.18, 0.08);
  }

  playGate(mult) {
    const f = Math.min(1150, 520 + mult * 55);
    this._tone(f, f * 1.25, 0.16, 'triangle', 0.18);
  }

  playRing() {
    this._tone(660, 990, 0.16, 'sine', 0.2, 0);
    this._tone(990, 1320, 0.22, 'triangle', 0.2, 0.07);
  }

  playHit() {
    this._tone(140, 38, 0.34, 'sawtooth', 0.32);
  }
}
