import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createCyberSkyMaterial } from './shaders.js';
import { CyberWorld } from './world.js';
import { Hoverbike } from './bike.js';
import { TrafficManager } from './traffic.js';
import { SynthAudio } from './audio.js';

const SECTORS = [
  { name: 'SECTOR 01 · 九龍高架', distKm: 0.0, baseSpeed: 56 },
  { name: 'SECTOR 02 · 暴雨中环', distKm: 1.2, baseSpeed: 68 },
  { name: 'SECTOR 03 · 霓虹核心', distKm: 2.8, baseSpeed: 80 },
  { name: 'SECTOR 04 · 极速禁区', distKm: 5.0, baseSpeed: 94 }
];

const CAMERA_MODES = ['追尾', '低空', '电影'];

// ============================================================================
// 1. Renderer, Scene, Camera, Lighting & Post-Processing
// ============================================================================
const container = document.getElementById('canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const pixelBudget = () => Math.min(devicePixelRatio,1.5,Math.sqrt(1500000/(innerWidth*innerHeight)));
let resolutionScale = 1;
renderer.setPixelRatio(pixelBudget());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.93;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x10182a, 0.0068);

// Convolve a small light stage once. Long luminous cards leave narrow highlights
// in brushed steel at every viewing angle without adding frame-time lights.
function bakeNightEnvironment() {
  const stage = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(48,24,16),createCyberSkyMaterial());
  stage.add(sky);
  const strips = [
    [-8,3,2, 2.4,13, 0x45ecff,7.5], [8,2,-1, 1.8,12, 0xff3f85,6.5],
    [-3,7,-9, 8,.9, 0xffbc74,5.0], [3,5,9, 7,2.4, 0xdce9ff,5.2],
    [0,11,-2, 14,2.2, 0x9abbe0,3.4], [6,-1,4, 4,.48, 0x46dffa,4.5],
    [-7,0,-7, 1.2,9, 0xcbd1ff,3.8]
  ];
  for (const [x,y,z,w,h,color,gain] of strips) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(w,h),
      new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(gain),side:THREE.DoubleSide}));
    card.position.set(x,y,z); card.lookAt(0,0,0); stage.add(card);
  }
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(stage, .018, .1, 55);
  scene.environment = target.texture;
  scene.environmentIntensity = .85;
  generator.dispose();
  stage.traverse(object => {
    if (object.isMesh) { object.geometry.dispose(); object.material.dispose(); }
  });
}
bakeNightEnvironment();

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, 460);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.34,
  0.38,
  0.96
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Moody cyber-night directional & hemisphere lighting
const hemiLight = new THREE.HemisphereLight(0xa4c3e5, 0x3a233a, 1.18);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xc2e6ff, 1.75);
keyLight.position.set(18, 28, 12);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xff2c86, 1.1);
rimLight.position.set(-22, 16, -32);
scene.add(rimLight);

// ============================================================================
// 2. World, Bike, Traffic, Audio
// ============================================================================
const world = new CyberWorld(scene);
const bike = new Hoverbike(scene);
const traffic = new TrafficManager(scene);
traffic.reset();
const audio = new SynthAudio();
const emitters = [];
const nearestFirst = (a,b) => a.distanceToBike - b.distanceToBike;

function updateRoadLights() {
  emitters.length=0;
  for (const list of [traffic.obstacles, traffic.pickups]) {
    for (const emitter of list) {
      const p=emitter.mesh.position;
      if (p.z > bike.z + 1.5) continue;
      emitter.distanceToBike=(p.x-bike.x)**2+(p.z-bike.z)**2;
      emitters.push(emitter);
    }
  }
  emitters.sort(nearestFirst);
  const u=world.roadMat.uniforms, count=Math.min(emitters.length,8);
  u.uTrafficCount.value=count;
  for(let i=0;i<count;i++) {
    const e=emitters[i], p=e.mesh.position, c=e.reflectionColor;
    u.uTrafficPos.value[i].set(p.x,e.lampHeight,p.z+e.lampZ);
    u.uTrafficCol.value[i].set(c.r,c.g,c.b);
  }
}

// ============================================================================
// 3. Game State & DOM References
// ============================================================================
const STORAGE_KEY = 'neon_rain_runner_best_v1';
let bestScore = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10) || 0;

