/**
 * Studio-Grade Procedural Automotive WebAudio Engine (Dual-Bus: bgmBus + sfxBus)
 * - Realistic Italian V10 combustion harmonics (0.5x, 1x, 2x, 2.5x, 3x, 5x)
 *   through asymmetric WaveShaperNode exhaust saturation + warm exhaust formant EQ
 * - True procedural stereo Stone Tunnel ConvolverNode impulse response (1.35s)
 * - Cockpit vs Exterior acoustic filtering (warmer cabin sound inside, open roar outside)
 * - Warm, Muscular Cinema-Grade N2O Boost Audio (zero harsh high-freq whistles or static!):
 *   Pink-noise filtered low-end jet surge + deep sub-bass ignition whoomph + warm V10 torque swell
 *   + velvety low-mid wastegate exhale & chesty muffled exhaust overrun pops
 * - Realistic Doppler pink-noise wind-rush pass-by SFX for traffic overtakes
 * - Warm Mediterranean Golden-Hour Rhodes & Acoustic Pluck BGM
 */
export function createCoastalAudio() {
  let ctx = null;
  let masterGain = null;
  let bgmBus = null;
  let sfxBus = null;
  let pinkNoiseBuf = null;

  let bgmEnabled = true;
  let sfxEnabled = true;
  let initialized = false;

  // Engine combustion stack
  let oscHalf = null;
  let oscFund = null;
  let oscHarm2 = null;
  let oscHarm25 = null;
  let oscHarm3 = null;
  let oscShriek = null;
  let shriekGain = null;
  let engineLowpass = null;
  let cabinFilter = null;
  let engineOutGain = null;

  // Exhaust growl rumble layer
  let exhaustRumbleGain = null;
  let exhaustRumbleFilter = null;

  // Warm N2O Boost layers (deep sub-torque + silky low-passed pink-noise jet afterburner)
  let boostSubOsc = null;
  let boostSubGain = null;
  let nitroJetGain = null;
  let nitroJetFilter = null;

  // Tunnel reverb (true ConvolverNode)
  let tunnelSendGain = null;

  // Tire, road & coastal wind layers
  let roadGain = null;
  let roadFilter = null;
  let windGain = null;
  let windFilter = null;
  let tireGain = null;
  let tireFilter1 = null;
  let tireFilter2 = null;

  // Dynamic transition trackers
  let prevBoosting = false;
  let prevThrottle = 0;
  let crackleCooldown = 0;

  // BGM sequencer state
  let bgmTimer = 0;
  let bgmStep = 0;

  function makeExhaustSaturationCurve(amount = 2.6) {
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      const biased = x + 0.12 * x * x;
      curve[i] = Math.tanh(biased * amount) / Math.tanh(amount);
    }
    return curve;
  }

  /**
   * Generate silky Pink Noise (-3 dB/octave via Paul Kellet filter)
   * Eliminates harsh high-frequency white-noise static hiss across all wind, exhaust & N2O effects.
   */
  function createPinkNoiseBuffer(audioCtx, seconds = 3) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const out = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buf;
  }

  function createTunnelImpulseResponse(audioCtx) {
    const sr = audioCtx.sampleRate;
    const len = Math.floor(sr * 1.25);
    const buf = audioCtx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      const earlyMs = ch === 0 ? [18, 44, 76, 115, 168] : [24, 52, 88, 130, 184];
      for (let e = 0; e < earlyMs.length; e++) {
        const idx = Math.floor((earlyMs[e] / 1000) * sr);
        if (idx < len) data[idx] += (0.48 / (e + 1)) * (e % 2 === 0 ? 1 : -0.82);
      }
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.85) * 0.44;
        const white = Math.random() * 2 - 1;
        lp = lp * 0.78 + white * 0.22;
        data[i] += lp * env;
      }
    }
    return buf;
  }

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 14;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.008;
      comp.release.value = 0.15;

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.9;
      masterGain.connect(comp);
      comp.connect(ctx.destination);

      bgmBus = ctx.createGain();
      bgmBus.gain.value = bgmEnabled ? 0.34 : 0.0;
      bgmBus.connect(masterGain);

      sfxBus = ctx.createGain();
      sfxBus.gain.value = sfxEnabled ? 0.88 : 0.0;
      sfxBus.connect(masterGain);

      pinkNoiseBuf = createPinkNoiseBuffer(ctx, 3);
      setupMechanicalEngine();
      initialized = true;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return true;
  }

  function setupMechanicalEngine() {
    // 1. V10 Firing-Order Harmonic Stack
    const engineSummer = ctx.createGain();
    engineSummer.gain.value = 0.56;

    const addOsc = (type, gainVal) => {
      const o = ctx.createOscillator();
      o.type = type;
      const g = ctx.createGain();
      g.gain.value = gainVal;
      o.connect(g);
      g.connect(engineSummer);
      o.start();
      return { o, g };
    };

    oscHalf = addOsc('sine', 0.46).o;       // 0.5x deep warm crank rumble
    oscFund = addOsc('sawtooth', 0.36).o;   // 1.0x primary firing frequency
    oscHarm2 = addOsc('sawtooth', 0.24).o;  // 2.0x header richness
    oscHarm25 = addOsc('triangle', 0.18).o; // 2.5x signature V10 odd-bank wail
    oscHarm3 = addOsc('triangle', 0.12).o;  // 3.0x mechanical edge
    const sh = addOsc('sawtooth', 0.0);     // 5.0x high-RPM shriek (tamed warm)
    oscShriek = sh.o;
    shriekGain = sh.g;

    // Warm mechanical combustion rumble (low-passed pink noise)
    const exNoise = ctx.createBufferSource();
    exNoise.buffer = pinkNoiseBuf;
    exNoise.loop = true;
    exhaustRumbleFilter = ctx.createBiquadFilter();
    exhaustRumbleFilter.type = 'bandpass';
    exhaustRumbleFilter.frequency.value = 165;
    exhaustRumbleFilter.Q.value = 1.1;
    exhaustRumbleGain = ctx.createGain();
    exhaustRumbleGain.gain.value = 0.22;
    exNoise.connect(exhaustRumbleFilter);
    exhaustRumbleFilter.connect(exhaustRumbleGain);
    exhaustRumbleGain.connect(engineSummer);
    exNoise.start();

    // Warm Asymmetric Exhaust Saturation WaveShaper
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeExhaustSaturationCurve(2.6);
    shaper.oversample = '2x';

    // Dual Warm Exhaust Formant Resonators
    const formantLow = ctx.createBiquadFilter();
    formantLow.type = 'peaking';
    formantLow.frequency.value = 195;
    formantLow.Q.value = 1.1;
    formantLow.gain.value = 5.5;

    const formantMid = ctx.createBiquadFilter();
    formantMid.type = 'peaking';
    formantMid.frequency.value = 640;
    formantMid.Q.value = 1.4;
    formantMid.gain.value = 3.2;

    engineLowpass = ctx.createBiquadFilter();
    engineLowpass.type = 'lowpass';
    engineLowpass.frequency.value = 620;
    engineLowpass.Q.value = 1.1;

    cabinFilter = ctx.createBiquadFilter();
    cabinFilter.type = 'lowpass';
    cabinFilter.frequency.value = 2200;
    cabinFilter.Q.value = 0.65;

    engineOutGain = ctx.createGain();
    engineOutGain.gain.value = 0.11;

    engineSummer.connect(shaper);
    shaper.connect(formantLow);
    formantLow.connect(formantMid);
    formantMid.connect(engineLowpass);
    engineLowpass.connect(cabinFilter);
    cabinFilter.connect(engineOutGain);
    engineOutGain.connect(sfxBus);

    // 2. True Procedural Stereo Stone Tunnel ConvolverNode Bus
    tunnelSendGain = ctx.createGain();
    tunnelSendGain.gain.value = 0.0;
    const convolver = ctx.createConvolver();
    convolver.buffer = createTunnelImpulseResponse(ctx);

    const tunnelTone = ctx.createBiquadFilter();
    tunnelTone.type = 'lowpass';
    tunnelTone.frequency.value = 1350;

    engineOutGain.connect(tunnelSendGain);
    tunnelSendGain.connect(convolver);
    convolver.connect(tunnelTone);
    tunnelTone.connect(sfxBus);

    // 3. Warm Muscular N2O Overboost Layer (ZERO harsh high-freq screech!)
    // Deep resonant sub-torque swell + velvety low-passed pink-noise jet afterburner
    boostSubOsc = ctx.createOscillator();
    boostSubOsc.type = 'triangle';
    boostSubOsc.frequency.value = 72;
    const boostSubLP = ctx.createBiquadFilter();
    boostSubLP.type = 'lowpass';
    boostSubLP.frequency.value = 180;
    boostSubGain = ctx.createGain();
    boostSubGain.gain.value = 0.0;
    boostSubOsc.connect(boostSubLP);
    boostSubLP.connect(boostSubGain);
    boostSubGain.connect(sfxBus);
    boostSubGain.connect(tunnelSendGain);
    boostSubOsc.start();

    const nitroNoise = ctx.createBufferSource();
    nitroNoise.buffer = pinkNoiseBuf;
    nitroNoise.loop = true;
    nitroJetFilter = ctx.createBiquadFilter();
    nitroJetFilter.type = 'lowpass';
    nitroJetFilter.frequency.value = 460;
    nitroJetFilter.Q.value = 1.6;
    nitroJetGain = ctx.createGain();
    nitroJetGain.gain.value = 0.0;
    nitroNoise.connect(nitroJetFilter);
    nitroJetFilter.connect(nitroJetGain);
    nitroJetGain.connect(sfxBus);
    nitroJetGain.connect(tunnelSendGain);
    nitroNoise.start();

    // 4. Asphalt Tire Roll + Silky Pink-Noise Wind Rush
    const roadNoise = ctx.createBufferSource();
    roadNoise.buffer = pinkNoiseBuf;
    roadNoise.loop = true;
    roadFilter = ctx.createBiquadFilter();
    roadFilter.type = 'lowpass';
    roadFilter.frequency.value = 200;
    roadGain = ctx.createGain();
    roadGain.gain.value = 0.0;
    roadNoise.connect(roadFilter);
    roadFilter.connect(roadGain);
    roadGain.connect(sfxBus);
    roadNoise.start();

    const windNoise = ctx.createBufferSource();
    windNoise.buffer = pinkNoiseBuf;
    windNoise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.65;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    windNoise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(sfxBus);
    windNoise.start();

    // 5. Dual-Band Realistic Rubber Tire Cornering Scrub
    const tireNoise = ctx.createBufferSource();
    tireNoise.buffer = pinkNoiseBuf;
    tireNoise.loop = true;
    tireFilter1 = ctx.createBiquadFilter();
    tireFilter1.type = 'bandpass';
    tireFilter1.frequency.value = 840;
    tireFilter1.Q.value = 3.6;
    tireFilter2 = ctx.createBiquadFilter();
    tireFilter2.type = 'bandpass';
    tireFilter2.frequency.value = 1380;
    tireFilter2.Q.value = 4.2;
    tireGain = ctx.createGain();
    tireGain.gain.value = 0.0;
    tireNoise.connect(tireFilter1);
    tireNoise.connect(tireFilter2);
    tireFilter1.connect(tireGain);
    tireFilter2.connect(tireGain);
    tireGain.connect(sfxBus);
    tireNoise.start();
  }

  function playNote(freq, dur, type, vol, targetBus, attack = 0.02, cutoff = 2200) {
    if (!ctx || !targetBus) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoff, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filt);
    filt.connect(g);
    g.connect(targetBus);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  // Sunlit Mediterranean Golden-Hour Rhodes & Acoustic Groove
  const CHORDS = [
    [174.61, 220.0, 261.63, 329.63],
    [164.81, 196.0, 246.94, 293.66],
    [146.83, 174.61, 220.0, 329.63],
    [130.81, 164.81, 196.0, 246.94]
  ];
  const ARP_NOTES = [523.25, 659.25, 587.33, 440.0, 493.88, 659.25, 783.99, 659.25];

  function stepBGM() {
    if (!ctx || !bgmEnabled || ctx.state !== 'running') return;
    const bar = Math.floor(bgmStep / 8) % CHORDS.length;
    const beat = bgmStep % 8;
    const chord = CHORDS[bar];

    if (beat === 0) {
      for (const n of chord) {
        playNote(n, 2.3, 'triangle', 0.08, bgmBus, 0.09, 1250);
      }
      playNote(chord[0] * 0.5, 1.45, 'sine', 0.2, bgmBus, 0.03, 460);
    } else if (beat === 4) {
      playNote(chord[0] * 0.5, 0.9, 'sine', 0.14, bgmBus, 0.03, 460);
    }

    if (beat % 2 === 0 || beat === 5) {
      const note = ARP_NOTES[(bar * 2 + beat) % ARP_NOTES.length];
      playNote(note, 0.62, 'sine', 0.048, bgmBus, 0.015, 2000);
    }

    if (beat === 0 || beat === 4) {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(102, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(bgmBus);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    bgmStep++;
  }

  /**
   * Warm, chesty Exhaust Overrun Burble Pops (140-230 Hz, mellow & authentic)
   */
  function playOverrunCrackle(pops = 2) {
    if (!ensureContext() || !sfxEnabled || !pinkNoiseBuf) return;
    const now = ctx.currentTime;
    for (let i = 0; i < pops; i++) {
      const delay = i * (0.068 + Math.random() * 0.045);
      const src = ctx.createBufferSource();
      src.buffer = pinkNoiseBuf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(155 + Math.random() * 75, now + delay);
      lp.Q.value = 1.2;

      const g = ctx.createGain();
      const peak = 0.24 - i * 0.05;
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(Math.max(0.08, peak), now + delay + 0.009);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.085);

      src.connect(lp);
      lp.connect(g);
      g.connect(sfxBus);
      if (tunnelSendGain) g.connect(tunnelSendGain);
      src.start(now + delay);
      src.stop(now + delay + 0.1);
    }
  }

  /**
   * Warm, Velvety Low-Mid Wastegate Exhale on N2O Lift-Off (never shrill!)
   */
  function playTurboFlutter() {
    if (!ensureContext() || !sfxEnabled || !pinkNoiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = pinkNoiseBuf;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(720, now);
    lp.frequency.exponentialRampToValueAtTime(220, now + 0.24);
    lp.Q.value = 1.8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    src.connect(lp);
    lp.connect(g);
    g.connect(sfxBus);
    if (tunnelSendGain) g.connect(tunnelSendGain);
    src.start(now);
    src.stop(now + 0.28);
  }

  /**
   * Cinematic Deep N2O Ignition "WHOOMPH!" (Sub-bass punch + warm low-pass induction swell)
   */
  function playNitroEngage() {
    if (!ensureContext() || !sfxEnabled || !pinkNoiseBuf) return;
    const now = ctx.currentTime;

    // 1. Warm chesty sub-bass ignition punch (112 Hz -> 48 Hz)
    const punchOsc = ctx.createOscillator();
    punchOsc.type = 'sine';
    punchOsc.frequency.setValueAtTime(112, now);
    punchOsc.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    const punchGain = ctx.createGain();
    punchGain.gain.setValueAtTime(0.001, now);
    punchGain.gain.linearRampToValueAtTime(0.28, now + 0.022);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    punchOsc.connect(punchGain);
    punchGain.connect(sfxBus);
    if (tunnelSendGain) punchGain.connect(tunnelSendGain);
    punchOsc.start(now);
    punchOsc.stop(now + 0.36);

    // 2. Silky warm low-pass intake rush (260 -> 880 -> 440 Hz, ZERO harsh hiss)
    const src = ctx.createBufferSource();
    src.buffer = pinkNoiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, now);
    lp.frequency.linearRampToValueAtTime(880, now + 0.14);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.36);
    lp.Q.value = 1.5;

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.22, now + 0.045);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    src.connect(lp);
    lp.connect(ng);
    ng.connect(sfxBus);
    if (tunnelSendGain) ng.connect(tunnelSendGain);
    src.start(now);
    src.stop(now + 0.4);
  }

  function update(dt, state) {
    if (!initialized || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (crackleCooldown > 0) crackleCooldown -= dt;

    // Detect N2O engagement & smooth lift-off exhale + warm exhaust burble
    const boosting = Boolean(state.boosting);
    if (boosting && !prevBoosting) {
      playNitroEngage();
    } else if (!boosting && prevBoosting) {
      playTurboFlutter();
      playOverrunCrackle(2);
    }
    prevBoosting = boosting;

    // Throttle lift-off at high RPM triggers mellow exhaust burble
    if (prevThrottle > 0.6 && state.throttle < 0.15 && state.rpm > 5200 && crackleCooldown <= 0) {
      crackleCooldown = 1.3;
      playOverrunCrackle(2);
    }
    prevThrottle = state.throttle;

    // Authentic V10 Firing Frequency
    const rpmClamped = Math.max(900, Math.min(8800, state.rpm || 1200));
    const rpmNorm = (rpmClamped - 900) / 7600;
    const fundHz = 42 + rpmNorm * 162 + (boosting ? 10 : 0);

    oscHalf.frequency.setTargetAtTime(fundHz * 0.5, now, 0.028);
    oscFund.frequency.setTargetAtTime(fundHz, now, 0.025);
    oscHarm2.frequency.setTargetAtTime(fundHz * 1.995, now, 0.025);
    oscHarm25.frequency.setTargetAtTime(fundHz * 2.505, now, 0.025);
    oscHarm3.frequency.setTargetAtTime(fundHz * 3.0, now, 0.028);
    oscShriek.frequency.setTargetAtTime(fundHz * 4.98, now, 0.028);

    // Smooth Italian V10 upper harmonic bloom above 5200 RPM (tamed so never harsh)
    const shriekLevel = Math.max(0, (rpmNorm - 0.48) / 0.52) * 0.11 * (0.55 + state.throttle * 0.45);
    shriekGain.gain.setTargetAtTime(shriekLevel, now, 0.04);

    const load = 0.28 + state.throttle * 0.72 + (boosting ? 0.38 : 0);
    const isCockpit = state.cameraMode === 'cockpit';

    // Engine lowpass & Cockpit-vs-Exterior acoustic cabin isolation
    const lpfHz = 300 + rpmNorm * 1950 * load + (boosting ? 320 : 0);
    engineLowpass.frequency.setTargetAtTime(lpfHz, now, 0.035);
    cabinFilter.frequency.setTargetAtTime(isCockpit ? 1400 : 3800, now, 0.08);

    const engVol = (0.075 + rpmNorm * 0.12 * load) * (isCockpit ? 0.88 : 1.02);
    engineOutGain.gain.setTargetAtTime(engVol, now, 0.04);

    // Warm chesty exhaust rumble swells warmly during N2O!
    exhaustRumbleFilter.frequency.setTargetAtTime(135 + rpmNorm * 320 + (boosting ? 60 : 0), now, 0.045);
    exhaustRumbleGain.gain.setTargetAtTime(0.12 + load * 0.20 + (boosting ? 0.14 : 0), now, 0.045);

    // True ConvolverNode Stone Tunnel Reverb
    const tf = Math.max(0, Math.min(1, state.tunnelFactor || 0));
    tunnelSendGain.gain.setTargetAtTime(tf * 0.95, now, 0.08);

    // Continuous Warm N2O Jet Thrust (Deep sub-torque + silky low-pass pink noise at 420-680 Hz!)
    boostSubOsc.frequency.setTargetAtTime(56 + rpmNorm * 46, now, 0.06);
    boostSubGain.gain.setTargetAtTime(boosting ? 0.16 : 0.0, now, 0.08);

    nitroJetFilter.frequency.setTargetAtTime(isCockpit ? 380 + rpmNorm * 220 : 480 + rpmNorm * 320, now, 0.07);
    nitroJetGain.gain.setTargetAtTime(boosting ? (isCockpit ? 0.15 : 0.21) : 0.0, now, 0.08);

    // Asphalt roll + Quadratic Speed Wind Rush (pink noise = smooth air, never harsh)
    const speedNorm = Math.min(1, (state.speedMs || 0) / 78);
    roadGain.gain.setTargetAtTime(speedNorm * (isCockpit ? 0.07 : 0.11), now, 0.08);
    roadFilter.frequency.setTargetAtTime(160 + speedNorm * 220, now, 0.08);

    const windPower = speedNorm * speedNorm;
    windGain.gain.setTargetAtTime(windPower * (isCockpit ? 0.06 : 0.14), now, 0.08);
    windFilter.frequency.setTargetAtTime(isCockpit ? 320 + speedNorm * 340 : 420 + speedNorm * 680, now, 0.08);

    // Dual-band realistic rubber tire cornering scrub
    const driftMag = Math.abs(state.driftAngle || 0);
    const driftVol = Math.max(0, Math.min(0.14, (driftMag - 0.055) * 0.62 * speedNorm));
    tireGain.gain.setTargetAtTime(driftVol, now, 0.045);
    tireFilter1.frequency.setTargetAtTime(800 + speedNorm * 280, now, 0.05);
    tireFilter2.frequency.setTargetAtTime(1320 + speedNorm * 360, now, 0.05);

    // Step BGM at ~108 BPM eighth notes
    bgmTimer += dt;
    if (bgmTimer >= 0.278) {
      bgmTimer -= 0.278;
      stepBGM();
    }
  }

  function playShiftPop(isUpshift = true) {
    if (!ensureContext() || !sfxEnabled || !pinkNoiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = pinkNoiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isUpshift ? 240 : 310, now);
    bp.frequency.exponentialRampToValueAtTime(95, now + 0.095);
    bp.Q.value = 1.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isUpshift ? 0.26 : 0.22, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.115);

    src.connect(bp);
    bp.connect(g);
    g.connect(sfxBus);
    if (tunnelSendGain) g.connect(tunnelSendGain);
    src.start(now);
    src.stop(now + 0.13);

    if (!isUpshift) {
      playOverrunCrackle(2);
    }
  }

  function playNearMiss(isOncoming) {
    if (!ensureContext() || !sfxEnabled || !pinkNoiseBuf) return;
    const now = ctx.currentTime;
    // Authentic warm Doppler aerodynamic wind-pressure pass-by swoosh
    const src = ctx.createBufferSource();
    src.buffer = pinkNoiseBuf;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(isOncoming ? 980 : 660, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 0.28);
    lp.Q.value = 1.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isOncoming ? 0.36 : 0.26, now + 0.055);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

    src.connect(lp);
    lp.connect(g);
    g.connect(sfxBus);
    if (tunnelSendGain) g.connect(tunnelSendGain);
    src.start(now);
    src.stop(now + 0.33);

    // Subtle warm GT telemetry confirmation harmonic
    playNote(isOncoming ? 880 : 659.25, 0.16, 'sine', 0.055, sfxBus, 0.008, 2200);
  }

  function playCheckpoint() {
    if (!ensureContext() || !sfxEnabled) return;
    playNote(587.33, 0.22, 'triangle', 0.11, sfxBus, 0.01, 2200);
    setTimeout(() => {
      if (ctx && sfxEnabled) playNote(880.0, 0.28, 'triangle', 0.13, sfxBus, 0.01, 2400);
    }, 85);
  }

  function playBump() {
    if (!ensureContext() || !sfxEnabled) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(94, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  function setBgmEnabled(val) {
    bgmEnabled = Boolean(val);
    ensureContext();
    if (bgmBus && ctx) {
      bgmBus.gain.setTargetAtTime(bgmEnabled ? 0.34 : 0.0, ctx.currentTime, 0.06);
    }
    return bgmEnabled;
  }

  function setSfxEnabled(val) {
    sfxEnabled = Boolean(val);
    ensureContext();
    if (sfxBus && ctx) {
      sfxBus.gain.setTargetAtTime(sfxEnabled ? 0.88 : 0.0, ctx.currentTime, 0.05);
    }
    return sfxEnabled;
  }

  return {
    unlock: ensureContext,
    update,
    playShiftPop,
    playNitroEngage,
    playTurboFlutter,
    playOverrunCrackle,
    playNearMiss,
    playCheckpoint,
    playBump,
    setBgmEnabled,
    setSfxEnabled,
    isBgmEnabled: () => bgmEnabled,
    isSfxEnabled: () => sfxEnabled
  };
}
