// Nordic Polar Electronic Pulse BGM + Crisp Tower Defense Combat SFX (Dual-Bus WebAudio)

const FREQ = {
  D2: 73.42, F2: 87.31, G2: 98.00, A2: 110.00, Bb2: 116.54, C3: 130.81,
  D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, Bb3: 233.08, C4: 261.63,
  D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, Bb4: 466.16, C5: 523.25,
  D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00
};

// 8-bar Nordic Dorian/Minor ambient-pulse progression (16th-note grid per bar: 8 eighth steps)
const BARS = [
  { bass: 'D2',  pad: ['D3', 'A3', 'F4'],  arp: ['D4', 'A4', 'F5', 'A4', 'E5', 'A4', 'D5', 'A4'] },
  { bass: 'Bb2', pad: ['Bb3', 'F4', 'D5'], arp: ['F4', 'Bb4', 'D5', 'F5', 'D5', 'Bb4', 'C5', 'A4'] },
  { bass: 'C3',  pad: ['C4', 'G4', 'E5'],  arp: ['E4', 'G4', 'C5', 'E5', 'G5', 'E5', 'C5', 'G4'] },
  { bass: 'A2',  pad: ['A3', 'E4', 'C5'],  arp: ['E4', 'A4', 'C5', 'E5', 'D5', 'C5', 'A4', 'E4'] },
  { bass: 'D2',  pad: ['D3', 'A3', 'E4'],  arp: ['D4', 'F4', 'A4', 'D5', 'F5', 'E5', 'D5', 'A4'] },
  { bass: 'G2',  pad: ['G3', 'D4', 'Bb4'], arp: ['G4', 'Bb4', 'D5', 'G5', 'F5', 'D5', 'Bb4', 'G4'] },
  { bass: 'Bb2', pad: ['Bb3', 'F4', 'A4'], arp: ['F4', 'A4', 'D5', 'F5', 'A5', 'F5', 'D5', 'A4'] },
  { bass: 'A2',  pad: ['A3', 'E4', 'G4'],  arp: ['E4', 'G4', 'A4', 'C5', 'E5', 'C5', 'A4', 'G4'] }
];

export class AuroraAudio {
  constructor() {
    this.ctx = null;
    this.bgmEnabled = true;
    this.sfxEnabled = true;
    this.master = null;
    this.compressor = null;
    this.bgmBus = null;
    this.sfxBus = null;
    this.bgmDelay = null;
    this.sfxDelay = null;
    this.noiseBuf = null;
    this.stepTimer = null;
    this.stepIdx = 0;
    this.lastSfxTime = {};
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.58;
    this.master.connect(this.compressor);
    this.compressor.connect(this.ctx.destination);

    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = this.bgmEnabled ? 1.0 : 0.0;
    this.bgmBus.connect(this.master);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxEnabled ? 1.0 : 0.0;
    this.sfxBus.connect(this.master);

    // Ethereal Nordic echo for BGM
    this.bgmDelay = this.ctx.createDelay(0.7);
    this.bgmDelay.delayTime.value = 0.388; // dotted eighth at ~116 BPM
    const bgmFb = this.ctx.createGain();
    bgmFb.gain.value = 0.32;
    const bgmDamp = this.ctx.createBiquadFilter();
    bgmDamp.type = 'lowpass';
    bgmDamp.frequency.value = 2400;
    this.bgmDelay.connect(bgmDamp);
    bgmDamp.connect(bgmFb);
    bgmFb.connect(this.bgmDelay);
    bgmDamp.connect(this.bgmBus);

    // Spatial icy tail for SFX
    this.sfxDelay = this.ctx.createDelay(0.5);
    this.sfxDelay.delayTime.value = 0.22;
    const sfxFb = this.ctx.createGain();
    sfxFb.gain.value = 0.22;
    const sfxDamp = this.ctx.createBiquadFilter();
    sfxDamp.type = 'lowpass';
    sfxDamp.frequency.value = 2600;
    this.sfxDelay.connect(sfxDamp);
    sfxDamp.connect(sfxFb);
    sfxFb.connect(this.sfxDelay);
    sfxDamp.connect(this.sfxBus);

    // Reusable noise buffer
    const nLen = Math.floor(this.ctx.sampleRate * 0.8);
    this.noiseBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
    const ch = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) ch[i] = Math.random() * 2 - 1;