const state = {
  mode: 'title', // 'title' | 'playing' | 'paused' | 'gameover'
  autopilot: false,
  cameraIdx: 0,
  score: 0,
  distKm: 0,
  speed: 56,
  topSpeedKmh: 0,
  nitro: 100,
  shields: 3,
  maxShields: 3,
  combo: 1.0,
  maxCombo: 1.0,
  comboTimer: 0,
  nearMissCount: 0,
  sectorIdx: 0,
  shake: 0,
  boostSurgeTimer: 0
};

const keys = {
  left: false,
  right: false,
  boost: false,
  brake: false
};

const elHudTop = document.getElementById('hud-top');
const elHudBottom = document.getElementById('hud-bottom');
const elTitle = document.getElementById('screen-title');
const elPause = document.getElementById('screen-pause');
const elGameOver = document.getElementById('screen-gameover');
const elDamageFlash = document.getElementById('damage-flash');

const elSector = document.getElementById('sector-label');
const elScore = document.getElementById('score-val');
const elDist = document.getElementById('dist-val');
const elBest = document.getElementById('best-val');
const elComboBanner = document.getElementById('combo-banner');
const elComboMult = document.getElementById('combo-mult');
const elComboTag = document.getElementById('combo-tag');
const elComboBar = document.getElementById('combo-bar-fill');
const elSpeed = document.getElementById('speed-val');
const elNitroPct = document.getElementById('nitro-pct');
const elNitroFill = document.getElementById('nitro-fill');
const elShieldPips = document.getElementById('shield-pips');
const elCallouts = document.getElementById('callout-feed');

const btnAutopilot = document.getElementById('btn-autopilot');
const btnCamera = document.getElementById('btn-camera');
const btnBgm = document.getElementById('btn-bgm');
const btnSound = document.getElementById('btn-sound');

function pushCallout(text, style = '') {
  const div = document.createElement('div');
  div.className = `callout-item ${style}`;
  div.textContent = text;
  elCallouts.appendChild(div);
  setTimeout(() => div.remove(), 1180);
}

function syncShieldUI() {
  const pips = elShieldPips.querySelectorAll('.pip');
  pips.forEach((pip, idx) => {
    pip.classList.remove('active', 'low');
    if (idx < state.shields) {
      pip.classList.add(state.shields === 1 ? 'low' : 'active');
    }
  });
}

function updateTopButtons() {
  btnAutopilot.textContent = `AI 领航: ${state.autopilot ? '开' : '关'}`;
  btnAutopilot.classList.toggle('active', state.autopilot);
  btnAutopilot.setAttribute('aria-pressed',String(state.autopilot));
  elHudBottom.classList.toggle('ai-driving',state.autopilot);
  btnCamera.textContent = `镜头: ${CAMERA_MODES[state.cameraIdx]}`;
  if (btnBgm) {
    btnBgm.textContent = `音乐: ${audio.bgmEnabled ? '开' : '关'}`;
    btnBgm.classList.toggle('active', audio.bgmEnabled);
  }
  btnSound.textContent = `音效: ${audio.enabled ? '开' : '关'}`;
  btnSound.classList.toggle('active', audio.enabled);
}

function startRun(enableAutopilot = false) {
  audio.init();
  state.mode = 'playing';
  state.autopilot = enableAutopilot;
  state.score = 0;
  state.distKm = 0;
  state.speed = SECTORS[0].baseSpeed;
  state.topSpeedKmh = 0;
  state.nitro = 100;
  state.shields = state.maxShields;
  state.combo = 1.0;
  state.maxCombo = 1.0;
  state.comboTimer = 0;
  state.nearMissCount = 0;
  state.sectorIdx = 0;
  state.shake = 0;
  state.boostSurgeTimer = 0;

  bike.reset();
  traffic.reset();

  elTitle.classList.add('hidden');
  elPause.classList.add('hidden');
  elGameOver.classList.add('hidden');
  elHudTop.classList.remove('hidden');
  elHudBottom.classList.remove('hidden');
  elBest.textContent = bestScore.toLocaleString();
  elSector.textContent = SECTORS[0].name;

  syncShieldUI();
  updateTopButtons();
  pushCallout(enableAutopilot ? 'AI 领航巡航启动' : '引擎点火 · 极速出发', 'cyan');
}

