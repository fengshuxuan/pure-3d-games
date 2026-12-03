import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { MOODS, MOOD_ORDER, createSkyDome, createCoastalOcean } from './shaders.js';
import { createCoastalEnvMap } from './textures.js';
import {
  buildCoastalTrack,
  ROAD_HALF,
  LANE_CENTERS,
  CHECKPOINT_US,
  TUNNELS
} from './track.js';
import { createPlayerSupercar } from './car.js';
import { createTrafficSystem } from './traffic.js';
import { createCoastalAudio } from './audio.js';

const CAMERA_MODES = [
  { id: 'cockpit', label: '驾驶舱' },
  { id: 'chase', label: '追尾' },
  { id: 'hood', label: '引擎盖' },
  { id: 'cinematic', label: '海岸航拍' }
];

const GEAR_MAX_KMH = [0, 62, 108, 154, 204, 252, 305];

// DOM References
const container = document.getElementById('canvas-container');
const speedLinesEl = document.getElementById('speed-lines');
const scoreEl = document.getElementById('score-val');
const distEl = document.getElementById('dist-val');
const overtakeEl = document.getElementById('overtake-val');
const locationEl = document.getElementById('location-label');
const timerEl = document.getElementById('timer-label');
const toastEl = document.getElementById('event-toast');
const speedEl = document.getElementById('speed-val');
const gearEl = document.getElementById('gear-val');
const rpmFillEl = document.getElementById('rpm-fill');
const boostFillEl = document.getElementById('boost-fill');
const tunnelTagEl = document.getElementById('tunnel-tag');

const btnMode = document.getElementById('btn-mode');
const btnCamera = document.getElementById('btn-camera');
const btnMood = document.getElementById('btn-mood');
const btnAi = document.getElementById('btn-ai');
const btnBgm = document.getElementById('btn-bgm');
const btnSfx = document.getElementById('btn-sfx');
const btnReset = document.getElementById('btn-reset');
const swatches = Array.from(document.querySelectorAll('.swatch'));

const modalOverlay = document.getElementById('modal-overlay');
const modalTitle = document.getElementById('modal-title');
const modalDesc = document.getElementById('modal-desc');
const modalStats = document.getElementById('modal-stats');
const statScore = document.getElementById('stat-score');
const statOvertakes = document.getElementById('stat-overtakes');
const statTopSpeed = document.getElementById('stat-topspeed');
const btnStartSprint = document.getElementById('btn-start-sprint');
const btnStartCruise = document.getElementById('btn-start-cruise');
const btnStartAi = document.getElementById('btn-start-ai');

// 1. Renderer, Scene, Camera, Postprocessing
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
function pixelRatio(w,h) {
  return Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(2304000 / Math.max(1,w*h)));
}
renderer.setPixelRatio(pixelRatio(window.innerWidth,window.innerHeight));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = MOODS.sunset.exposure;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
let currentMoodIdx = 0;
let currentMood = MOODS[MOOD_ORDER[currentMoodIdx]];
scene.fog = new THREE.FogExp2(currentMood.fogColor, currentMood.fogDensity);

const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.045, 3600);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.26, // tasteful realistic sunset specular & taillight bloom
  0.38,
  0.88
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Lighting
const hemiLight = new THREE.HemisphereLight(
  currentMood.hemiSky,
  currentMood.hemiGround,
  currentMood.hemiIntensity
);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(currentMood.sunLightColor, currentMood.sunLightIntensity);
sunLight.position.copy(currentMood.sunDir).multiplyScalar(320);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 700;
const dCam = 120;
sunLight.shadow.camera.left = -dCam;
sunLight.shadow.camera.right = dCam;
sunLight.shadow.camera.top = dCam;
sunLight.shadow.camera.bottom = -dCam;
scene.add(sunLight);
scene.add(sunLight.target);

// Sky, Ocean, Environment PMREM
const sky = createSkyDome(currentMood);
scene.add(sky.mesh);

const track = buildCoastalTrack(scene);
const ocean = createCoastalOcean(currentMood, track);
scene.add(ocean.mesh);

let envRT = createCoastalEnvMap(renderer, currentMood);
scene.environment = envRT.texture;
// r167 uses scene.environmentIntensity unless a material has an explicit envMap.
track.roadMaterial.envMap = envRT.texture;

// Track, Car, Traffic, Audio
const traffic = createTrafficSystem(scene, track);
const audio = createCoastalAudio();

// 2. Game & Vehicle Simulation State
const keys = {};
let cameraIdx = 0; // Start in First-Person Cockpit View!
let started = false;
let gameOver = false;
let toastTimer = 0;

