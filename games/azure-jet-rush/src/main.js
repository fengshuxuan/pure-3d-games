import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { TropicalScenery, TIME_PRESETS } from './scenery.js';
import { JetSki } from './jetski.js';
import { CourseManager } from './course.js';
import { HydroAudio } from './audio.js';

const STAGES = [
  { name: 'STAGE 01 // 翡翠珊瑚泻湖', distKm: 0.0, baseSpeed: 54 },
  { name: 'STAGE 02 // 火山海蚀拱门', distKm: 1.4, baseSpeed: 64 },
  { name: 'STAGE 03 // 飞瀑惊涛峡湾', distKm: 3.2, baseSpeed: 76 }
];
const CAMERA_MODES = ['追尾', '贴水低空', '电影斜角'];

// ============================================================================
// 1. Renderer, Scene, Camera, Lighting & Post-Processing
// ============================================================================
const container = document.getElementById('canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const renderRatio=()=>Math.min(window.devicePixelRatio,1.5,Math.sqrt(2100000/(innerWidth*innerHeight)));
renderer.setPixelRatio(renderRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x9ce3fc, 0.0034);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 650);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.16,
  0.25,
  1.02
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const dirLight = new THREE.DirectionalLight(0xfff4d8, 2.8);
dirLight.position.set(45, 45, -100);
scene.add(dirLight);

const hemiLight = new THREE.HemisphereLight(0x8fdcff, 0x206872, 1.05);
scene.add(hemiLight);

// ============================================================================
// 2. Scenery, JetSki, Course, Audio & Environment Reflections
// ============================================================================
const scenery = new TropicalScenery(scene, { dir: dirLight, hemi: hemiLight }, bloomPass, renderer);
const bike = new JetSki(scene);
const course = new CourseManager(scene);
const audio = new HydroAudio();

const pmrem = new THREE.PMREMGenerator(renderer);
const envGeometry=new THREE.SphereGeometry(50,24,16);
const environments=new Map();
function refreshEnvironment() {
  const name=scenery.presetName;
  if(!environments.has(name)){
    const envScene=new THREE.Scene();
    envScene.add(new THREE.Mesh(envGeometry,scenery.skyMat));
    environments.set(name,pmrem.fromScene(envScene,.04));
  }
  scene.environment=environments.get(name).texture;
  scene.environmentIntensity=.62;
}

scenery.applyTimePreset('sunny');
refreshEnvironment();

// ============================================================================
// 3. Game State & UI References
// ============================================================================
const STORAGE_KEY = 'azure_jet_rush_best_v1';
let bestScore = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10) || 0;

const state = {
  mode: 'title', // 'title' | 'playing' | 'paused' | 'gameover'
  autopilot: false,
  timePreset: 'sunny',
  cameraIdx: 0,
  score: 0,
  distKm: 0,
  speed: 54,
  topKnots: 0,
  turbo: 100,
  hull: 4,
  maxHull: 4,
  combo: 1.0,
  comboTimer: 0,
  stuntCount: 0,
  gateCount: 0,
  stageIdx: 0,
  shake: 0
};

const keys = {
  left: false,
  right: false,
  turbo: false
};

const elHudTop = document.getElementById('hud-top');
const elHudBottom = document.getElementById('hud-bottom');
const elTitle = document.getElementById('screen-title');
const elPause = document.getElementById('screen-pause');
const elGameOver = document.getElementById('screen-gameover');
const elHitFlash = document.getElementById('hit-flash');
const elCallouts = document.getElementById('callout-feed');

const elZone = document.getElementById('zone-label');
const elScore = document.getElementById('score-val');
const elDist = document.getElementById('dist-val');
const elGates = document.getElementById('gates-val');
const elBest = document.getElementById('best-val');

const elTrickBanner = document.getElementById('trick-banner');
const elTrickMult = document.getElementById('trick-mult');
const elTrickName = document.getElementById('trick-name');
const elTrickBar = document.getElementById('trick-bar-fill');

const elHullPips = document.getElementById('hull-pips');
const elAirBadge = document.getElementById('air-badge');
const elSpeed = document.getElementById('speed-val');
const elTurboPct = document.getElementById('turbo-pct');
const elTurboFill = document.getElementById('turbo-fill');

