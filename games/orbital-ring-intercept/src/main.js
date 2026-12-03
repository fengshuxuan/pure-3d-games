import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { OrbitalSpace } from './space.js';
import { PlayerShip } from './ship.js';
import { CombatManager } from './enemies.js';
import { SpaceAudio } from './audio.js';

const CAMERA_MODES = ['追尾', '座舱近景', '电影斜角'];
const WAVE_NAMES = [
  'WAVE 01 // 先锋侦察编队',
  'WAVE 02 // 重装炮艇突击',
  'WAVE 03 // 利维坦母舰降临'
];

// ============================================================================
// 1. Renderer, Scene, Camera, Post-Processing & Lighting
// ============================================================================
const container = document.getElementById('canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
function viewportPixelRatio() {
  const pixels = Math.max(1, window.innerWidth * window.innerHeight);
  return Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(2304000 / pixels));
}
renderer.setPixelRatio(viewportPixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 1200);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.48,
  0.5,
  0.82
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const sunDir = new THREE.Vector3(0.83, 0.26, 0.49).normalize();
const sunLight = new THREE.DirectionalLight(0xffe7c2, 3.0);
sunLight.position.copy(sunDir).multiplyScalar(160);
scene.add(sunLight);

// Cool icy planetary bounce light from the gas giant & rings
const ringBounce = new THREE.DirectionalLight(0xb3d9ff, 1.38);
ringBounce.position.set(-61, 68, 105);
scene.add(ringBounce);

const hemiLight = new THREE.HemisphereLight(0xb6cede, 0x645768, 0.83);
scene.add(hemiLight);

// ============================================================================
// 2. World, Ship, Combat, Audio
// ============================================================================
const space = new OrbitalSpace(scene, sunDir);
const ship = new PlayerShip(scene);
const combat = new CombatManager(scene);
const audio = new SpaceAudio();

// Bake subtle PMREM environment from space sky for metallic fighter reflections
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), space.skyMat));
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.72;
  pmrem.dispose();
}

// ============================================================================
// 3. Game State & DOM References
// ============================================================================
const STORAGE_KEY = 'orbital_ring_intercept_best_v1';
let bestScore = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10) || 0;

const state = {
  mode: 'title', // 'title' | 'playing' | 'paused' | 'ended'
  autopilot: false,
  cameraIdx: 0,
  wave: 1,
  score: 0,
  kills: 0,
  missileHits: 0,
  shield: 100,
  hull: 100,
  shieldDelay: 0,
  boost: 100,
  fireCooldown: 0,
  missileCooldown: 0,
  locking: false,
  lockedTargets: [],
  shake: 0,
  wavePauseTimer: 0,
  victoryDelay: 0,
  aiSalvoTimer: 2.2
};

const input = {
  left: false,
  right: false,
  up: false,
  down: false,
  fire: false,
  boost: false,
  mouseX: 0, // normalized -1..1
  mouseY: 0,
  mouseActive: false
};

const elHudTop = document.getElementById('hud-top');
const elHudBottom = document.getElementById('hud-bottom');
const elMarkers = document.getElementById('hud-markers');
const elReticle = document.getElementById('reticle');
const elLockReadout = document.getElementById('lock-readout');
const elDamageVig = document.getElementById('damage-vignette');
const elCallouts = document.getElementById('callout-stack');

const elTitle = document.getElementById('screen-title');
const elPause = document.getElementById('screen-pause');
const elEnd = document.getElementById('screen-end');

const elWaveLabel = document.getElementById('wave-label');
const elScore = document.getElementById('score-val');
const elKills = document.getElementById('kills-val');
const elHostiles = document.getElementById('hostiles-val');
const elBest = document.getElementById('best-val');

const elBossWrap = document.getElementById('boss-bar-wrap');
const elBossTurrets = document.getElementById('boss-turrets');
const elBossFill = document.getElementById('boss-hp-fill');

const elShieldFill = document.getElementById('shield-fill');
const elShieldPct = document.getElementById('shield-pct');
const elHullFill = document.getElementById('hull-fill');
const elHullPct = document.getElementById('hull-pct');
const elBoostFill = document.getElementById('boost-fill');
const elBoostPct = document.getElementById('boost-pct');
const elMissileBadge = document.getElementById('missile-badge');
const elMissileStatus = document.getElementById('missile-status');