const state = {
  cameraMode: CAMERA_MODES[cameraIdx].id,
  mood: currentMood.id,
  mode: 'sprint', // 'sprint' | 'cruise'
  aiEnabled: false,
  s: 8,
  lat: LANE_CENTERS.forwardInner,
  latVel: 0,
  speedMs: 32,
  speedKmh: 115,
  topSpeedKmh: 0,
  steerInput: 0,
  steerSmooth: 0,
  throttle: 0,
  brake: 0,
  driftAngle: 0,
  gear: 3,
  rpm: 3800,
  shiftFlash: 0,
  boost: 1.0,
  boosting: false,
  boostPressure: 0,
  inTunnel: false,
  tunnelFactor: 0,
  headlightsAuto: currentMood.headlightsAuto,
  score: 0,
  overtakes: 0,
  combo: 1,
  comboTimer: 0,
  distanceM: 0,
  sprintTime: 55.0,
  lastCheckpointIdx: 0,
  bumpCooldown: 0,
  aiTargetLane: LANE_CENTERS.forwardInner
};
const playerCar = createPlayerSupercar(scene, track, state);
let aiBurstLeft = 0;
let aiBoostCooldown = 0;
let boostNeedsRelease = false;

// Camera smooth chase trackers
const chasePos = new THREE.Vector3();
const chaseLook = new THREE.Vector3();
let chaseInitialized = false;

function showToast(text, duration = 1.65) {
  toastEl.textContent = text;
  toastEl.classList.remove('hidden');
  toastTimer = duration;
}

function applyMood(moodKey) {
  const idx = MOOD_ORDER.indexOf(moodKey);
  currentMoodIdx = idx >= 0 ? idx : 0;
  currentMood = MOODS[MOOD_ORDER[currentMoodIdx]];
  state.mood = currentMood.id;

  scene.fog.color.copy(currentMood.fogColor);
  scene.fog.density = currentMood.fogDensity;

  hemiLight.color.copy(currentMood.hemiSky);
  hemiLight.groundColor.copy(currentMood.hemiGround);
  hemiLight.intensity = currentMood.hemiIntensity;

  sunLight.color.copy(currentMood.sunLightColor);
  sunLight.intensity = currentMood.sunLightIntensity;

  sky.uniforms.uSunDir.value.copy(currentMood.sunDir);
  sky.uniforms.uZenith.value.copy(currentMood.skyZenith);
  sky.uniforms.uMid.value.copy(currentMood.skyMid);
  sky.uniforms.uHorizon.value.copy(currentMood.skyHorizon);
  sky.uniforms.uSunColor.value.copy(currentMood.sunColor);
  sky.uniforms.uSunGlow.value.copy(currentMood.sunGlow);

  ocean.uniforms.uSunDir.value.copy(currentMood.sunDir);
  ocean.uniforms.uSunColor.value.copy(currentMood.sunColor);
  ocean.uniforms.uZenith.value.copy(currentMood.skyZenith);
  ocean.uniforms.uMid.value.copy(currentMood.skyMid);
  ocean.uniforms.uHorizon.value.copy(currentMood.skyHorizon);
  ocean.uniforms.uDeepColor.value.copy(currentMood.oceanDeep);
  ocean.uniforms.uShallowColor.value.copy(currentMood.oceanShallow);
  ocean.uniforms.uSkyReflect.value.copy(currentMood.oceanSkyReflect);
  ocean.uniforms.uFogColor.value.copy(currentMood.fogColor);
  ocean.uniforms.uFogDensity.value = currentMood.fogDensity;

  if (envRT) envRT.dispose();
  envRT = createCoastalEnvMap(renderer, currentMood);
  scene.environment = envRT.texture;
  track.roadMaterial.envMap = envRT.texture;

  state.headlightsAuto = currentMood.headlightsAuto;
  btnMood.textContent = `天色：${currentMood.label}`;
}

function setCameraMode(idx) {
  cameraIdx = ((idx % CAMERA_MODES.length) + CAMERA_MODES.length) % CAMERA_MODES.length;
  const cm = CAMERA_MODES[cameraIdx];
  state.cameraMode = cm.id;
  btnCamera.textContent = `视角：${cm.label}`;
  playerCar.setCockpitVisibility(cm.id === 'cockpit');
  chaseInitialized = false;
}

function setMode(mode) {
  state.mode = mode;
  btnMode.textContent = mode === 'sprint' ? '模式：超车冲刺' : '模式：自由兜风';
  btnMode.classList.toggle('active', mode === 'sprint');
  if (mode === 'sprint' && state.sprintTime <= 0) {
    state.sprintTime = 55.0;
  }
}

