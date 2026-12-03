// Serene Jiangnan Pentatonic Guzheng & Dongxiao Flute Ambient BGM (Pure WebAudio)
// D major pentatonic (宫商角徵羽): D E F# A B
const PENTATONIC = [293.66, 329.63, 369.99, 440.00, 493.88, 587.33, 659.25, 739.99, 880.00];

const GUZHENG_NOTES = {
  D3: 146.83, E3: 164.81, Fs3: 185.00, A3: 220.00, B3: 246.94,
  D4: 293.66, E4: 329.63, Fs4: 369.99, A4: 440.00, B4: 493.88,
  D5: 587.33, E5: 659.25, Fs5: 739.99, A5: 880.00
};

// 8 peaceful Jiangnan measures (8 eighth-note beats per measure @ ~68 BPM -> 440ms per step)
const JIANGNAN_PHRASES = [
  { bass: 'D3',  arp: ['D4', 'A4', 'Fs4', 'D4'],  pluck: ['Fs5', null, 'E5', 'D5', 'B4', null, 'A4', null],   flute: 'Fs5' },
  { bass: 'B3',  arp: ['B3', 'Fs4', 'D4', 'A4'],  pluck: ['D5', null, 'B4', null, 'A4', 'Fs4', 'E4', null],   flute: null },
  { bass: 'A3',  arp: ['A3', 'E4', 'A4', 'E4'],   pluck: ['E5', null, 'Fs5', 'A5', 'Fs5', null, 'E5', null],  flute: 'E5' },
  { bass: 'D3',  arp: ['D4', 'A4', 'D5', 'A4'],   pluck: ['D5', null, null, 'B4', 'A4', null, null, null],    flute: 'D5' },
  { bass: 'Fs3', arp: ['Fs3', 'D4', 'A4', 'Fs4'], pluck: ['A4', 'B4', 'D5', null, 'E5', null, 'Fs5', null],   flute: null },
  { bass: 'E3',  arp: ['E3', 'B3', 'E4', 'A4'],   pluck: ['E5', null, 'D5', 'B4', 'A4', null, 'Fs4', null],   flute: 'B4' },
  { bass: 'A3',  arp: ['A3', 'E4', 'B4', 'A4'],   pluck: ['A4', null, 'B4', 'D5', 'E5', null, 'D5', null],    flute: null },
  { bass: 'D3',  arp: ['D4', 'Fs4', 'A4', 'D5'],  pluck: ['D5', null, null, null, 'A4', null, null, null],     flute: 'A4' }
];