const btnAutopilot = document.getElementById('btn-autopilot');
const btnCamera = document.getElementById('btn-camera');
const btnBgm = document.getElementById('btn-bgm');
const btnSound = document.getElementById('btn-sound');

function pushCallout(text, variant = '') {
  const div = document.createElement('div');
  div.className = `callout ${variant}`;
  div.textContent = text;
  elCallouts.appendChild(div);
  setTimeout(() => div.remove(), 1580);
}

function updateButtons() {
  btnAutopilot.textContent = `AI 王牌: ${state.autopilot ? '开' : '关'}`;
  btnAutopilot.classList.toggle('active', state.autopilot);
  btnCamera.textContent = `视角: ${CAMERA_MODES[state.cameraIdx]}`;
  if (btnBgm) {
    btnBgm.textContent = `音乐: ${audio.bgmEnabled ? '开' : '关'}`;
    btnBgm.classList.toggle('active', audio.bgmEnabled);
  }
  btnSound.textContent = `音效: ${audio.enabled ? '开' : '关'}`;
  btnSound.classList.toggle('active', audio.enabled);
}

function startGame(autoMode = false) {
  audio.init();
  state.mode = 'playing';
  state.autopilot = autoMode;
  state.wave = 1;
  state.score = 0;
  state.kills = 0;
  state.missileHits = 0;
  state.shield = 100;
  state.hull = 100;
  state.shieldDelay = 0;
  state.boost = 100;
  state.fireCooldown = 0;
  state.missileCooldown = 0;
  state.locking = false;
  state.lockedTargets = [];
  state.shake = 0;
  state.wavePauseTimer = 0;
  state.aiSalvoTimer = 2.7;
  state.victoryDelay = 0;
  clearTargetMarkers();
  elLockReadout.classList.add('hidden');
  elMissileBadge.classList.remove('charging');

  ship.reset();
  combat.reset();
  combat.spawnWave(1);

  elTitle.classList.add('hidden');
  elPause.classList.add('hidden');
  elEnd.classList.add('hidden');
  elHudTop.classList.remove('hidden');
  elHudBottom.classList.remove('hidden');
  elReticle.classList.remove('hidden');
  elBossWrap.classList.add('hidden');
  elBest.textContent = bestScore.toLocaleString();
  elWaveLabel.textContent = WAVE_NAMES[0];

  updateButtons();
  audio.playWaveAlert();
  pushCallout(autoMode ? 'AI 王牌接管 · 拦截行动开始' : '弹射成功 · 拦截先锋编队', '');
}

function finishMission(victory) {
  state.mode = 'ended';
  state.locking = false;
  state.lockedTargets = [];
  elReticle.classList.add('hidden');
  clearTargetMarkers();

  const finalScore = Math.floor(state.score + (victory ? 2500 : 0));
  if (finalScore > bestScore) {
    bestScore = finalScore;
    localStorage.setItem(STORAGE_KEY, String(bestScore));
  }

  document.getElementById('end-eyebrow').textContent = victory ? 'MISSION ACCOMPLISHED // 胜 利' : 'FIGHTER LOST // 战机损毁';
  document.getElementById('end-title').textContent = victory ? '利维坦母舰已摧毁 · 轨道防线守住！' : '拦截失败 · 防线告急';
  document.getElementById('end-score').textContent = finalScore.toLocaleString();
  document.getElementById('end-best').textContent = bestScore.toLocaleString();
  document.getElementById('end-kills').textContent = `${state.kills} 架`;
  document.getElementById('end-missiles').textContent = `${state.missileHits} 发`;
  elEnd.classList.remove('hidden');
}