function triggerGameOver() {
  state.mode = 'gameover';
  document.body.classList.remove('overdrive');
  const finalScore = Math.floor(state.score);
  if (finalScore > bestScore) {
    bestScore = finalScore;
    localStorage.setItem(STORAGE_KEY, String(bestScore));
  }

  document.getElementById('go-score').textContent = finalScore.toLocaleString();
  document.getElementById('go-best').textContent = bestScore.toLocaleString();
  document.getElementById('go-dist').textContent = `${state.distKm.toFixed(2)} km`;
  document.getElementById('go-nearmiss').textContent = `${state.nearMissCount} 次`;
  document.getElementById('go-combo').textContent = `×${state.maxCombo.toFixed(1)}`;
  document.getElementById('go-topspeed').textContent = `${Math.round(state.topSpeedKmh)} km/h`;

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

// ============================================================================
// 4. Input & UI Event Listeners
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
  traffic.reset();
});

btnAutopilot.addEventListener('click', () => {
  state.autopilot = !state.autopilot;
  updateTopButtons();
  pushCallout(state.autopilot ? 'AI 领航已接管' : '手动操控已恢复');
});

btnCamera.addEventListener('click', () => {
  state.cameraIdx = (state.cameraIdx + 1) % CAMERA_MODES.length;
  updateTopButtons();
});

if (btnBgm) {
  btnBgm.addEventListener('click', () => {
    audio.init();
    audio.setBgmEnabled(!audio.bgmEnabled);
    updateTopButtons();
  });
}
btnSound.addEventListener('click', () => {
  audio.init();
  audio.setEnabled(!audio.enabled);
  updateTopButtons();
});

document.getElementById('btn-pause').addEventListener('click', togglePause);

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    if (state.mode === 'playing') e.preventDefault();
    keys.boost = true;
  }
  if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.brake = true;

  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && state.mode === 'playing' && !state.autopilot) {
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir !== 0 && state.nitro >= 10) {
      if (bike.triggerDash(dir)) {
        state.nitro = Math.max(0, state.nitro - 10);
        audio.playDash();
        traffic.spawnBurst(bike.x, 0.5, 0.8, 0x00f0ff, 10);
      }
    }
  }

  if (e.code === 'Enter' && state.mode === 'title') startRun(false);
  if (e.code === 'KeyR' && (state.mode === 'gameover' || state.mode === 'playing')) startRun(false);
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.mode === 'playing' || state.mode === 'paused') togglePause();
  }
  if (e.code === 'KeyC') {
    state.cameraIdx = (state.cameraIdx + 1) % CAMERA_MODES.length;
    updateTopButtons();
  }
  if (e.code === 'KeyT' && state.mode === 'playing') {
    state.autopilot = !state.autopilot;
    updateTopButtons();
    pushCallout(state.autopilot ? 'AI 领航已接管' : '手动操控已恢复');
  }
  if (e.code === 'KeyM') {
    audio.init();
    audio.setEnabled(!audio.enabled);
    updateTopButtons();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') keys.boost = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.brake = false;
});

function resizeRenderTargets() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const ratio=pixelBudget()*resolutionScale;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w,h);
  composer.setPixelRatio(ratio);
  composer.setSize(w,h);
  bloomPass.setSize(Math.ceil(w*ratio*.65),Math.ceil(h*ratio*.65));
}
resizeRenderTargets();
window.addEventListener('resize',resizeRenderTargets);

// ============================================================================
// 5. Main Render & Gameplay Loop
// ============================================================================
const clock = new THREE.Clock();
let elapsed = 0;

const camPosSmooth = new THREE.Vector3(0, 3.1, 7.6);
const camLookSmooth = new THREE.Vector3(0, 1.3, -24);

const targetCamPos = new THREE.Vector3();
const targetLook = new THREE.Vector3();
let frameTime=0, frameCount=0, stableWindows=0;
function trackFrameBudget(delta) {
  if(document.hidden || delta>.12 || delta<=0) return;
  frameTime+=delta; frameCount++;
  if(frameCount<90) return;
  const average=frameTime/frameCount, previous=resolutionScale;
  if(average>.019) {resolutionScale=Math.max(.62,resolutionScale-.10);stableWindows=0;}
  else if(average<.0173 && ++stableWindows>=5) {resolutionScale=Math.min(1,resolutionScale+.05);stableWindows=0;}
  else if(average>=.0173) stableWindows=0;
  if(resolutionScale!==previous) resizeRenderTargets();
  frameTime=0;frameCount=0;
}