const btnTime = document.getElementById('btn-time');
const btnAutopilot = document.getElementById('btn-autopilot');
const btnCamera = document.getElementById('btn-camera');
const btnBgm = document.getElementById('btn-bgm');
const btnSound = document.getElementById('btn-sound');

function pushCallout(text, cls = '') {
  const div = document.createElement('div');
  div.className = `callout ${cls}`;
  div.textContent = text;
  if (elCallouts.childElementCount >= 2) elCallouts.firstElementChild.remove();
  elCallouts.appendChild(div);
  setTimeout(() => div.remove(), 1380);
}

function syncHullUI() {
  const pips = elHullPips.querySelectorAll('.pip');
  pips.forEach((pip, idx) => {
    pip.classList.remove('active', 'low');
    if (idx < state.hull) {
      pip.classList.add(state.hull <= 1 ? 'low' : 'active');
    }
  });
}

function syncTopButtons() {
  btnTime.textContent = `天色: ${TIME_PRESETS[state.timePreset].label}`;
  btnAutopilot.textContent = `AI 领航: ${state.autopilot ? '开' : '关'}`;
  btnAutopilot.classList.toggle('active', state.autopilot);
  btnCamera.textContent = `视角: ${CAMERA_MODES[state.cameraIdx]}`;
  if (btnBgm) {
    btnBgm.textContent = `音乐: ${audio.bgmEnabled ? '开' : '关'}`;
    btnBgm.classList.toggle('active', audio.bgmEnabled);
  }
  btnSound.textContent = `音效: ${audio.enabled ? '开' : '关'}`;
  btnSound.classList.toggle('active', audio.enabled);
}

function toggleTimePreset() {
  state.timePreset = state.timePreset === 'sunny' ? 'sunset' : 'sunny';
  scenery.applyTimePreset(state.timePreset);
  refreshEnvironment();
  syncTopButtons();
  pushCallout(state.timePreset === 'sunset' ? '热带熔金落日模式' : '碧海晴空模式', 'gold');
}

function startRun(autoMode = false) {
  audio.init();
  state.mode = 'playing';
  state.autopilot = autoMode;
  state.score = 0;
  state.distKm = 0;
  state.speed = STAGES[0].baseSpeed;
  state.topKnots = 0;
  state.turbo = 100;
  state.hull = state.maxHull;
  state.combo = 1.0;
  state.comboTimer = 0;
  state.stuntCount = 0;
  state.gateCount = 0;
  state.stageIdx = 0;
  state.shake = 0;

  bike.reset();
  course.reset();
  scenery.resetWake();

  elCallouts.replaceChildren();
  elTitle.classList.add('hidden');
  elPause.classList.add('hidden');
  elGameOver.classList.add('hidden');
  elHudTop.classList.remove('hidden');
  elHudBottom.classList.remove('hidden');
  elBest.textContent = bestScore.toLocaleString();
  elZone.textContent = STAGES[0].name;

  syncHullUI();
  syncTopButtons();
  pushCallout(autoMode ? 'AI 冠军巡航开启 · 劈浪出发!' : '涡轮点火 · 极速劈浪!', '');
}

function triggerGameOver() {
  state.mode = 'gameover';
  document.body.classList.remove('turbo');
  const finalScore = Math.floor(state.score);
  if (finalScore > bestScore) {
    bestScore = finalScore;
    localStorage.setItem(STORAGE_KEY, String(bestScore));
  }

  document.getElementById('go-score').textContent = finalScore.toLocaleString();
  document.getElementById('go-best').textContent = bestScore.toLocaleString();
  document.getElementById('go-dist').textContent = `${state.distKm.toFixed(2)} km`;
  document.getElementById('go-stunts').textContent = `${state.stuntCount} 次`;
  document.getElementById('go-gates').textContent = `${state.gateCount} 个`;
  document.getElementById('go-topspeed').textContent = `${Math.round(state.topKnots)} kn`;

  elGameOver.classList.remove('hidden');
}

function togglePause() {
  if (state.mode === 'playing') {
    state.mode = 'paused';
    elPause.classList.remove('hidden');
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
    elPause.classList.add('hidden');
  }
}