function releaseMissileSalvo() {
  if (!state.locking) return;
  state.locking = false;
  elReticle.classList.remove('locking');
  elLockReadout.classList.add('hidden');
  elMissileBadge.classList.remove('charging');

  if (state.lockedTargets.length > 0 && state.missileCooldown <= 0) {
    combat.fireMissileSalvo(ship.root.position, state.lockedTargets);
    audio.playMissileSalvo(state.lockedTargets.length);
    pushCallout(`齐射导弹发射 ×${state.lockedTargets.length}`, 'amber');
    state.missileCooldown = 2.6;
  }
  state.lockedTargets = [];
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
document.getElementById('btn-start').addEventListener('click', () => startGame(false));
document.getElementById('btn-demo').addEventListener('click', () => startGame(true));
document.getElementById('btn-resume').addEventListener('click', togglePause);
document.getElementById('btn-restart-pause').addEventListener('click', () => startGame(state.autopilot));
document.getElementById('btn-retry').addEventListener('click', () => startGame(false));
document.getElementById('btn-back-title').addEventListener('click', () => {
  state.mode = 'title';
  elEnd.classList.add('hidden');
  elHudTop.classList.add('hidden');
  elHudBottom.classList.add('hidden');
  elTitle.classList.remove('hidden');
  ship.reset();
  combat.reset();
  combat.spawnWave(1);
});

btnAutopilot.addEventListener('click', () => {
  state.autopilot = !state.autopilot;
  updateButtons();
  pushCallout(state.autopilot ? 'AI 王牌已接管战机' : '恢复手动驾驶');
});
btnCamera.addEventListener('click', () => {
  state.cameraIdx = (state.cameraIdx + 1) % CAMERA_MODES.length;
  updateButtons();
});
if (btnBgm) {
  btnBgm.addEventListener('click', () => {
    audio.init();
    audio.setBgmEnabled(!audio.bgmEnabled);
    updateButtons();
  });
}
btnSound.addEventListener('click', () => {
  audio.init();
  audio.setEnabled(!audio.enabled);
  updateButtons();
});
document.getElementById('btn-pause').addEventListener('click', togglePause);

window.addEventListener('pointermove', (e) => {
  input.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
  input.mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
  input.mouseActive = true;
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'playing' || state.autopilot) return;
  audio.init();
  if (e.button === 0) input.fire = true;
  if (e.button === 2 && state.missileCooldown <= 0) {
    state.locking = true;
    state.lockedTargets = [];
  }
});

window.addEventListener('pointerup', (e) => {
  if (e.button === 0) input.fire = false;
  if (e.button === 2) releaseMissileSalvo();
});

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = true;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = true;
  if (e.code === 'KeyW' || e.code === 'ArrowUp') input.up = true;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') input.down = true;
  if (e.code === 'Space' || e.code === 'KeyJ') {
    if (state.mode === 'playing') e.preventDefault();
    input.fire = true;
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.boost = true;
  if ((e.code === 'KeyE' || e.code === 'KeyK') && state.mode === 'playing' && !state.autopilot && state.missileCooldown <= 0) {
    if (!state.locking) {
      state.locking = true;
      state.lockedTargets = [];
    }
  }
  if (e.code === 'KeyQ' && state.mode === 'playing' && !state.autopilot) {
    const dir = input.left ? -1 : 1;
    if (ship.triggerBarrelRoll(dir)) {
      audio.playRoll();
      pushCallout('桶滚规避 BARREL ROLL', '');
    }
  }
  if (e.code === 'KeyT' && state.mode === 'playing') {
    state.autopilot = !state.autopilot;
    updateButtons();
  }
  if (e.code === 'KeyC') {
    state.cameraIdx = (state.cameraIdx + 1) % CAMERA_MODES.length;
    updateButtons();
  }
  if (e.code === 'KeyM') {
    audio.init();
    audio.setEnabled(!audio.enabled);
    updateButtons();
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.mode === 'playing' || state.mode === 'paused') togglePause();
  }
  if (e.code === 'KeyR' && (state.mode === 'ended' || state.mode === 'playing')) startGame(false);
  if (e.code === 'Enter' && state.mode === 'title') startGame(false);
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = false;
  if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = false;
  if (e.code === 'KeyW' || e.code === 'ArrowUp') input.up = false;
  if (e.code === 'KeyS' || e.code === 'ArrowDown') input.down = false;
  if (e.code === 'Space' || e.code === 'KeyJ') input.fire = false;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.boost = false;
  if (e.code === 'KeyE' || e.code === 'KeyK') releaseMissileSalvo();
});

