// 80s Cyberpunk Outrun Synthwave BGM + Hoverbike Turbine & Rain Audio (Pure WebAudio)
const NOTES = {
  F1: 43.65, G1: 49.00, A1: 55.00, Bb1: 58.27, C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31,
  A2: 110.00, Bb2: 116.54, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00,
  Bb3: 233.08, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00,
  Bb4: 466.16, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00
};

// 8-bar Neon Outrun progression in D minor (16 sixteenth-note steps per bar)
const SYNTHWAVE_BARS = [
  { bass: 'D2',  chord: ['D3', 'F3', 'A3', 'E4'],  lead: ['A4', null, null, 'F4', null, null, 'D4', null, 'A4', null, 'G4', null, 'F4', null, 'E4', null] },
  { bass: 'Bb1', chord: ['Bb2', 'D3', 'F3', 'A3'], lead: ['F4', null, null, 'D4', null, null, 'Bb3', null, 'D4', null, 'F4', null, 'A4', null, null, null] },
  { bass: 'F1',  chord: ['F3', 'A3', 'C4', 'E4'],  lead: ['C5', null, null, 'A4', null, null, 'G4', null, 'F4', null, 'G4', null, 'A4', null, null, null] },
  { bass: 'A1',  chord: ['A2', 'E3', 'A3', 'C4'],  lead: ['E4', null, null, null, 'G4', null, 'A4', null, 'E5', null, 'D5', null, 'C5', null, 'A4', null] },
  { bass: 'D2',  chord: ['D3', 'F3', 'A3', 'C4'],  lead: ['D5', null, null, 'C5', null, null, 'A4', null, 'F4', null, 'A4', null, 'C5', null, 'D5', null] },
  { bass: 'Bb1', chord: ['Bb2', 'D3', 'F3', 'C4'], lead: ['F5', null, null, 'E5', null, null, 'D5', null, 'C5', null, 'Bb4', null, 'A4', null, null, null] },
  { bass: 'G1',  chord: ['G3', 'Bb3', 'D4', 'F4'], lead: ['G4', null, 'A4', null, 'Bb4', null, 'D5', null, 'C5', null, 'Bb4', null, 'A4', null, 'G4', null] },
  { bass: 'A1',  chord: ['A2', 'E3', 'G3', 'C4'],  lead: ['A4', null, null, null, 'E5', null, null, null, 'A4', null, 'C5', null, 'E5', null, null, null] }
];