function performAirStunt(type, dir = 1) {
  if (!bike.triggerStunt(type, dir)) return;
  state.stuntCount += 1;
  state.combo = Math.min(8.0, +(state.combo + 0.5).toFixed(1));
  state.comboTimer = 4.6;
  state.turbo = Math.min(100, state.turbo + 28);
  const pts = Math.round(350 * state.combo);
  state.score += pts;
  audio.playStunt();
  const label = type === 'flip' ? '后空翻 HYDRO FLIP' : '360° 桶滚 BARREL SPIN';
  elTrickName.textContent = label;
  pushCallout(`${label} +${pts}`, 'gold');
}

// ============================================================================
// 4. Event Listeners
// ============================================================================
document.getElementById('btn-start').addEventListener('click', () => startRun(false));
document.getElementById('btn-demo').addEventListener('click', () => startRun(true));
document.getElementById('btn-resume').addEventListener('click', togglePause);
document.getElementById('btn-restart-pause').addEventListener('click', () => startRun(state.autopilot));
document.getElementById('btn-retry').addEventListener('click', () => startRun(false));
document.getElementById('btn-back-title').addEventListener('click', () => {
  state.mode = 'title';
  elGameOver.classList.add('hidden');
  elHudTop.classList.add('hidden');
  elHudBottom.classList.add('hidden');
  elTitle.classList.remove('hidden');
  bike.reset();
  course.reset();
  scenery.resetWake();
});

btnTime.addEventListener('click', toggleTimePreset);
btnAutopilot.addEventListener('click', () => {
  state.autopilot = !state.autopilot;
  syncTopButtons();
  pushCallout(state.autopilot ? 'AI 冠军已接管摩托艇' : '恢复手动驾驶');
});
btnCamera.addEventListener('click', () => {
  state.cameraIdx = (state.cameraIdx + 1) % CAMERA_MODES.length;
  syncTopButtons();
});
if (btnBgm) {
  btnBgm.addEventListener('click', () => {
    audio.init();
    audio.setBgmEnabled(!audio.bgmEnabled);
    syncTopButtons();
  });
}
btnSound.addEventListener('click', () => {
  audio.init();
  audio.setEnabled(!audio.enabled);
  syncTopButtons();
});
document.getElementById('btn-pause').addEventListener('click', togglePause);

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    if (state.mode === 'playing') e.preventDefault();
    keys.turbo = true;
  }

  if (state.mode === 'playing' && !state.autopilot) {
    if (e.code === 'KeyQ') performAirStunt('roll', -1);
    if (e.code === 'KeyE') performAirStunt('flip', 1);
  }
  if (e.code === 'KeyL') toggleTimePreset();
  if (e.code === 'KeyT' && state.mode === 'playing') {
    state.autopilot = !state.autopilot;
    syncTopButtons();
  }
  if (e.code === 'KeyC') {
    state.cameraIdx = (state.cameraIdx + 1) % CAMERA_MODES.length;
    syncTopButtons();
  }
  if (e.code === 'KeyM') {
    audio.init();
    audio.setEnabled(!audio.enabled);
    syncTopButtons();
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.mode === 'playing' || state.mode === 'paused') togglePause();
  }
  if (e.code === 'KeyR' && (state.mode === 'gameover' || state.mode === 'playing')) startRun(false);
  if (e.code === 'Enter' && state.mode === 'title') startRun(false);
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') keys.turbo = false;
});

window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(renderRatio());
  composer.setPixelRatio(renderer.getPixelRatio());
  renderer.setSize(w, h);
  composer.setSize(w, h);

});

// ============================================================================
// 5. Main Render & Gameplay Loop
// ============================================================================
const clock = new THREE.Clock();
let elapsed = 0;
const camSmooth = new THREE.Vector3(0, 3.6, 8.8);
const lookSmooth = new THREE.Vector3(0, 1.4, -30);