function syncViewport() {
  const width = window.innerWidth, height = window.innerHeight;
  const ratio = viewportPixelRatio();
  if (renderer.getPixelRatio() !== ratio) {
    renderer.setPixelRatio(ratio);
    composer.setPixelRatio(ratio);
  }
  renderer.setSize(width, height);
  composer.setSize(width, height);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
  space.stars.material.uniforms.uPixelRatio.value = ratio;
}
window.addEventListener('resize', syncViewport);
syncViewport();

// ============================================================================
// 5. Screen-Space Projection for Target Brackets & Reticle Aiming
// ============================================================================
const projVec = new THREE.Vector3();
const reticleNDC = new THREE.Vector2(0, 0);
const raycaster = new THREE.Raycaster();

function projectToScreen(worldPos) {
  projVec.copy(worldPos).project(camera);
  return {
    x: (projVec.x * 0.5 + 0.5) * window.innerWidth,
    y: (-projVec.y * 0.5 + 0.5) * window.innerHeight,
    visible: projVec.z > -1 && projVec.z < 1
  };
}

const markers = new Map();
const markerWorld = new THREE.Vector3();

function clearTargetMarkers() {
  markers.clear();
  elMarkers.replaceChildren();
}

function renderTargetMarkers(targets, retScreenX, retScreenY) {
  state.lockedTargets = state.lockedTargets.filter(target => targets.includes(target));
  for (const [target, marker] of markers) {
    if (!targets.includes(target)) {
      marker.box.remove();
      markers.delete(target);
    }
  }
  for (const target of targets) {
    let marker = markers.get(target);
    if (!marker) {
      const box = document.createElement('div');
      const label = document.createElement('span');
      const health = document.createElement('span');
      const fill = document.createElement('i');
      box.className = 'target-box' + (target.kind === 'core' || target.kind === 'turret' ? ' turret' : '');
      label.className = 'target-label'; health.className = 'target-health';
      health.append(fill); box.append(label,health);
      elMarkers.append(box);
      marker = {box,label,health,fill};
      markers.set(target,marker);
    }
    const sp = projectToScreen(combat.getTargetWorldPos(target,markerWorld));
    const visible = sp.visible && sp.x > -30 && sp.x < window.innerWidth+30 &&
      sp.y > -30 && sp.y < window.innerHeight+30;
    marker.box.hidden = !visible;
    if (!visible) continue;
    if (state.locking && state.lockedTargets.length < 6 && !state.lockedTargets.includes(target)
        && Math.hypot(sp.x-retScreenX,sp.y-retScreenY) < 145) {
      state.lockedTargets.push(target);
      audio.playLockBeep(state.lockedTargets.length);
    }
    const lock = state.lockedTargets.indexOf(target);
    marker.box.style.transform = `translate3d(${sp.x}px,${sp.y}px,0)`;
    marker.box.classList.toggle('locked',lock>=0);
    const label = lock>=0 ? `LOCK 0${lock+1}` : (target.kind==='core' ? 'CORE' : '');
    if (marker.label.textContent !== label) marker.label.textContent = label;
    marker.health.hidden = target.kind==='interceptor' || target.hp>=target.maxHp;
    if (!marker.health.hidden) marker.fill.style.width = `${100*target.hp/target.maxHp}%`;
  }
}

// Spawn ambient backdrop squadron for live title screen
combat.spawnWave(1);