    this._startSequencer();
  }

  _whenReady(fn, requireSfx = true) {
    if (requireSfx && !this.sfxEnabled) return;
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => fn()).catch(() => {});
    } else {
      fn();
    }
  }

  _throttle(key, minGapMs) {
    const now = performance.now();
    if (now - (this.lastSfxTime[key] || 0) < minGapMs) return false;
    this.lastSfxTime[key] = now;
    return true;
  }

  setBgmEnabled(flag) {
    this.bgmEnabled = !!flag;
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.bgmBus && this.ctx) {
      this.bgmBus.gain.setTargetAtTime(this.bgmEnabled ? 1.0 : 0.0, this.ctx.currentTime, 0.06);
    }
  }

  setSfxEnabled(flag) {
    this.sfxEnabled = !!flag;
    if (!this.ctx) this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(this.sfxEnabled ? 1.0 : 0.0, this.ctx.currentTime, 0.04);
    }
  }

  _startSequencer() {
    if (this.stepTimer) clearInterval(this.stepTimer);
    const stepMs = 258; // ~116 BPM eighth notes
    this.stepTimer = setInterval(() => {
      if (!this.ctx || !this.bgmEnabled || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime + 0.02;
      const bar = BARS[Math.floor(this.stepIdx / 8) % BARS.length];
      const stepInBar = this.stepIdx % 8;

      // 1. Lush Polar Aurora Pad on bar downbeat
      if (stepInBar === 0) {
        bar.pad.forEach((n, idx) => {
          const osc = this.ctx.createOscillator();
          const filt = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sawtooth';
          osc.frequency.setValueAtTime(FREQ[n], t);
          osc.detune.value = (idx - 1) * 5;
          filt.type = 'lowpass';
          filt.frequency.setValueAtTime(520, t);
          filt.frequency.linearRampToValueAtTime(1150, t + 1.0);
          filt.frequency.linearRampToValueAtTime(480, t + 2.1);

          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.055, t + 0.45);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 2.15);

          osc.connect(filt);
          filt.connect(g);
          g.connect(this.bgmBus);
          g.connect(this.bgmDelay);
          osc.start(t);
          osc.stop(t + 2.2);
        });
      }

      // 2. Deep Nordic Synth Bass Pulse on every beat / offbeat accent
      if (stepInBar % 2 === 0 || stepInBar === 7) {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        const f = FREQ[bar.bass] * (stepInBar === 6 ? 1.5 : 1.0);
        osc.frequency.setValueAtTime(f, t);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(340, t);
        filt.frequency.exponentialRampToValueAtTime(120, t + 0.22);

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(stepInBar === 0 ? 0.14 : 0.095, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);

        osc.connect(filt);
        filt.connect(g);
        g.connect(this.bgmBus);
        osc.start(t);
        osc.stop(t + 0.27);
      }

      // 3. Crystalline Ice Pluck Arpeggio
      const arpNote = bar.arp[stepInBar];
      if (arpNote && FREQ[arpNote]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(FREQ[arpNote], t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(stepInBar % 2 === 0 ? 0.068 : 0.044, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);

        osc.connect(g);
        g.connect(this.bgmBus);
        g.connect(this.bgmDelay);
        osc.start(t);
        osc.stop(t + 0.36);
      }

      this.stepIdx++;
    }, stepMs);
  }

  playBuild(isUpgrade = false) {
    this._whenReady(() => {
      const t = this.ctx.currentTime;
      const notes = isUpgrade ? [523.25, 659.25, 880.0] : [392.0, 523.25, 659.25];
      notes.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t + i * 0.055);
        g.gain.setValueAtTime(0.0001, t + i * 0.055);
        g.gain.linearRampToValueAtTime(0.14, t + i * 0.055 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.055 + 0.24);
        osc.connect(g);
        g.connect(this.sfxBus);
        g.connect(this.sfxDelay);
        osc.start(t + i * 0.055);
        osc.stop(t + i * 0.055 + 0.26);
      });
    });
  }

  playPrismPulse() {
    if (!this._throttle('prism', 140)) return;
    this._whenReady(() => {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(620 + Math.random() * 140, t);
      osc.frequency.exponentialRampToValueAtTime(980, t + 0.11);
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 1400;
      filt.Q.value = 2.0;

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

      osc.connect(filt);
      filt.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  playTeslaZap() {
    if (!this._throttle('tesla', 95)) return;
    this._whenReady(() => {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800 + Math.random() * 1200, t);
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      src.start(t);
      src.stop(t + 0.12);

      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1150, t);
      osc.frequency.exponentialRampToValueAtTime(280, t + 0.09);
      og.gain.setValueAtTime(0.06, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      osc.connect(og);
      og.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  playMortarLaunch() {
    if (!this._throttle('mortarL', 180)) return;
    this._whenReady(() => {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(185, t);
      osc.frequency.exponentialRampToValueAtTime(58, t + 0.22);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  playExplosion(big = false) {
    if (!this._throttle(big ? 'bigExp' : 'exp', big ? 120 : 100)) return;
    this._whenReady(() => {
      const t = this.ctx.currentTime;
      const dur = big ? 0.65 : 0.34;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(big ? 1100 : 1500, t);
      lp.frequency.exponentialRampToValueAtTime(110, t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(big ? 0.36 : 0.22, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.sfxBus);
      src.start(t);
      src.stop(t + dur + 0.02);

      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(big ? 110 : 140, t);
      sub.frequency.exponentialRampToValueAtTime(34, t + dur * 0.9);
      sg.gain.setValueAtTime(big ? 0.34 : 0.2, t);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.9);
      sub.connect(sg);
      sg.connect(this.sfxBus);
      sub.start(t);
      sub.stop(t + dur);
    });
  }

  playCryoPulse() {
    if (!this._throttle('cryo', 220)) return;
    this._whenReady(() => {
      const t = this.ctx.currentTime;
      [1046.5, 1318.5].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t + idx * 0.03);
        osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.28);
        g.gain.setValueAtTime(0.085, t + idx * 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        osc.connect(g);
        g.connect(this.sfxBus);
        g.connect(this.sfxDelay);
        osc.start(t + idx * 0.03);
        osc.stop(t + 0.32);
      });
    });
  }

  playCrystalShatter() {
    if (!this._throttle('shatter', 70)) return;
    this._whenReady(() => {
      const t = this.ctx.currentTime;
      const base = 1280 + Math.random() * 520;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.09);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  playOrbitalStrike() {
    this._whenReady(() => {
      const t = this.ctx.currentTime;
      // Epic descending orbital beam sweep + seismic shockwave
      const sweep = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sweep.type = 'sawtooth';
      sweep.frequency.setValueAtTime(160, t);
      sweep.frequency.exponentialRampToValueAtTime(920, t + 0.34);
      sweep.frequency.exponentialRampToValueAtTime(48, t + 1.45);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, t);
      lp.frequency.exponentialRampToValueAtTime(180, t + 1.45);
      sg.gain.setValueAtTime(0.0001, t);
      sg.gain.linearRampToValueAtTime(0.28, t + 0.34);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      sweep.connect(lp);
      lp.connect(sg);
      sg.connect(this.sfxBus);
      sg.connect(this.sfxDelay);
      sweep.start(t);
      sweep.stop(t + 1.55);

      // Massive noise blast at impact (+0.34s)
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const nlp = this.ctx.createBiquadFilter();
      nlp.type = 'lowpass';
      nlp.frequency.setValueAtTime(1800, t + 0.34);
      nlp.frequency.exponentialRampToValueAtTime(95, t + 1.15);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.38, t + 0.34);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      src.connect(nlp);
      nlp.connect(ng);
      ng.connect(this.sfxBus);
      src.start(t + 0.34);
      src.stop(t + 1.18);
    });
  }

  playBossHorn() {
    this._whenReady(() => {
      const t = this.ctx.currentTime;
      [73.42, 110.0, 146.83].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.linearRampToValueAtTime(f * 0.94, t + 1.2);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(780, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.09, t + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.sfxBus);
        g.connect(this.sfxDelay);
        osc.start(t);
        osc.stop(t + 1.3);
      });
    });
  }

  playCoreHit() {
    this._whenReady(() => {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(65, t + 0.32);
      g.gain.setValueAtTime(0.26, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }
}