const targetCam = new THREE.Vector3();
const targetLook = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.mode === 'paused') {
    audio.update(0, 0, false, false);
    composer.render();
    return;
  }

  elapsed += dt;
  const isTitle = state.mode === 'title';
  const isPlaying = state.mode === 'playing';

  let steer = 0;
  let turboOn = false;

  if (isTitle || (isPlaying && state.autopilot)) {
    const ai = course.computeAutopilot(bike, elapsed);
    steer = ai.steer;
    turboOn = isPlaying && ai.wantTurbo && state.turbo > 25;
    if (isPlaying && ai.wantStunt) {
      performAirStunt(Math.random() < 0.5 ? 'roll' : 'flip', Math.random() < 0.5 ? -1 : 1);
    }
  } else if (isPlaying) {
    steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    turboOn = keys.turbo && state.turbo > 2;
  }

  if (isPlaying) {
    state.turbo = turboOn
      ? Math.max(0, state.turbo - dt * 24)
      : Math.min(100, state.turbo + dt * 6.5);
  }

  const stageObj = STAGES[state.stageIdx];
  let targetSpeed = isTitle ? 50 : stageObj.baseSpeed;
  if (isPlaying && turboOn) targetSpeed += 34;
  else if (state.mode === 'gameover') targetSpeed = 14;

  state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 4.2);
  const knots = state.speed * 1.95;
  if (isPlaying && knots > state.topKnots) state.topKnots = knots;

  const dz=state.speed*dt;
  const scroll=scenery.scrollDist+dz;
  const deckY=course.ridingHeight(THREE.MathUtils.clamp(bike.x+bike.vx*dt,-14.8,14.8),dz,scroll,elapsed);
  bike.update(dt, elapsed, steer, state.speed, scroll, turboOn && isPlaying, (stunts, airTime) => {
    if (!isPlaying) return;
    audio.playSplash();
    state.shake = Math.max(state.shake, 0.22);
    if (stunts > 0) {
      const bonus = Math.round(180 * stunts * state.combo);
      state.score += bonus;
      pushCallout(`完美入水 SPLASH BONUS +${bonus}`, '');
    } else if (airTime > 0.7) {
      state.turbo = Math.min(100, state.turbo + 12);
    }
  }, deckY);

  course.update(dt, elapsed, state.speed, scroll, bike, state.stageIdx, {
    onRampLaunch: () => {
      if (!isPlaying) return;
      audio.playLaunch();
      state.shake = Math.max(state.shake, 0.16);
      pushCallout('冲浪起跳 · 空中按 Q / E 特技!', 'gold');
    },
    onGatePass: (gx) => {
      if (!isPlaying) return;
      state.gateCount += 1;
      state.combo = Math.min(8.0, +(state.combo + 0.5).toFixed(1));
      state.comboTimer = 4.5;
      state.turbo = Math.min(100, state.turbo + 18);
      const pts = Math.round(200 * state.combo);
      state.score += pts;
      elTrickName.textContent = 'SLALOM CHAIN';
      audio.playGate(state.combo);
      bike.spawnSplashBurst(gx, 0.6, 0, 0.9, 0x70fbff);
      pushCallout(`浮标连穿 +${pts}`, '');
    },
    onRingCollect: (rx, ry) => {
      if (!isPlaying) return;
      state.combo = Math.min(8.0, +(state.combo + 1.0).toFixed(1));
      state.comboTimer = 5.0;
      state.turbo = 100;
      const pts = Math.round(500 * state.combo);
      state.score += pts;
      elTrickName.textContent = 'SKY RING OVERDRIVE';
      audio.playRing();
      bike.spawnSplashBurst(rx, ry, 0, 1.3, 0xffd15c);
      pushCallout(`空中金环 · 氮气满格 +${pts}`, 'gold');
    },
    onReefHit: () => {
      if (!isPlaying) return;
      bike.triggerHit();
      state.hull -= 1;
      state.combo = 1.0;
      state.comboTimer = 0;
      state.speed = Math.max(32, state.speed * 0.6);
      state.shake = 0.68;
      audio.playHit();
      syncHullUI();
      elHitFlash.classList.add('hit');
      setTimeout(() => elHitFlash.classList.remove('hit'), 160);
      if (state.hull <= 0) triggerGameOver();
      else pushCallout('撞击暗礁 · 注意绕行', 'coral');
    }
  });

  scenery.update(dt,elapsed,state.speed,bike,course.rivals);
  if (state.mode === 'playing') {
    state.distKm += (state.speed * dt) / 280;
    state.score += state.speed * dt * 1.4 * state.combo * (turboOn ? 1.5 : 1.0);

    for (let i = STAGES.length - 1; i >= 0; i--) {
      if (state.distKm >= STAGES[i].distKm && i > state.stageIdx) {
        state.stageIdx = i;
        elZone.textContent = STAGES[i].name;
        state.hull = Math.min(state.maxHull, state.hull + 1);
        syncHullUI();
        pushCallout(`抵达 ${STAGES[i].name}`, 'gold');
        break;
      }
    }

    if (state.comboTimer > 0) {
      state.comboTimer = Math.max(0, state.comboTimer - dt);
      elTrickBanner.classList.remove('hidden');
      elTrickMult.textContent = `×${state.combo.toFixed(1)}`;
      elTrickBar.style.transform = `scaleX(${Math.min(1, state.comboTimer / 4.6)})`;
    } else {
      state.combo = 1.0;
      elTrickBanner.classList.add('hidden');
    }

    elAirBadge.classList.toggle('hidden', !bike.airborne);
    elBest.textContent = Math.max(bestScore, Math.floor(state.score)).toLocaleString();
    elScore.textContent = String(Math.floor(state.score)).padStart(6, '0');
    elDist.textContent = state.distKm.toFixed(2);
    elGates.textContent = String(state.gateCount);
    elSpeed.textContent = String(Math.round(knots));
    elTurboPct.textContent = `${Math.round(state.turbo)}%`;
    elTurboFill.style.width = `${state.turbo}%`;
    document.body.classList.toggle('turbo', turboOn);
  } else {
    document.body.classList.remove('turbo');
  }

  const speedNorm = THREE.MathUtils.clamp((state.speed - 44) / 70, 0, 1);
  audio.update(speedNorm, bike.turboNorm, bike.airborne, isPlaying);

  // Dynamic Chase / Low Water-Skim / Cinema Camera

  let targetFov = 60;

  if (isTitle) {
    targetCam.set(bike.x * 0.55 + Math.sin(elapsed * 0.4) * 3.4, 3.2, 8.6);
    targetLook.set(0, 2.0, -45);
    targetFov = 58;
  } else if (state.cameraIdx === 0) {
    targetCam.set(bike.x * .94 + .42, Math.max(2.78, bike.y * .93 + 3.02), 7.05 + bike.turboNorm * .52);
    targetLook.set(bike.x * .87, bike.y * .77 + 1.12, -16);
    targetFov = 56 + bike.turboNorm * 8 + (bike.airborne ? 3 : 0);
  } else if (state.cameraIdx === 1) {
    targetCam.set(bike.x * .96, Math.max(1.63, bike.y * .96 + 1.85), 5.35);
    targetLook.set(bike.x * .89, bike.y * .83 + .95, -17);
    targetFov = 70 + bike.turboNorm * 14;
  } else {
    targetCam.set(bike.x * .85 + 3.05, Math.max(2.9, bike.y * .91 + 3.28), 7.9);
    targetLook.set(bike.x * .84, bike.y * .75 + 1.1, -13);
    targetFov = 55 + bike.turboNorm * 10;
  }

  const rampLift=course.cameraLift(targetCam.x,targetCam.z,bike);
  targetCam.y+=rampLift;
  // Keep the watercraft in frame as the camera cranes across a floating ramp.
  targetLook.y-=rampLift*1.35;
  camSmooth.lerp(targetCam, Math.min(1, dt * 7.5));
  lookSmooth.lerp(targetLook, Math.min(1, dt * 9));

  state.shake = Math.max(0, state.shake - dt * 2.8);
  const shakeAmt = state.shake * 0.5 + bike.turboNorm * 0.03;
  camera.position.set(
    camSmooth.x + (Math.random() - 0.5) * shakeAmt,
    camSmooth.y + (Math.random() - 0.5) * shakeAmt,
    camSmooth.z
  );
  camera.lookAt(lookSmooth);
  camera.rotation.z += -bike.bank * 0.13;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6.5);
  camera.updateProjectionMatrix();

  const baseBloom = TIME_PRESETS[state.timePreset].bloomStrength;
  bloomPass.strength = baseBloom + bike.turboNorm * 0.055;
  composer.render();
}

animate();