// ============================================================================
// 6. Main Loop
// ============================================================================
const clock = new THREE.Clock();
let elapsed = 0;
const camSmooth = new THREE.Vector3(0, 3.0, 10.5);
const lookSmooth = new THREE.Vector3(0, 0.5, -45);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.mode === 'paused') {
    audio.updateEngine(0, false);
    composer.render();
    return;
  }

  elapsed += dt;
  const isPlaying = state.mode === 'playing';
  const isTitle = state.mode === 'title';

  const targets = combat.getLockableTargets();

  // Flight control & AI Ace Autopilot
  let ix = 0, iy = 0, boosting = false, firing = false;
  let aimWorld = new THREE.Vector3(ship.x, ship.y, -80);

  if (isTitle) {
    ix = Math.sin(elapsed * 0.65) * 0.48;
    iy = Math.cos(elapsed * 0.5) * 0.35;
  } else if (isPlaying && state.autopilot) {
    // AI Ace: tracks nearest threat, weaves gracefully, barrel-rolls incoming fire, and launches Macross salvos!
    let focus = targets[0] || null;
    if (focus) {
      const tp = combat.getTargetWorldPos(focus);
      const leadX = THREE.MathUtils.clamp(tp.x * 0.72, -12, 12);
      const leadY = THREE.MathUtils.clamp(tp.y * 0.72, -5.8, 6.8);
      ix = THREE.MathUtils.clamp((leadX - ship.x) * 0.25 + Math.sin(elapsed * 1.4) * 0.28, -1, 1);
      iy = THREE.MathUtils.clamp((leadY - ship.y) * 0.25 + Math.cos(elapsed * 1.1) * 0.22, -1, 1);
      aimWorld.copy(tp);
      firing = true;

      // Barrel roll if an enemy bolt approaches closely
      for (const b of combat.enemyBolts) {
        if (b.mesh.position.distanceTo(ship.root.position) < 12 && !ship.isRolling()) {
          ship.triggerBarrelRoll(Math.random() < 0.5 ? -1 : 1);
          audio.playRoll();
          break;
        }
      }

      // Periodically fire dramatic Macross multi-lock missile salvos!
      state.aiSalvoTimer -= dt;
      if (state.aiSalvoTimer <= 0 && state.missileCooldown <= 0 && targets.length > 0) {
        const lockSet = targets.slice(0, Math.min(5, targets.length));
        combat.fireMissileSalvo(ship.root.position, lockSet);
        audio.playMissileSalvo(lockSet.length);
        pushCallout(`AI 锁定齐射 ×${lockSet.length}`, 'amber');
        state.missileCooldown = 3.2;
        state.aiSalvoTimer = 3.6;
      }
    } else {
      ix = Math.sin(elapsed * 0.8) * 0.4;
      iy = Math.cos(elapsed * 0.7) * 0.3;
    }
    boosting = state.boost > 55 && Math.sin(elapsed * 0.7) > 0.3;
  } else if (isPlaying) {
    const keyX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const keyY = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    ix = keyX !== 0 ? keyX : (input.mouseActive ? THREE.MathUtils.clamp(input.mouseX * 1.15, -1, 1) : 0);
    iy = keyY !== 0 ? keyY : (input.mouseActive ? THREE.MathUtils.clamp(input.mouseY * 1.15, -1, 1) : 0);
    boosting = input.boost && state.boost > 3;
    firing = input.fire;
  }

  // Afterburner fuel & shield recharge
  if (isPlaying) {
    state.boost = boosting ? Math.max(0, state.boost - dt * 28) : Math.min(100, state.boost + dt * 14);
    state.missileCooldown = Math.max(0, state.missileCooldown - dt);
    state.fireCooldown = Math.max(0, state.fireCooldown - dt);
    if (state.shieldDelay > 0) {
      state.shieldDelay -= dt;
    } else if (state.shield < 100) {
      state.shield = Math.min(100, state.shield + dt * 11);
    }
  }

  const flightSpeed = 48 + ship.boostNorm * 44;
  ship.update(dt, elapsed, ix, iy, boosting && isPlaying, flightSpeed);
  space.update(dt, elapsed, flightSpeed, ship.boostNorm);

  // Camera rig
  const targetCam = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  let targetFov = 60;

  if (isTitle) {
    targetCam.set(ship.x * 0.5 + Math.sin(elapsed * 0.35) * 3.5, ship.y * 0.4 + 2.6, 11.2);
    targetLook.set(0, 1.5, -60);
    targetFov = 58;
  } else if (state.cameraIdx === 0) {
    targetCam.set(ship.x * 0.72, ship.y * 0.68 + 2.45, 9.6 + ship.boostNorm * 1.2);
    targetLook.set(ship.x * 0.85, ship.y * 0.75 + 0.35, -55);
    targetFov = 60 + ship.boostNorm * 12;
  } else if (state.cameraIdx === 1) {
    targetCam.set(ship.x * 0.96, ship.y * 0.96 + 0.95, 3.2);
    targetLook.set(ship.x, ship.y, -75);
    targetFov = 68 + ship.boostNorm * 12;
  } else {
    targetCam.set(ship.x * 0.55 + 4.4, ship.y * 0.55 + 3.2, 11.4);
    targetLook.set(ship.x * 0.8, ship.y * 0.7, -55);
    targetFov = 54 + ship.boostNorm * 10;
  }

  camSmooth.lerp(targetCam, Math.min(1, dt * 7.5));
  lookSmooth.lerp(targetLook, Math.min(1, dt * 9));

  state.shake = Math.max(0, state.shake - dt * 2.6);
  const shakeAmt = state.shake * 0.55 + ship.boostNorm * 0.035;
  camera.position.set(
    camSmooth.x + (Math.random() - 0.5) * shakeAmt,
    camSmooth.y + (Math.random() - 0.5) * shakeAmt,
    camSmooth.z
  );
  camera.lookAt(lookSmooth);
  camera.rotation.z += -ship.bank * 0.12;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // Compute manual aim reticle in screen & 3D world space (with subtle target magnetism!)
  let retX = window.innerWidth * 0.5;
  let retY = window.innerHeight * 0.5;
  if (isPlaying) {
    if (state.autopilot && targets.length > 0) {
      const sp = projectToScreen(aimWorld);
      if (sp.visible) {
        retX = sp.x;
        retY = sp.y;
      }
    } else if (input.mouseActive) {
      retX = (input.mouseX * 0.5 + 0.5) * window.innerWidth;
      retY = (-input.mouseY * 0.5 + 0.5) * window.innerHeight;
      reticleNDC.set(input.mouseX, input.mouseY);
      raycaster.setFromCamera(reticleNDC, camera);
      aimWorld.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, 85);

      // Gentle magnetic snap to closest target near reticle for satisfying dogfighting
      let bestDist = 72;
      const wp = new THREE.Vector3();
      for (const t of targets) {
        combat.getTargetWorldPos(t, wp);
        const sp = projectToScreen(wp);
        if (!sp.visible) continue;
        const d = Math.hypot(sp.x - retX, sp.y - retY);
        if (d < bestDist) {
          bestDist = d;
          aimWorld.copy(wp);
        }
      }
    }
    elReticle.style.left = `${retX}px`;
    elReticle.style.top = `${retY}px`;
  }

  // Fire twin plasma cannons
  if (isPlaying && firing && state.fireCooldown <= 0) {
    ship.root.updateMatrixWorld(true);
    combat.firePlayerLasers(ship.getMuzzleWorldPositions(), aimWorld);
    ship.flashCannons();
    audio.playLaser();
    state.fireCooldown = 0.125;
  }

  // Update combat entities & handle events
  combat.update(dt, elapsed, ship, isPlaying, {
    onTargetHit: (isMissile) => {
      if (isMissile) state.missileHits += 1;
      state.score += isMissile ? 40 : 15;
    },
    onTargetDestroyed: (target, isMissile) => {
      if (isMissile) state.missileHits += 1;
      state.kills += 1;
      state.score += target.points;
      state.shake = Math.max(state.shake, target.kind === 'turret' ? 0.42 : 0.2);
      audio.playExplosion(target.kind === 'turret' || target.kind === 'gunship');
      if (target.kind === 'turret') {
        pushCallout('母舰炮台已拆毁 +600', 'amber');
      }
    },
    onBossDefeated: (target, isMissile) => {
      if (isMissile) state.missileHits += 1;
      state.kills += 1;
      state.score += target.points;
      state.shake = 0.95;
      audio.playExplosion(true);
      pushCallout('利维坦核心殉爆！防线胜利！', 'amber');
      state.victoryDelay = 1.45;
    },
    onPlayerHit: (dmg) => {
      if (!isPlaying || state.victoryDelay > 0 || state.mode !== 'playing') return;
      state.shieldDelay = 3.2;
      state.shake = 0.55;
      ship.flashShield();
      audio.playPlayerHit();
      elDamageVig.classList.add('hit');
      setTimeout(() => elDamageVig.classList.remove('hit'), 170);

      if (state.shield > 0) {
        const absorbed = Math.min(state.shield, dmg);
        state.shield -= absorbed;
        const leftover = dmg - absorbed;
        if (leftover > 0) state.hull = Math.max(0, state.hull - leftover);
      } else {
        state.hull = Math.max(0, state.hull - dmg);
      }

      if (state.hull <= 0) {
        combat.spawnExplosion(ship.root.position, 2.2, 0x3cf0ff);
        audio.playExplosion(true);
        finishMission(false);
      }
    }
  });

  // Wave progression check
  if (state.victoryDelay > 0 && isPlaying) {
    state.victoryDelay = Math.max(0, state.victoryDelay-dt);
    if (state.victoryDelay === 0) finishMission(true);
  }
  if (state.mode === 'playing') {
    const liveTargets = combat.getLockableTargets();
    const remaining = liveTargets.length;
    if (remaining === 0 && !combat.pendingFlights.length && !combat.dreadnought && state.wave < 3) {
      state.wavePauseTimer += dt;
      if (state.wavePauseTimer > 2.25) {
        state.wave += 1;
        state.wavePauseTimer = 0;
        combat.spawnWave(state.wave);
        elWaveLabel.textContent = WAVE_NAMES[state.wave - 1];
        audio.playWaveAlert();
        pushCallout(
          state.wave === 3 ? '警告：利维坦级轨道母舰跃迁抵达！' : `第 ${state.wave} 波敌军编队接近`,
          state.wave === 3 ? 'crimson' : 'amber'
        );
      }
    }

    // Screen-space target markers & lock HUD
    renderTargetMarkers(liveTargets, retX, retY);
    elReticle.classList.toggle('locking', state.locking);
    if (state.locking) {
      elLockReadout.classList.remove('hidden');
      elLockReadout.textContent = `LOCK ${state.lockedTargets.length}/6`;
      elMissileBadge.classList.add('charging');
    }

    // Update Boss Dreadnought HUD bar
    if (combat.dreadnought && combat.dreadnought.alive) {
      elBossWrap.classList.remove('hidden');
      const aliveT = combat.dreadnought.turrets.filter((t) => t.alive).length;
      const totalHp = combat.dreadnought.turrets.reduce((s, t) => s + Math.max(0, t.hp), 0)
        + Math.max(0, combat.dreadnought.coreTarget.hp);
      const maxHp = combat.dreadnought.turrets.reduce((s, t) => s + t.maxHp, 0)
        + combat.dreadnought.coreTarget.maxHp;
      elBossTurrets.textContent = aliveT > 0 ? `炮台 ${aliveT}/6` : '核心暴露！';
      elBossFill.style.width = `${Math.max(0, (totalHp / maxHp) * 100)}%`;
    } else {
      elBossWrap.classList.add('hidden');
    }

    // Update Telemetry Gauges
    elScore.textContent = String(Math.floor(state.score)).padStart(6, '0');
    elKills.textContent = String(state.kills);
    elHostiles.textContent = String(remaining);
    elShieldFill.style.width = `${state.shield}%`;
    elShieldPct.textContent = `${Math.round(state.shield)}%`;
    elHullFill.style.width = `${state.hull}%`;
    elHullPct.textContent = `${Math.round(state.hull)}%`;
    elBoostFill.style.width = `${state.boost}%`;
    elBoostPct.textContent = `${Math.round(state.boost)}%`;
    elMissileStatus.textContent = state.missileCooldown > 0
      ? `装填中 ${state.missileCooldown.toFixed(1)}s`
      : (state.locking ? `已锁定 ${state.lockedTargets.length} 目标` : '齐射导弹就绪');
  }

  audio.updateEngine(ship.boostNorm, isPlaying);
  bloomPass.strength = 0.32 + ship.boostNorm * 0.12;
  composer.render();
}

animate();