function setAiEnabled(val) {
  state.aiEnabled = Boolean(val);
  aiBurstLeft = 0;
  aiBoostCooldown = 1.4;
  boostNeedsRelease = false;
  btnAi.textContent = state.aiEnabled ? 'AI 巡航：开' : 'AI 巡航：关';
  btnAi.classList.toggle('active', state.aiEnabled);
}

function resetRun({ mode = state.mode, ai = state.aiEnabled, startImmediately = true } = {}) {
  setMode(mode);
  setAiEnabled(ai);
  gameOver = false;
  started = startImmediately;

  playerCar.clearSkids();
  state.s = 8;
  state.lat = LANE_CENTERS.forwardInner;
  state.latVel = 0;
  state.speedMs = 24;
  state.speedKmh = 86;
  state.topSpeedKmh = 86;
  state.steerInput = 0;
  state.steerSmooth = 0;
  state.driftAngle = 0;
  state.gear = 2;
  state.rpm = 3400;
  state.shiftFlash = 0;
  state.boost = 1.0;
  state.boosting = false;
  state.boostPressure = 0;
  state.score = 0;
  state.overtakes = 0;
  state.combo = 1;
  state.comboTimer = 0;
  state.distanceM = 0;
  state.sprintTime = 55.0;
  state.lastCheckpointIdx = 0;
  state.bumpCooldown = 0;
  chaseInitialized = false;

  if (startImmediately) {
    modalOverlay.classList.add('hidden');
    audio.unlock();
  }
}

function openGameOverModal() {
  gameOver = true;
  modalTitle.textContent = '海岸冲刺完赛！';
  modalDesc.innerHTML = '落日海岸的每一公里都留下了你的引擎回响。<br />再跑一轮刷高超车积分，或者切自由兜风慢慢欣赏海岸夕阳！';
  statScore.textContent = String(Math.floor(state.score));
  statOvertakes.textContent = String(state.overtakes);
  statTopSpeed.textContent = `${Math.round(state.topSpeedKmh)} km/h`;
  modalStats.classList.remove('hidden');
  modalOverlay.classList.remove('hidden');
}