export class SynthAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.bgmEnabled = true;
    this.started = false;
    this.master = null;
    this.bgmBus = null;
    this.sfxBus = null;
    this.delay = null;
    this.noiseBuf = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.rainGain = null;
    this.bgmTimer = null;
    this.stepIdx = 0;
    this.energy = 0.25;
    this.isActiveRun = false;
  }

  init() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.44;
    this.master.connect(this.ctx.destination);

    // BGM sub-bus with subtle stereo-style neon echo
    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = this.bgmEnabled ? 0.56 : 0.0;
    this.bgmBus.connect(this.master);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.enabled ? 1.0 : 0.0;
    this.sfxBus.connect(this.master);

    this.delay = this.ctx.createDelay(0.6);
    this.delay.delayTime.value = 0.381; // dotted-eighth feel at 118 BPM
    const fb = this.ctx.createGain();
    fb.gain.value = 0.28;
    const damp = this.ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2100;
    this.delay.connect(damp);
    damp.connect(fb);
    fb.connect(this.delay);
    damp.connect(this.bgmBus);

    // White noise buffer for 80s snare & hi-hat
    const nLen = Math.floor(this.ctx.sampleRate * 0.35);
    this.noiseBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;

    // Hoverbike turbine engine hum
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 340;
    this.engineFilter.Q.value = 4.5;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.11;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 64;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 128.5;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxBus);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // Soft filtered rain ambiance bed
    const bufLen = this.ctx.sampleRate * 2;
    const rainBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = rainBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = rainBuf;
    rainSrc.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1400;
    rainFilter.Q.value = 0.7;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.14;

    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.sfxBus);
    rainSrc.start();

    this.started = true;
    this._startSynthwaveBGM();
  }

  _startSynthwaveBGM() {
    if (this.bgmTimer) return;
    // 118 BPM -> 127ms per sixteenth note
    this.bgmTimer = setInterval(() => {
      if (!this.ctx || !this.bgmEnabled || this.ctx.state !== 'running') return;
      const barIdx = Math.floor(this.stepIdx / 16) % SYNTHWAVE_BARS.length;
      const sub = this.stepIdx % 16;
      const bar = SYNTHWAVE_BARS[barIdx];
      const now = this.ctx.currentTime + 0.015;
      const drive = 0.35 + this.energy * 0.65;

      // Rolling 16th-note analog saw-bass (classic Outrun pulse)
      const bassF = NOTES[bar.bass];
      if (bassF) {
        const octBoost = (sub % 4 === 2 && this.isActiveRun) ? 2.0 : 1.0;
        const accent = sub % 4 === 0 ? 1.15 : 0.85;
        this._playBass(bassF * octBoost, now, 0.115, 0.19 * accent, 320 + drive * 680);
      }

      // Lush retro synth pad on beat 1 of each bar
      if (sub === 0) {
        bar.chord.forEach((n, idx) => {
          const cf = NOTES[n];
          if (cf) this._playPad(cf, now, 1.95, 0.048, idx % 2 === 0 ? -4 : 4);
        });
      }

      // 80s Drum machine (Kick on 0, 8; Gated Snare on 4, 12; crisp hats on off-beats)
      if (sub === 0 || sub === 8 || (this.isActiveRun && sub === 14 && barIdx % 2 === 1)) {
        this._playKick(now, this.isActiveRun ? 0.32 : 0.22);
      }
      if (sub === 4 || sub === 12) {
        this._playSnare(now, this.isActiveRun ? 0.16 : 0.1);
      }
      if (sub % 2 === 1) {
        this._playHat(now, sub % 4 === 3 ? 0.045 : 0.025);
      }

      // Soaring neon lead synth
      const leadNote = bar.lead[sub];
      if (leadNote && NOTES[leadNote]) {
        this._playLead(NOTES[leadNote], now, 0.34, 0.1 + drive * 0.04);
      }

      this.stepIdx = (this.stepIdx + 1) % (SYNTHWAVE_BARS.length * 16);
    }, 127);
  }

  _playBass(freq, t, dur, vol, cutoff) {
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    filt.type = 'lowpass';
    filt.Q.value = 3.2;
    filt.frequency.setValueAtTime(cutoff * 1.45, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(110, cutoff * 0.42), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.bgmBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _playPad(freq, t, dur, vol, detuneCents) {
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    osc.detune.setValueAtTime(detuneCents, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(920 + this.energy * 600, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.bgmBus);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  _playLead(freq, t, dur, vol) {
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq * 1.004, t);
    filt.type = 'lowpass';
    filt.Q.value = 2.0;
    filt.frequency.setValueAtTime(2600, t);
    filt.frequency.exponentialRampToValueAtTime(850, t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt);
    osc2.connect(filt);
    filt.connect(g);
    g.connect(this.bgmBus);
    g.connect(this.delay);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.03);
    osc2.stop(t + dur + 0.03);
  }

  _playKick(t, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(g);
    g.connect(this.bgmBus);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  _playSnare(t, vol) {
    if (!this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1650;
    bp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.bgmBus);
    g.connect(this.delay);
    src.start(t);
    src.stop(t + 0.19);
  }

  _playHat(t, vol) {
    if (!this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bgmBus);
    src.start(t);
    src.stop(t + 0.055);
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
      this.bgmBus.gain.setTargetAtTime(flag ? (this.isActiveRun ? 0.62 : 0.36) : 0.0, this.ctx.currentTime, 0.05);
    }
  }

  updateEngine(speedNorm, overdrive, active) {
    this.isActiveRun = !!active;
    this.energy = Math.min(1, Math.max(0.15, (speedNorm || 0) * 0.7 + (overdrive || 0) * 0.45));
    if (!this.started || !this.ctx) return;
    const t = this.ctx.currentTime;
    const baseFreq = 56 + speedNorm * 68 + overdrive * 38;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.01, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(260 + speedNorm * 650 + overdrive * 950, t, 0.06);
    this.engineGain.gain.setTargetAtTime(active ? (0.09 + overdrive * 0.06) : 0.03, t, 0.12);
    if (this.bgmBus && this.bgmEnabled) {
      this.bgmBus.gain.setTargetAtTime(active ? 0.62 : 0.36, t, 0.25);
    }
  }

  playTone(freqStart, freqEnd, dur, type = 'sine', vol = 0.22) {
    if (!this.started || !this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + dur);
  }

  playPickup(isGate) {
    if (isGate) {
      this.playTone(520, 1240, 0.24, 'triangle', 0.24);
      setTimeout(() => this.playTone(780, 1560, 0.22, 'sine', 0.18), 65);
    } else {
      this.playTone(640, 1080, 0.16, 'sine', 0.2);
    }
  }

  playNearMiss(combo) {
    const pitch = Math.min(1200, 440 + combo * 45);
    this.playTone(pitch, pitch * 1.45, 0.14, 'triangle', 0.2);
  }

  playDash() {
    this.playTone(320, 110, 0.18, 'sawtooth', 0.16);
  }

  playHit() {
    this.playTone(145, 36, 0.35, 'sawtooth', 0.34);
    this.playTone(90, 28, 0.3, 'square', 0.22);
  }

  playSectorUp() {
    this.playTone(440, 660, 0.18, 'triangle', 0.2);
    setTimeout(() => this.playTone(660, 880, 0.22, 'triangle', 0.2), 110);
    setTimeout(() => this.playTone(880, 1320, 0.3, 'sine', 0.22), 220);
  }
}
