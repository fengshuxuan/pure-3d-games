// Heartwarming Studio Ghibli-inspired 3/4 Waltz BGM + Rich Brass Steam Whistle Audio (Pure WebAudio)
const NOTE_FREQ = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, Bb3: 233.08,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, Bb4: 466.16,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00
};

// 8-bar nostalgic 3/4 waltz progression (24 beats -> 48 eighth-note steps)
const WALTZ_BARS = [
  { bass: 'F3',  chord: ['A3', 'C4', 'E4'],  melody: ['C5', null, 'A4', 'C5', 'F5', null] },
  { bass: 'A3',  chord: ['C4', 'E4', 'G4'],  melody: ['E5', null, 'D5', 'C5', 'A4', null] },
  { bass: 'Bb3', chord: ['D4', 'F4', 'A4'],  melody: ['D5', null, 'C5', 'Bb4', 'A4', 'G4'] },
  { bass: 'C3',  chord: ['E4', 'G4', 'Bb4'], melody: ['G4', null, null, 'A4', 'C5', null] },
  { bass: 'D3',  chord: ['F4', 'A4', 'C5'],  melody: ['F5', null, 'E5', 'D5', 'C5', 'A4'] },
  { bass: 'A3',  chord: ['C4', 'E4', 'A4'],  melody: ['E5', null, 'C5', 'A4', 'G4', null] },
  { bass: 'G3',  chord: ['Bb3', 'D4', 'F4'], melody: ['Bb4', null, 'A4', 'G4', 'A4', 'Bb4'] },
  { bass: 'C3',  chord: ['E4', 'G4', 'C5'],  melody: ['C5', null, null, null, null, null] }
];