// 3. Smart AI Cruise Pilot (for opening live backdrop & AI Cruise Mode)
function computeAiControls(st, dt) {
  const candidates = [
    LANE_CENTERS.forwardOuter,
    LANE_CENTERS.forwardInner,
    LANE_CENTERS.oncomingInner,
    LANE_CENTERS.oncomingOuter
  ];

  // Score each lane for safe forward clearance & preference for scenic right lanes
  let bestLane = state.aiTargetLane;
  let bestScore = -1e9;

  for (let i = 0; i < candidates.length; i++) {
    const laneLat = candidates[i];
    let score = i < 2 ? 40 : -15; // Prefer right-side forward lanes unless overtaking
    score -= Math.abs(laneLat - state.lat) * 2.2;

    for (let j = 0; j < traffic.vehicles.length; j++) {
      const tv = traffic.vehicles[j];
      const ds = traffic.wrapDeltaS(tv.s, state.s);
      if (ds > -10 && ds < 130) {
        const lateralGap = Math.abs(tv.lat - laneLat);
        if (lateralGap < 2.55) {
          const danger = tv.dir < 0 ? 220 : 155;
          score -= (danger * (135 - Math.max(0, ds))) / 135;
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestLane = laneLat;
    }
  }

  state.aiTargetLane = bestLane;
  const latErr = bestLane - state.lat;
  const steer = Math.max(-1, Math.min(1, latErr * 0.42));

  // Ease throttle slightly on tighter corners, boost in tunnels & open straights
  const curveMag = Math.abs(st.curvature);
  const desiredKmh = started ? (curveMag > 0.0045 ? 168 : 225) : 138;
  const throttle = state.speedKmh < desiredKmh ? 0.92 : 0.3;
  const brake = state.speedKmh > desiredKmh + 22 ? 0.45 : 0;
  const clear = Math.abs(latErr) < 1.2 && !traffic.vehicles.some(v => {
    const gap = traffic.wrapDeltaS(v.s, state.s);
    return gap > -5 && gap < (v.dir < 0 ? 120 : 70) && Math.abs(v.lat - state.lat) < 2.7;
  });
  const canBoost = started && !gameOver && clear && brake === 0 &&
    (curveMag < .0022 || (st.inTunnel && curveMag < .0045));
  aiBoostCooldown = Math.max(0, aiBoostCooldown - dt);
  aiBurstLeft = canBoost ? Math.max(0, aiBurstLeft - dt) : 0;
  if (canBoost && aiBoostCooldown === 0 && state.boost >= .53 && state.speedMs > 22) {
    aiBurstLeft = st.inTunnel ? 1.45 : 1.05;
    aiBoostCooldown = aiBurstLeft + (st.inTunnel ? 5.2 : 7.4);
  }
  const boost = aiBurstLeft > 0;

  return { steer, throttle: boost ? 1 : throttle, brake, handbrake: false, boost };
}

// 4. Event Listeners & Controls
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  audio.unlock();

  if (e.code === 'KeyC') {
    setCameraMode(cameraIdx + 1);
  } else if (e.code === 'KeyM') {
    applyMood(MOOD_ORDER[(currentMoodIdx + 1) % MOOD_ORDER.length]);
  } else if (e.code === 'KeyI') {
    setAiEnabled(!state.aiEnabled);
    showToast(state.aiEnabled ? '已切换：AI 自动巡航驾驶' : '已接管：手动驾驶', 1.4);
  } else if (e.code === 'KeyR' && started) {
    resetRun({ mode: state.mode, ai: state.aiEnabled, startImmediately: true });
    showToast('车辆已重置至起点', 1.2);
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

btnMode.addEventListener('click', () => {
  audio.unlock();
  const next = state.mode === 'sprint' ? 'cruise' : 'sprint';
  setMode(next);
  showToast(next === 'sprint' ? '切换：超车冲刺模式' : '切换：自由落日兜风', 1.5);
});

btnCamera.addEventListener('click', () => {
  audio.unlock();
  setCameraMode(cameraIdx + 1);
});

btnMood.addEventListener('click', () => {
  audio.unlock();
  applyMood(MOOD_ORDER[(currentMoodIdx + 1) % MOOD_ORDER.length]);
});

btnAi.addEventListener('click', () => {
  audio.unlock();
  setAiEnabled(!state.aiEnabled);
  showToast(state.aiEnabled ? '已开启 AI 自动巡航' : '已切换手动驾驶', 1.4);
});

btnBgm.addEventListener('click', () => {
  const on = audio.setBgmEnabled(!audio.isBgmEnabled());
  btnBgm.textContent = on ? '乐 · 开' : '乐 · 关';
  btnBgm.classList.toggle('active', on);
});

btnSfx.addEventListener('click', () => {
  const on = audio.setSfxEnabled(!audio.isSfxEnabled());
  btnSfx.textContent = on ? '声 · 开' : '声 · 关';
  btnSfx.classList.toggle('active', on);
});

btnReset.addEventListener('click', () => {
  audio.unlock();
  resetRun({ mode: state.mode, ai: state.aiEnabled, startImmediately: true });
  showToast('已重新发车', 1.2);
});

for (const sw of swatches) {
  sw.addEventListener('click', () => {
    audio.unlock();
    const paintKey = sw.dataset.paint;
    playerCar.setPaint(paintKey);
    for (const other of swatches) other.classList.toggle('active', other === sw);
  });
}

btnStartSprint.addEventListener('click', () => {
  resetRun({ mode: 'sprint', ai: false, startImmediately: true });
  showToast('黄金海岸超车冲刺开始！', 1.8);
});

btnStartCruise.addEventListener('click', () => {
  resetRun({ mode: 'cruise', ai: false, startImmediately: true });
  showToast('享受自由落日兜风', 1.8);
});

btnStartAi.addEventListener('click', () => {
  resetRun({ mode: 'cruise', ai: true, startImmediately: true });
  showToast('AI 巡航赏景中 · 按 C 可切追尾/航拍视角', 2.2);
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const ratio = pixelRatio(w,h);
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h);
  composer.setPixelRatio(ratio);
  composer.setSize(w, h);
});

// Initialize default cockpit camera visibility
setCameraMode(0);

// 5. Core Frame Loop
const basisMat = new THREE.Matrix4();
const carForward = new THREE.Vector3();
const carRight = new THREE.Vector3();
const carBack = new THREE.Vector3();
const camWorldPos = new THREE.Vector3();
const camWorldLook = new THREE.Vector3();

let lastTime = performance.now();

function stepSimulation(dt, nowSec) {
  const st = track.sampleAtS(state.s);

  // Determine active driver inputs (AI during title backdrop or when AI Cruise enabled)
  const useAi = !started || gameOver || state.aiEnabled;
  let steer = 0;
  let throttle = 0;
  let brake = 0;
  let handbrake = false;
  let wantBoost = false;

  if (useAi) {
    const ai = computeAiControls(st, dt);
    steer = ai.steer;
    throttle = ai.throttle;
    brake = ai.brake;
    handbrake = ai.handbrake;
    wantBoost = ai.boost;
  } else {
    if (keys.ArrowLeft || keys.KeyA) steer -= 1;
    if (keys.ArrowRight || keys.KeyD) steer += 1;
    if (keys.ArrowUp || keys.KeyW) throttle = 1;
    if (keys.ArrowDown || keys.KeyS) brake = 1;
    handbrake = Boolean(keys.Space);
    wantBoost = Boolean(keys.ShiftLeft || keys.ShiftRight);
  }

  state.steerInput = steer;
  state.throttle = throttle;
  state.brake = brake;
  state.steerSmooth += (steer - state.steerSmooth) * Math.min(1, dt * 8.5);

  // An empty bottle needs a fresh engagement to avoid cycling the audio solenoid.
  if (!wantBoost) boostNeedsRelease = false;
  state.boosting = wantBoost && !boostNeedsRelease && throttle > .2 && brake < .1 &&
    state.boost > (state.boosting ? 0 : .055);
  if (state.boosting) {
    state.boost = Math.max(0, state.boost - dt * 0.26);
    if (state.boost === 0) boostNeedsRelease = true;
  }
  state.boostPressure = THREE.MathUtils.damp(state.boostPressure, state.boosting ? 1 : 0,
    state.boosting ? 18 : 10, dt);

  // Longitudinal speed physics (m/s, comfortable coastal GT pace up to ~288 km/h boosted)
  const maxSpeedMs = state.boosting ? 80.5 : 64.5;
  const accelBase = 16.5;
  const speedRatio = state.speedMs / maxSpeedMs;

  if (throttle > 0) {
    const curveGain = Math.max(0.18, 1 - speedRatio * 0.85);
    state.speedMs += throttle * accelBase * curveGain * dt;
    if (state.boosting) state.speedMs += dt * state.boostPressure * (8.5 - 3.2 * speedRatio);
  }
  if (brake > 0) {
    state.speedMs -= brake * 34.0 * dt;
  }
  // Natural aerodynamic drag & gentle rolling resistance
  const drag = 0.0028 * state.speedMs * state.speedMs + 1.15;
  if (throttle <= 0.05) {
    state.speedMs -= drag * dt;
  } else {
    state.speedMs -= drag * 0.35 * dt;
  }

  if (handbrake && Math.abs(state.steerSmooth) > 0.15) {
    state.speedMs -= 7.5 * dt;
  }

  if (!state.boosting && state.speedMs > maxSpeedMs) state.speedMs -= 3.2 * dt;
  state.speedMs = THREE.MathUtils.clamp(state.speedMs, 0, 83.5);
  state.speedKmh = state.speedMs * 3.6;
  if (started && !gameOver) {
    state.topSpeedKmh = Math.max(state.topSpeedKmh, state.speedKmh);
  }

  // Lateral steering & forgiving Simcade drift slip angle
  const speedGrip = Math.min(1, state.speedMs / 14);
  const targetLatVel = state.steerSmooth * (10.8 + (handbrake ? 3.2 : 0)) * speedGrip;
  const latResp = handbrake ? 4.4 : 7.8;
  state.latVel += (targetLatVel - state.latVel) * Math.min(1, dt * latResp);

  // Gentle realistic centrifugal pull on tight coastal curves
  const centrifugal = -st.curvature * state.speedMs * state.speedMs * 0.26;
  state.lat += (state.latVel + centrifugal) * dt;

  // Forgiving coastal parapet / cliff wall guidance (no frustrating dead-stops!)
  const maxLat = ROAD_HALF - 1.25;
  if (state.lat > maxLat) {
    state.lat = maxLat;
    if (state.latVel > 2.2) {
      state.speedMs *= 0.94;
      audio.playBump();
    }
    state.latVel = Math.min(0, -state.latVel * 0.35);
  } else if (state.lat < -maxLat) {
    state.lat = -maxLat;
    if (state.latVel < -2.2) {
      state.speedMs *= 0.94;
      audio.playBump();
    }
    state.latVel = Math.max(0, -state.latVel * 0.35);
  }

  // Expressive controllable drift yaw angle
  const desiredDrift =
    (handbrake ? state.steerSmooth * 0.26 : state.steerSmooth * 0.065) +
    (state.latVel / Math.max(18, state.speedMs)) * 0.38;
  state.driftAngle += (desiredDrift - state.driftAngle) * Math.min(1, dt * 7.5);
  if (!state.boosting) {
    const driftRecharge = Math.abs(state.driftAngle) > .08 && speedGrip > .8 &&
      Math.abs(state.lat) < maxLat - .15 && state.bumpCooldown <= 0;
    state.boost = Math.min(1, state.boost + dt * (.045 + (driftRecharge ? .16 : 0)));
  }

  // Advance arc-length position along coastal highway
  const prevS = state.s;
  const ds = state.speedMs * dt;
  state.s = (state.s + ds) % track.totalLength;
  if (started && !gameOver) {
    state.distanceM += ds;
    // Steady clean high-speed driving score
    if (state.speedKmh > 120) {
      state.score += (state.speedKmh - 100) * dt * 0.28;
    }
  }

  // 6-Speed Automatic Gearbox & RPM simulation
  let targetGear = 1;
  for (let g = 1; g <= 6; g++) {
    if (state.speedKmh >= GEAR_MAX_KMH[g - 1] * 0.88) targetGear = g;
  }
  if (targetGear !== state.gear) {
    const isUp = targetGear > state.gear;
    state.gear = targetGear;
    state.shiftFlash = 0.88;
    if (started) audio.playShiftPop(isUp);
  }
  state.shiftFlash = Math.max(0, state.shiftFlash - dt * 4.5);

  const gLow = GEAR_MAX_KMH[state.gear - 1] * 0.72;
  const gHigh = GEAR_MAX_KMH[state.gear];
  const gearProg = Math.max(0, Math.min(1, (state.speedKmh - gLow) / Math.max(15, gHigh - gLow)));
  const targetRpm = 1150 + gearProg * 6850 + (state.boosting ? 450 : 0);
  state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * 11);

  // Sample updated road frame & tunnel factor
  const curSt = track.sampleAtS(state.s);
  state.inTunnel = curSt.inTunnel;
  state.tunnelFactor += (curSt.tunnelFactor - state.tunnelFactor) * Math.min(1, dt * 6);

  // Checkpoint detection in Sprint Rush mode
  if (started && !gameOver && state.mode === 'sprint') {
    state.sprintTime = Math.max(0, state.sprintTime - dt);
    const prevU = prevS / track.totalLength;
    const curU = curSt.u;
    for (let i = 0; i < CHECKPOINT_US.length; i++) {
      const cu = CHECKPOINT_US[i];
      const crossed = cu === 0
        ? prevU > 0.9 && curU < 0.1
        : prevU < cu && curU >= cu;
      if (crossed && i !== state.lastCheckpointIdx) {
        state.lastCheckpointIdx = i;
        state.sprintTime = Math.min(75, state.sprintTime + 18);
        state.score += 500;
        audio.playCheckpoint();
        showToast('通过海岸检查点  +18s  +500', 2.0);
      }
    }
    if (state.sprintTime <= 0) {
      openGameOverModal();
    }
  }

  // Decay overtake combo timer
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 1;
  }
  if (state.bumpCooldown > 0) state.bumpCooldown -= dt;

  // Position & orient player supercar cleanly onto road surface (local -Z = forward)
  const carPos = curSt.pos.clone().addScaledVector(curSt.right, state.lat);
  playerCar.root.position.copy(carPos);

  const yawAngle = -state.driftAngle - Math.atan2(state.latVel, Math.max(22, state.speedMs)) * 0.45;
  carForward.copy(curSt.tangent).applyAxisAngle(curSt.up, yawAngle).normalize();
  carRight.crossVectors(carForward, curSt.up).normalize();
  carBack.copy(carForward).negate();
  basisMat.makeBasis(carRight, curSt.up, carBack);
  playerCar.root.quaternion.setFromRotationMatrix(basisMat);
  playerCar.root.updateMatrixWorld(true);

  // Update car suspension, spinning wheels, steering wheel & live cockpit cluster!
  playerCar.updateVisuals(state, dt, nowSec, curSt.curvature);

  // Update traffic & detect Near-Miss Overtakes + Forgiving Bumps
  traffic.update(
    dt,
    state,
    (v, isOncoming) => {
      if (!started || gameOver) return;
      state.overtakes++;
      state.combo = Math.min(5, state.combo + 1);
      state.comboTimer = 4.2;
      const pts = (isOncoming ? 450 : 280) * state.combo;
      state.score += pts;
      state.boost = Math.min(1, state.boost + 0.24);
      audio.playNearMiss(isOncoming);
      showToast(
        `${isOncoming ? '逆向险超' : '极限擦车'}  +${pts}${state.combo > 1 ? ` ×${state.combo}` : ''}`,
        1.55
      );
    },
    (v, dsHit, dLatHit) => {
      if (state.bumpCooldown > 0) return;
      state.bumpCooldown = 0.55;
      // Forgiving glancing nudge away from traffic vehicle
      const pushDir = dLatHit >= 0 ? -1 : 1;
      state.lat = Math.max(-maxLat, Math.min(maxLat, state.lat + pushDir * 1.45));
      state.latVel = pushDir * 5.2;
      state.speedMs = Math.max(12, state.speedMs * 0.78);
      state.combo = 1;
      audio.playBump();
      if (started && !gameOver) {
        showToast('轻微擦碰 · 已自动回正车身', 1.2);
      }
    }
  );

  // Keep directional sun shadow frustum centered near player car for crisp real shadows
  sunLight.position.copy(carPos).addScaledVector(currentMood.sunDir, 240);
  sunLight.target.position.copy(carPos);
  sunLight.target.updateMatrixWorld();

  // Dynamic eye-adaptation exposure inside tunnels (brightens inside dark rock arches!)
  const targetExposure = currentMood.exposure + state.tunnelFactor * (currentMood.tunnelExposure - currentMood.exposure);
  renderer.toneMappingExposure += (targetExposure - renderer.toneMappingExposure) * Math.min(1, dt * 3.8);

  track.updateLighting(carPos,state.tunnelFactor,currentMood.id);

  // Update Camera according to active mode
  updateCamera(dt, nowSec, curSt, carPos);

  // Update sky, ocean & lighthouse beacon
  sky.uniforms.uTime.value = nowSec;
  sky.mesh.position.copy(camera.position);
  ocean.uniforms.uTime.value = nowSec;
  if (track.lighthouseBeacon) {
    const pulse = 0.7 + 0.3 * Math.sin(nowSec * 2.4);
    track.lighthouseBeacon.scale.setScalar(0.85 + pulse * 0.35);
  }

  // Update WebAudio continuous engine, tunnel reverb & sunset BGM
  state.cameraMode = CAMERA_MODES[cameraIdx].id;
  audio.update(dt, state);

  // Update HUD
  updateHud(dt, curSt);
}