export class GuzhengAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.bgmEnabled = true;
    this.master = null;
    this.bgmBus = null;
    this.sfxBus = null;
    this.delay = null;
    this.sfxDelay = null;
    this.rainGain = null;
    this.noteIdx = 0;
    this.bgmTimer = null;
    this.stepIdx = 0;

    // Gracefully unlock peaceful Jiangnan BGM on first user gesture
    if (typeof window !== 'undefined') {
      const autoStart = () => {
        if (this.bgmEnabled || this.enabled) this.init();
      };
      window.addEventListener('pointerdown', autoStart, { once: true });
      window.addEventListener('keydown', autoStart, { once: true });
    }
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

    this.bgmBus = this.ctx.createGain();
    this.bgmBus.gain.value = this.bgmEnabled ? 1.0 : 0.0;
    this.bgmBus.connect(this.master);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.enabled ? 1.0 : 0.0;
    this.sfxBus.connect(this.master);

    // Misty water-pavilion echo delay bus (BGM)
    this.delay = this.ctx.createDelay(0.8);
    this.delay.delayTime.value = 0.44;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.34;
    const damp = this.ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 1550;
    this.delay.connect(damp);
    damp.connect(fb);
    fb.connect(this.delay);
    damp.connect(this.bgmBus);

    // Echo delay for interactive Guzheng plucks (SFX)
    this.sfxDelay = this.ctx.createDelay(0.8);
    this.sfxDelay.delayTime.value = 0.4;
    const sfb = this.ctx.createGain();
    sfb.gain.value = 0.3;
    const sdamp = this.ctx.createBiquadFilter();
    sdamp.type = 'lowpass';
    sdamp.frequency.value = 1650;
    this.sfxDelay.connect(sdamp);
    sdamp.connect(sfb);
    sfb.connect(this.sfxDelay);
    sdamp.connect(this.sfxBus);

    // Subtle soft rain / brook background noise bed (silent unless rain mood is active)
    const bufLen = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const w = Math.random() * 2 - 1;
      ch[i] = (last + 0.03 * w) / 1.03;
      last = ch[i];
      ch[i] *= 2.2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.6;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;

    src.connect(filter);
    filter.connect(this.rainGain);
    this.rainGain.connect(this.sfxBus);
    src.start();

    this._startJiangnanBGM();
  }

  _startJiangnanBGM() {
    if (this.bgmTimer) return;
    this.bgmTimer = setInterval(() => {
      if (!this.ctx || !this.bgmEnabled || this.ctx.state !== 'running') return;
      const bar = JIANGNAN_PHRASES[Math.floor(this.stepIdx / 8) % JIANGNAN_PHRASES.length];
      const sub = this.stepIdx % 8;
      const now = this.ctx.currentTime + 0.02;

      // Deep resonant Guzheng open bass string on beat 1
      if (sub === 0) {
        const bf = GUZHENG_NOTES[bar.bass];
        if (bf) this._synthGuzheng(bf, now, 2.6, 0.12, 1100);
        // Occasional gentle pentatonic glissando flourish every 4th bar
        if (Math.floor(this.stepIdx / 8) % 4 === 0) {
          ['D4', 'E4', 'Fs4', 'A4', 'D5'].forEach((n, i) => {
            this._synthGuzheng(GUZHENG_NOTES[n], now + i * 0.045, 1.35, 0.045, 2100);
          });
        }
        // Airy Dongxiao bamboo flute phrase
        if (bar.flute && GUZHENG_NOTES[bar.flute]) {
          this._synthXiaoFlute(GUZHENG_NOTES[bar.flute], now + 0.15, 2.5, 0.055);
        }
      }

      // Soft rippling Guzheng accompaniment arpeggio on beats 0, 2, 4, 6
      if (sub % 2 === 0) {
        const arpNote = bar.arp[sub / 2];
        if (arpNote && GUZHENG_NOTES[arpNote]) {
          this._synthGuzheng(GUZHENG_NOTES[arpNote], now, 1.5, 0.052, 1700);
        }
      }

      // Main lyrical Guzheng melody note
      const mel = bar.pluck[sub];
      if (mel && GUZHENG_NOTES[mel]) {
        this._synthGuzheng(GUZHENG_NOTES[mel], now, 1.75, 0.095, 2400);
      }

      this.stepIdx = (this.stepIdx + 1) % (JIANGNAN_PHRASES.length * 8);
    }, 440);
  }

  _synthGuzheng(freq, t, dur, vol, cutoff, isSfx = false) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    // Delicate authentic string pitch settling (微揉弦)
    osc1.frequency.setValueAtTime(freq * 1.006, t);
    osc1.frequency.exponentialRampToValueAtTime(freq, t + 0.055);
    osc2.frequency.setValueAtTime(freq * 2.0, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t);
    filter.frequency.exponentialRampToValueAtTime(380, t + dur * 0.8);

    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    const bus = isSfx ? this.sfxBus : this.bgmBus;
    const del = isSfx ? this.sfxDelay : this.delay;
    g.connect(bus);
    if (del) g.connect(del);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);
  }

  _synthXiaoFlute(freq, t, dur, vol) {
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.992, t);
    osc.frequency.linearRampToValueAtTime(freq, t + 0.25);

    // Gentle bamboo flute vibrato
    lfo.type = 'sine';
    lfo.frequency.value = 4.6;
    lfoGain.gain.value = freq * 0.005;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'lowpass';
    filter.frequency.value = 1800;

    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.45);
    g.gain.setValueAtTime(vol * 0.85, t + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.bgmBus);
    if (this.delay) g.connect(this.delay);

    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);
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

  setRainAmbiance(intensity) {
    if (!this.rainGain || !this.ctx) return;
    this.rainGain.gain.setTargetAtTime(intensity * 0.14, this.ctx.currentTime, 0.4);
  }

  playPluck(level = 1, isBridge = false) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const idx = (this.noteIdx + level + (isBridge ? 2 : 0)) % PENTATONIC.length;
    this.noteIdx = (this.noteIdx + 1) % PENTATONIC.length;
    const freq = PENTATONIC[idx];
    this._synthGuzheng(freq, t, 1.3, 0.22, 2600, true);
  }

  playSplash() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.14);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  playMoodBell() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [369.99, 587.33].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.08);
      g.gain.setValueAtTime(0.12, t + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 1.3);
      osc.connect(g);
      g.connect(this.sfxBus);
      if (this.sfxDelay) g.connect(this.sfxDelay);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 1.35);
    });
  }
}