export class SkyTrainAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true; // SFX toggle
    this.bgmEnabled = true; // BGM toggle
    this.master = null;
    this.bgmBus = null;
    this.sfxBus = null;
    this.delay = null;
    this.sfxDelay = null;
    this.noiseBuf = null;
    this.whistleNoiseBuf = null;
    this.stepTimer = null;
    this.stepIdx = 0;
    this.chugTimer = 0;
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
    this.master.gain.value = 0.56;
    this.master.connect(this.ctx.destination);

    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = this.bgmEnabled ? 1.0 : 0.0;
    this.bgmBus.connect(this.master);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.enabled ? 1.0 : 0.0;
    this.sfxBus.connect(this.master);

    // Warm delay bus for Ghibli music-box BGM
    this.delay = this.ctx.createDelay(0.6);
    this.delay.delayTime.value = 0.28;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.26;
    const damp = this.ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2000;
    this.delay.connect(damp);
    damp.connect(fb);
    fb.connect(this.delay);
    damp.connect(this.bgmBus);

    // Separate valley echo delay for steam whistle & chimes (SFX bus)
    this.sfxDelay = this.ctx.createDelay(0.6);
    this.sfxDelay.delayTime.value = 0.28;
    const sfb = this.ctx.createGain();
    sfb.gain.value = 0.24;
    const sdamp = this.ctx.createBiquadFilter();
    sdamp.type = 'lowpass';
    sdamp.frequency.value = 2100;
    this.sfxDelay.connect(sdamp);
    sdamp.connect(sfb);
    sfb.connect(this.sfxDelay);
    sdamp.connect(this.sfxBus);

    // Short white-noise buffer for gentle steam chug puffs
    const len = Math.floor(this.ctx.sampleRate * 0.2);
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);

    // Longer steady breathy steam hiss buffer for authentic locomotive whistle air
    const wLen = Math.floor(this.ctx.sampleRate * 1.2);
    this.whistleNoiseBuf = this.ctx.createBuffer(1, wLen, this.ctx.sampleRate);
    const wd = this.whistleNoiseBuf.getChannelData(0);
    for (let i = 0; i < wLen; i++) wd[i] = Math.random() * 2 - 1;

    this._startWaltzSequencer();
  }

  _whenReady(fn) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (this.enabled && this.ctx) fn();
      }).catch(() => {});
    } else {
      fn();
    }
  }

  _startWaltzSequencer() {
    if (this.stepTimer) return;
    // Gentle 3/4 waltz tempo (~106 BPM -> 280ms per eighth note)
    this.stepTimer = setInterval(() => {
      if (!this.ctx || !this.bgmEnabled || this.ctx.state !== 'running') return;
      const bar = WALTZ_BARS[Math.floor(this.stepIdx / 6) % WALTZ_BARS.length];
      const sub = this.stepIdx % 6; // 0..5 (3 beats of 2 eighths)
      const now = this.ctx.currentTime + 0.02;

      // Beat 1: warm pizzicato waltz bass
      if (sub === 0) {
        this._playVoice(NOTE_FREQ[bar.bass], now, 0.72, 'triangle', 0.13, 650, false);
      }
      // Beats 2 & 3: soft floating waltz accompaniment chords
      if (sub === 2 || sub === 4) {
        bar.chord.forEach((n, idx) => {
          this._playVoice(NOTE_FREQ[n], now + idx * 0.015, 0.45, 'sine', 0.04, 1400, true);
        });
      }
      // Nostalgic felt-piano / celesta melody line
      const melNote = bar.melody[sub];
      if (melNote && NOTE_FREQ[melNote]) {
        const f = NOTE_FREQ[melNote];
        this._playVoice(f, now, 0.95, 'triangle', 0.105, 2400, true);
        this._playVoice(f * 2, now, 0.42, 'sine', 0.03, 3200, true);
      }

      this.stepIdx = (this.stepIdx + 1) % (WALTZ_BARS.length * 6);
    }, 280);
  }

  _playVoice(freq, startTime, dur, type, vol, cutoff, sendDelay, isSfx = false) {
    if (!this.ctx || !freq) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);

    g.gain.setValueAtTime(0.0008, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    osc.connect(filter);
    filter.connect(g);
    const bus = isSfx ? this.sfxBus : this.bgmBus;
    const del = isSfx ? this.sfxDelay : this.delay;
    g.connect(bus);
    if (sendDelay && del) g.connect(del);

    osc.start(startTime);
    osc.stop(startTime + dur + 0.04);
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(flag ? 1.0 : 0.0, this.ctx.currentTime, 0.05);
    }
  }

  setBgmEnabled(flag) {
    this.bgmEnabled = flag;
    if (this.bgmBus && this.ctx) {
      this.bgmBus.gain.setTargetAtTime(flag ? 1.0 : 0.0, this.ctx.currentTime, 0.06);
    }
  }

  playWhistle() {
    this._whenReady(() => {
      const t = this.ctx.currentTime + 0.01;
      // Rich, unmistakable vintage 4-chime brass locomotive steam whistle ("Woo— Woooooo!")
      // Warm F major 6th steam chord (F4, A4, C5, D5) with sawtooth+triangle pipes + steam air rush
      const pipes = [
        { f: 349.23, vol: 0.24, type: 'sawtooth' },
        { f: 440.00, vol: 0.21, type: 'triangle' },
        { f: 523.25, vol: 0.19, type: 'sawtooth' },
        { f: 587.33, vol: 0.13, type: 'triangle' }
      ];

      for (const [offset, dur] of [[0.0, 0.44], [0.54, 0.88]]) {
        const blastStart = t + offset;
        const blastGain = this.ctx.createGain();
        const lowpass = this.ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.setValueAtTime(1650, blastStart);
        lowpass.frequency.linearRampToValueAtTime(2450, blastStart + 0.12);
        lowpass.frequency.linearRampToValueAtTime(1500, blastStart + dur);
        lowpass.Q.value = 1.1;

        blastGain.gain.setValueAtTime(0.001, blastStart);
        blastGain.gain.linearRampToValueAtTime(0.9, blastStart + 0.055);
        blastGain.gain.setValueAtTime(0.85, blastStart + Math.max(0.1, dur - 0.16));
        blastGain.gain.exponentialRampToValueAtTime(0.001, blastStart + dur);

        lowpass.connect(blastGain);
        blastGain.connect(this.sfxBus);
        if (this.sfxDelay) blastGain.connect(this.sfxDelay);

        // Gentle expressive vibrato for authentic steam pressure resonance
        const vib = this.ctx.createOscillator();
        const vibGain = this.ctx.createGain();
        vib.type = 'sine';
        vib.frequency.value = 5.4;
        vibGain.gain.value = 3.2;
        vib.connect(vibGain);
        vib.start(blastStart);
        vib.stop(blastStart + dur + 0.06);

        for (const p of pipes) {
          const osc = this.ctx.createOscillator();
          const pg = this.ctx.createGain();
          osc.type = p.type;
          // Authentic rising steam pressure attack pitch bend + slight release droop
          osc.frequency.setValueAtTime(p.f * 0.965, blastStart);
          osc.frequency.linearRampToValueAtTime(p.f, blastStart + 0.085);
          osc.frequency.setValueAtTime(p.f, blastStart + Math.max(0.1, dur - 0.14));
          osc.frequency.linearRampToValueAtTime(p.f * 0.985, blastStart + dur);
          vibGain.connect(osc.frequency);

          pg.gain.value = p.vol;
          osc.connect(pg);
          pg.connect(lowpass);
          osc.start(blastStart);
          osc.stop(blastStart + dur + 0.06);
        }

        // Breathy pressurized steam hiss accompanying the whistle blast
        if (this.whistleNoiseBuf) {
          const nSrc = this.ctx.createBufferSource();
          nSrc.buffer = this.whistleNoiseBuf;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 2100;
          bp.Q.value = 0.85;
          const ng = this.ctx.createGain();
          ng.gain.value = 0.11;
          nSrc.connect(bp);
          bp.connect(ng);
          ng.connect(blastGain);
          nSrc.start(blastStart);
          nSrc.stop(blastStart + dur + 0.05);
        }
      }
    });
  }

  playBuildChord() {
    this._whenReady(() => {
      const t = this.ctx.currentTime + 0.01;
      [349.23, 440.0, 523.25, 698.46].forEach((f, i) => {
        this._playVoice(f, t + i * 0.055, 0.7, 'triangle', 0.14, 2800, true, true);
      });
    });
  }

  playDeliveryChime() {
    this._whenReady(() => {
      const t = this.ctx.currentTime + 0.01;
      [523.25, 659.25, 783.99].forEach((f, i) => {
        this._playVoice(f, t + i * 0.06, 0.6, 'sine', 0.12, 3000, true, true);
      });
    });
  }

  playSoftChug(dt, activeTrains) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || !this.noiseBuf || activeTrains <= 0) return;
    this.chugTimer -= dt;
    if (this.chugTimer > 0) return;
    this.chugTimer = 0.24;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 720;
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.value = 0.036;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start();
  }
}