function updateCamera(dt, nowSec, st, carPos) {
  const modeId = CAMERA_MODES[cameraIdx].id;
  const speedFactor = Math.min(1, state.speedMs / 75);
  const vibration = state.boostPressure * (.65 * Math.sin(nowSec * 93) + .35 * Math.sin(nowSec * 141));

  if (modeId === 'cockpit') {
    // Zero-lag rigid cockpit mount inside bodyPivot so camera NEVER clips through A-pillars or seat!
    const targetFov = 60 + speedFactor * 4 + state.boostPressure * 3.5;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7);
    camera.updateProjectionMatrix();

    camWorldPos.set(-0.355, 1.235 + vibration * .0025, 0.47);
    playerCar.bodyPivot.localToWorld(camWorldPos);
    camWorldLook.set(-0.355 + state.steerSmooth * 0.20, -0.46, -24.0);
    playerCar.bodyPivot.localToWorld(camWorldLook);

    camera.position.copy(camWorldPos);
    camera.up.copy(st.up);
    camera.lookAt(camWorldLook);
  } else if (modeId === 'hood') {
    const targetFov = 66 + speedFactor * 11 + (state.boosting ? 5 : 0);
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7);
    camera.updateProjectionMatrix();

    camWorldPos.set(0.0, 1.06, -1.08);
    playerCar.bodyPivot.localToWorld(camWorldPos);
    camWorldLook.set(state.steerSmooth * 0.6, 0.96, -28.0);
    playerCar.bodyPivot.localToWorld(camWorldLook);

    camera.position.copy(camWorldPos);
    camera.up.copy(st.up);
    camera.lookAt(camWorldLook);
  } else if (modeId === 'chase') {
    const targetFov = 60 + speedFactor * 12 + state.boostPressure * 6;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();

    const backDist = 6.35 + speedFactor * 0.6;
    const height = 2.18;
    const desiredPos = carPos
      .clone()
      .addScaledVector(st.tangent, -backDist)
      .addScaledVector(st.right, -state.driftAngle * 2.2)
      .addScaledVector(st.up, height);

    const desiredLook = carPos
      .clone()
      .addScaledVector(st.tangent, 16)
      .addScaledVector(st.up, 1.15);

    if (!chaseInitialized) {
      chasePos.copy(desiredPos);
      chaseLook.copy(desiredLook);
      chaseInitialized = true;
    } else {
      chasePos.addScaledVector(st.tangent,state.speedMs*dt);
      chaseLook.addScaledVector(st.tangent,state.speedMs*dt);
      chasePos.lerp(desiredPos, Math.min(1, dt * 9.5));
      chaseLook.lerp(desiredLook, Math.min(1, dt * 11));
    }

    camera.position.copy(chasePos).addScaledVector(st.up, vibration * .013);
    camera.up.copy(st.up);
    camera.lookAt(chaseLook);
  } else {
    // Cinematic Coast Helicopter / Seaside Tracking Cam (automatically ducks behind car inside tunnels!)
    const targetFov = 54 + speedFactor * 6;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();

    const nearestPortal = Math.min(...TUNNELS.map(t => Math.max((t.startU-st.u)*track.totalLength,(st.u-t.endU)*track.totalLength,0)));
    const outside = THREE.MathUtils.smoothstep(nearestPortal,14,54);
    const seaOffset = outside * (10.5 + Math.sin(nowSec * 0.35) * 3.5);
    const upOffset = 2.2 + outside * 4.4;
    const backOffset = 6.2 + outside * 3.4;

    const desiredPos = carPos
      .clone()
      .addScaledVector(st.tangent, -backOffset)
      .addScaledVector(st.right, seaOffset)
      .addScaledVector(st.up, upOffset);

    const desiredLook = carPos
      .clone()
      .addScaledVector(st.tangent, 11)
      .addScaledVector(st.up, 1.0);

    if (!chaseInitialized) {
      chasePos.copy(desiredPos);
      chaseLook.copy(desiredLook);
      chaseInitialized = true;
    } else {
      chasePos.addScaledVector(st.tangent,state.speedMs*dt);
      chaseLook.addScaledVector(st.tangent,state.speedMs*dt);
      chasePos.lerp(desiredPos, Math.min(1, dt * 5.5));
      chaseLook.lerp(desiredLook, Math.min(1, dt * 7.5));
    }

    camera.position.copy(chasePos);
    camera.up.set(0, 1, 0);
    camera.lookAt(chaseLook);
  }
}