function animate() {
  requestAnimationFrame(animate);
  const rawDelta=clock.getDelta();
  const dt=Math.min(rawDelta,.05);

  if (state.mode === 'paused') {
    audio.updateEngine(0, 0, false);
    return;
  }

  trackFrameBudget(rawDelta);
  elapsed += dt;

  const isTitle = state.mode === 'title';
  const isPlaying = state.mode === 'playing';
  const isActiveRun = isPlaying;

  // Steering & Boost logic
  let steer = 0;
  let boosting = false;
  let braking = false;

  if (isTitle || (isPlaying && state.autopilot)) {
    const plan = traffic.computeAutopilotSteer(bike.x,bike.vx,state.speed,elapsed);
    steer = plan.steer;
    braking = plan.brake;
    boosting = isPlaying && state.nitro > 45 && plan.boost;
  } else if (isPlaying) {
    steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    boosting = keys.boost && state.nitro > 2;
    braking = keys.brake;
  }

  // Boost surge from golden overdrive gates
  if (state.boostSurgeTimer > 0) {
    state.boostSurgeTimer = Math.max(0, state.boostSurgeTimer - dt);
    boosting = !(state.autopilot && braking);
  }

  // Nitro consumption & passive regeneration
  if (isActiveRun) {
    if (boosting && state.boostSurgeTimer <= 0) {
      state.nitro = Math.max(0, state.nitro - dt * 26);
    } else {
      state.nitro = Math.min(100, state.nitro + dt * 5.2);
    }
  }

  // Dynamic speed target based on Sector, Boost & Brake
  const sectorObj = SECTORS[state.sectorIdx];
  let targetSpeed = isTitle ? 54 : sectorObj.baseSpeed;
  if (isActiveRun) {
    if (boosting) targetSpeed += 42;
    else if (braking) targetSpeed -= state.autopilot ? 26 : 18;
  } else if (state.mode === 'gameover') {
    targetSpeed = 12;
  }

  state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 4.5);
  const kmh = state.speed * 3.45;
  if (isActiveRun && kmh > state.topSpeedKmh) state.topSpeedKmh = kmh;

  // Update Hoverbike & World
  bike.update(dt, elapsed, steer, state.speed, boosting && isActiveRun);
  world.update(dt, elapsed, state.speed, bike.root.position, bike.overdrive);

  // Update Traffic & Gameplay Events
  traffic.update(dt, elapsed, state.speed, bike, state.sectorIdx + 1, {
    onHit: () => {
      if (!isActiveRun) return;
      bike.triggerHit();
      state.shields -= 1;
      state.combo = 1.0;
      state.comboTimer = 0;
      state.speed = Math.max(36, state.speed * 0.62);
      state.shake = 0.65;
      audio.playHit();
      syncShieldUI();

      elDamageFlash.classList.add('hit');
      setTimeout(() => elDamageFlash.classList.remove('hit'), 160);

      if (state.shields <= 0) {
        triggerGameOver();
      } else {
        pushCallout('护盾受损 · 注意规避', 'magenta');
      }
    },
    onNearMiss: () => {
      if (!isActiveRun) return;
      state.nearMissCount += 1;
      state.combo = Math.min(8.0, +(state.combo + 0.5).toFixed(1));
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      state.comboTimer = 3.8;
      state.nitro = Math.min(100, state.nitro + 14);
      const pts = Math.round(150 * state.combo * (boosting ? 1.5 : 1));
      state.score += pts;
      state.shake = Math.max(state.shake, 0.14);
      audio.playNearMiss(state.combo);
      pushCallout(`极限擦身 NEAR MISS +${pts}`, 'magenta');
    },
    onPickup: (p) => {
      if (!isActiveRun) return;
      const gain = p.isGate ? 45 : 22;
      state.nitro = Math.min(100, state.nitro + gain);
      const pts = Math.round((p.isGate ? 400 : 200) * state.combo);
      state.score += pts;
      if (p.isGate) {
        state.boostSurgeTimer = 1.5;
        state.combo = Math.min(8.0, +(state.combo + 0.5).toFixed(1));
        state.comboTimer = 4.2;
        pushCallout(`极速门 OVERDRIVE +${pts}`, 'gold');
      } else {
        pushCallout(`能量核心 +${pts}`, 'cyan');
      }
      audio.playPickup(p.isGate);
    }
  });

  updateRoadLights();

  // Distance, Score & Sector Progression
  if (isActiveRun) {
    const distDeltaKm = (state.speed * dt) / 300;
    state.distKm += distDeltaKm;
    state.score += state.speed * dt * 1.45 * state.combo * (boosting ? 1.6 : 1.0);

    // Check sector upgrade
    for (let i = SECTORS.length - 1; i >= 0; i--) {
      if (state.distKm >= SECTORS[i].distKm && i > state.sectorIdx) {
        state.sectorIdx = i;
        elSector.textContent = SECTORS[i].name;
        state.shields = Math.min(state.maxShields, state.shields + 1);
        syncShieldUI();
        audio.playSectorUp();
        pushCallout(`进入 ${SECTORS[i].name} · 护盾恢复`, 'gold');
        break;
      }
    }

    // Combo decay timer
    if (state.comboTimer > 0) {
      state.comboTimer = Math.max(0, state.comboTimer - dt);
      elComboBanner.classList.remove('hidden');
      elComboMult.textContent = `×${state.combo.toFixed(1)}`;
      elComboTag.textContent = boosting ? 'OVERDRIVE CHAIN' : 'NEAR MISS CHAIN';
      elComboBar.style.transform = `scaleX(${Math.min(1, state.comboTimer / 3.8)})`;
    } else {
      state.combo = 1.0;
      elComboBanner.classList.add('hidden');
    }

    // HUD Telemetry Updates
    elScore.textContent = String(Math.floor(state.score)).padStart(6, '0');
    elDist.textContent = state.distKm.toFixed(2);
    elSpeed.textContent = String(Math.round(kmh));
    elNitroPct.textContent = `${Math.round(state.nitro)}%`;
    elNitroFill.style.width = `${state.nitro}%`;
    document.body.classList.toggle('overdrive', boosting);
  } else {
    document.body.classList.remove('overdrive');
  }

  // Audio telemetry
  const speedNorm = THREE.MathUtils.clamp((state.speed - 45) / 80, 0, 1);
  audio.updateEngine(speedNorm, bike.overdrive, isActiveRun);

  // Dynamic Camera Rig (Title Sweep / Chase / Low / Cinema)
  let targetFov = 62;

  if (isTitle) {
    targetCamPos.set(bike.x * 0.65 + Math.sin(elapsed * 0.45) * 2.2, 2.55, 6.8);
    targetLook.set(bike.x * 0.4, 1.8, -32);
    targetFov = 58;
  } else if (state.cameraIdx === 0) {
    // Classic dynamic chase cam
    targetCamPos.set(bike.x * 0.78, 2.75 - bike.overdrive * 0.25, 6.75 + bike.overdrive * 0.65);
    targetLook.set(bike.x * 0.6, 1.35, -26);
    targetFov = 62 + bike.overdrive * 14 + speedNorm * 6;
  } else if (state.cameraIdx === 1) {
    // Low wet-asphalt skimming cam
    targetCamPos.set(bike.x * 0.92, 1.45, 3.6);
    targetLook.set(bike.x * 0.85, 1.15, -34);
    targetFov = 70 + bike.overdrive * 15;
  } else {
    // Dramatic offset cinema cam
    targetCamPos.set(bike.x * 0.55 + 2.8, 3.3, 8.2);
    targetLook.set(bike.x * 0.65, 1.4, -22);
    targetFov = 56 + bike.overdrive * 10;
  }

  camPosSmooth.lerp(targetCamPos, Math.min(1, dt * 8.5));
  camLookSmooth.lerp(targetLook, Math.min(1, dt * 10));

  // Apply impact / near-miss camera shake
  state.shake = Math.max(0, state.shake - dt * 2.8);
  const shakeAmt = state.shake * 0.45 + bike.overdrive * 0.025;
  camera.position.set(
    camPosSmooth.x + (Math.random() - 0.5) * shakeAmt,
    camPosSmooth.y + (Math.random() - 0.5) * shakeAmt,
    camPosSmooth.z
  );
  camera.lookAt(camLookSmooth);
  camera.rotation.z += -bike.bank * 0.14;

  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7);
  camera.updateProjectionMatrix();

  // Slightly boost bloom during nitro overdrive
  bloomPass.strength = 0.34 + bike.overdrive * 0.12;

  composer.render();
}

animate();