function updateHud(dt, st) {
  speedEl.textContent = String(Math.round(state.speedKmh));
  gearEl.textContent = String(state.gear);

  const rpmPct = Math.max(8, Math.min(100, ((state.rpm - 800) / 7700) * 100));
  rpmFillEl.style.width = `${rpmPct.toFixed(1)}%`;
  boostFillEl.style.width = `${(state.boost * 100).toFixed(1)}%`;
  boostFillEl.classList.toggle('injecting', state.boosting);

  scoreEl.textContent = String(Math.floor(state.score));
  distEl.textContent = `${(state.distanceM / 1000).toFixed(2)} km`;
  overtakeEl.textContent = String(state.overtakes);
  locationEl.textContent = st.zoneName;

  if (state.mode === 'sprint') {
    timerEl.textContent = `${state.sprintTime.toFixed(1)}s`;
    timerEl.style.color = state.sprintTime < 10 ? '#ff5244' : '#ffbe66';
  } else {
    timerEl.textContent = '自由兜风';
    timerEl.style.color = '#ffbe66';
  }

  tunnelTagEl.classList.toggle('hidden', !state.inTunnel);

  const highSpeedGlow = Math.max(0, Math.min(1, (state.speedKmh - 190) / 95));
  speedLinesEl.style.opacity = String((highSpeedGlow * (state.boosting ? 0.95 : 0.45)).toFixed(3));

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) {
      toastEl.classList.add('hidden');
    }
  }
}

function animate(nowMs) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTime) / 1000));
  lastTime = nowMs;

  stepSimulation(dt, nowMs * 0.001);
  composer.render();
}

// Clean diagnostic / capture hook
window.__GAME__ = {
  state,
  setCameraMode: (idxOrId) => {
    if (typeof idxOrId === 'string') {
      const found = CAMERA_MODES.findIndex((c) => c.id === idxOrId);
      if (found >= 0) setCameraMode(found);
    } else {
      setCameraMode(idxOrId);
    }
  },
  applyMood,
  setPaint: (k) => playerCar.setPaint(k),
  setAiEnabled,
  resetRun,
  teleportU: (u) => {
    playerCar.clearSkids();
    state.s = (((u % 1) + 1) % 1) * track.totalLength;
    chaseInitialized = false;
  },
  getCameraModes: () => CAMERA_MODES.map((c) => c.id),
  getTotalLength: () => track.totalLength
};

requestAnimationFrame(animate);
