import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createPolarWorld, MOODS } from './world.js';
import { createCombatSystem, TOWER_DEFS } from './combat.js';
import { AuroraAudio } from './audio.js';

// Renderer & Scene
const container = document.getElementById('canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
function pixelRatio() {
  return Math.min(window.devicePixelRatio, 1.5, Math.sqrt(2300000/(innerWidth*innerHeight)));
}
renderer.setPixelRatio(pixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.2, 320);
camera.position.set(15.5, 21.5, 25.5);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0, 0.5, 0.5);
controls.minDistance = 12;
controls.maxDistance = 54;
controls.maxPolarAngle = Math.PI * 0.44;
controls.minPolarAngle = 0.22;

// Post-processing (Restrained UnrealBloomPass threshold >= 0.85 for crisp snow + vivid lasers/aurora)
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.42,
  0.38,
  0.90
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Core Subsystems
const audio = new AuroraAudio();

// Linear HDR latitude/longitude radiance. Narrow reflections model the ice field,
// the low sun and the luminous underside of the curtains, independent of bloom.
function bakePolarEnvironment(generator, mood) {
  const width=512, height=256, data=new Uint16Array(width*height*4);
  const cyan=new THREE.Color(mood.auroraA), teal=new THREE.Color(mood.auroraB);
  const sky=new THREE.Color(mood.hemiSky), sun=new THREE.Color(mood.sunColor);
  const zenith=new THREE.Color(mood.bg), ground=new THREE.Color(mood.hemiGround);
  const toVector=c=>new THREE.Vector3(c.r,c.g,c.b);
  const skyLight=toVector(sky), sunLight=toVector(sun), aurora=toVector(cyan), ion=toVector(teal);
  const top=toVector(zenith), bottom=toVector(ground), color=new THREE.Vector3();
  const keyDirection=new THREE.Vector3(...mood.sunPos).normalize();
  const half=THREE.DataUtils.toHalfFloat;
  for(let col=0;col<width;col++) {
    const a=((col+0.5)/width-0.5)*Math.PI*2;
    const dx=Math.cos(a), dz=Math.sin(a);
    const hem=0.25+0.10*Math.sin(3*a)+0.05*Math.cos(8*a);
    const folds=0.55+0.45*Math.cos(11*a+2*Math.sin(4*a))**2;
    const thermal=Math.exp(2.6*(dz-1));
    for(let row=0;row<height;row++) {
      const latitude=((row+0.5)/height-0.5)*Math.PI;
      const y=Math.sin(latitude), r=Math.cos(latitude);
      const sunDot=dx*r*keyDirection.x+y*keyDirection.y+dz*r*keyDirection.z;
      const ribbon=Math.exp(-Math.abs(y-hem)*13)*folds;
      const horizon=Math.exp(-((y-0.045)**2)/0.012);
      color.copy(y<0?bottom:top).multiplyScalar(0.65)
        .addScaledVector(skyLight,0.12+0.31*Math.max(0,-y))
        .addScaledVector(aurora,ribbon*mood.auroraInt*1.35)
        .addScaledVector(ion,0.41*Math.exp(-Math.abs(y-hem-0.13)*8)*folds)
        .addScaledVector(sunLight,2.0*Math.max(0,sunDot)**22+6.0*Math.max(0,sunDot)**280);
      color.x+=1.36*horizon*thermal;
      color.y+=0.36*horizon*thermal;
      color.z+=0.06*horizon*thermal;
      const i=4*(row*width+col);
      data[i]=half(color.x); data[i+1]=half(color.y); data[i+2]=half(color.z); data[i+3]=half(1);
    }
  }
  const skyMap=new THREE.DataTexture(data,width,height,THREE.RGBAFormat,THREE.HalfFloatType);
  skyMap.mapping=THREE.EquirectangularReflectionMapping;
  skyMap.colorSpace=THREE.LinearSRGBColorSpace;
  skyMap.needsUpdate=true;
  const envRT=generator.fromEquirectangular(skyMap);
  skyMap.dispose();
  return envRT;
}

const pmrem=new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
const environments=new Map();
for(const [key,mood] of Object.entries(MOODS)) environments.set(key,bakePolarEnvironment(pmrem,mood));
pmrem.dispose();
const world = createPolarWorld(scene, key => {
  const envRT = environments.get(key);
  scene.environment=envRT.texture;
  scene.environmentIntensity=key==='dawn'?0.77:0.94;
});

// Game State
const state = {
  credits: 340,
  score: 0,
  kills: 0,
  coreHp: 20,
  coreMaxHp: 20,
  orbitalCharge: 68, // Starts partially charged for snappy excitement
  selectedBuildType: 'prism',
  selectedTower: null,
  hoveredPadIndex: -1,
  demoMode: false,
  speedMult: 1,
  cameraMode: 0, // 0: 战术沙盘, 1: 冰原低空, 2: 火力特写, 3: 极光环绕 (ALL non-chase!)
  mood: 'aurora',
  gameOver: false,
  shake: 0
};

const CAMERA_MODES = [
  { id: 'tactical', label: '战术沙盘' },
  { id: 'low', label: '冰原低空' },
  { id: 'action', label: '火力特写' },
  { id: 'orbit', label: '极光环绕' }
];

// DOM Refs
const elWave = document.getElementById('wave-val');
const elCredits = document.getElementById('credits-val');
const elScore = document.getElementById('score-val');
const elKills = document.getElementById('kills-val');
const elCoreHp = document.getElementById('core-hp-val');
const elCoreFill = document.getElementById('core-hp-fill');
const elBossWrap = document.getElementById('boss-bar-wrap');
const elBossName = document.getElementById('boss-name');
const elBossFill = document.getElementById('boss-hp-fill');
const elBossText = document.getElementById('boss-hp-text');
const elToastFeed = document.getElementById('toast-feed');
const elWorldCallouts = document.getElementById('world-callouts');
const elOrbitalFlash = document.getElementById('orbital-flash');
const elOrbitalBtn = document.getElementById('btn-orbital');
const elOrbitalFill = document.getElementById('orbital-fill');
const elOrbitalStatus = document.getElementById('orbital-status');
const elWaveBtnSub = document.getElementById('wave-btn-sub');
const elInspector = document.getElementById('tower-inspector');
const elInspBadge = document.getElementById('insp-badge');
const elInspName = document.getElementById('insp-name');
const elInspStats = document.getElementById('insp-stats');
const elBtnUpgrade = document.getElementById('btn-upgrade');
const elInspUpgCost = document.getElementById('insp-upg-cost');
const elInspSellVal = document.getElementById('insp-sell-val');
const elGameOver = document.getElementById('screen-gameover');
const elFinalWave = document.getElementById('final-wave');
const elFinalKills = document.getElementById('final-kills');
const elFinalScore = document.getElementById('final-score');

const btnDemo = document.getElementById('btn-demo');
const btnCamera = document.getElementById('btn-camera');
const btnSpeed = document.getElementById('btn-speed');
const btnBgm = document.getElementById('btn-bgm');
const btnSound = document.getElementById('btn-sound');
const btnNextWave = document.getElementById('btn-next-wave');
const towerBtns = [...document.querySelectorAll('.tower-btn')];
const moodBtns = [...document.querySelectorAll('.mood-btn')];

// Floating 3D-projected callouts
const floatTags = [];
function spawnFloatTag(worldPos, text, cls = 'gold') {
  const el = document.createElement('div');
  el.className = `float-tag ${cls}`;
  el.textContent = text;
  elWorldCallouts.appendChild(el);
  floatTags.push({ el, pos: worldPos.clone(), age: 0, maxAge: 1.05 });
}

const toastTimers=new WeakMap();
function showToast(text,cls='',replaceKey=text) {
  const existing=[...elToastFeed.children].find(node=>node.dataset.key===replaceKey);
  const el=existing || document.createElement('div');
  clearTimeout(toastTimers.get(el));
  el.dataset.key=replaceKey;
  el.className=`toast-pill ${cls}`;
  el.textContent=text;
  el.style.opacity='1';
  el.style.transform='translateY(0)';
  if(!existing) elToastFeed.appendChild(el);
  while(elToastFeed.children.length>3) {
    const oldest=elToastFeed.firstElementChild;
    clearTimeout(toastTimers.get(oldest));
    oldest.remove();
  }
  toastTimers.set(el,setTimeout(()=>{
    el.style.transition='opacity 0.35s ease, transform 0.35s ease';
    el.style.opacity='0';
    el.style.transform='translateY(-6px)';
    toastTimers.set(el,setTimeout(()=>el.remove(),360));
  },2400));
}

// Combat System Initialization
const combat = createCombatSystem(scene, world, audio, {
  onWaveStart(num, hasBoss, manualEarly) {
    if (manualEarly) {
      state.credits += 45;
      showToast(`提前召唤第 ${num} 波 · 奖励 +45 晶核`, 'warm');
    } else if (hasBoss) {
      showToast(`警报！第 ${num} 波「寒渊主宰」六足 BOSS 降临！`, 'alert');
    } else {
      showToast(`WAVE ${String(num).padStart(2, '0')} // 极地空间裂隙开启`);
    }
    syncHud();
  },
  onWaveCleared(num) {
    const bonus = 40 + num * 12;
    state.credits += bonus;
    state.score += num * 350;
    showToast(`第 ${num} 波全歼 · 防线补给 +${bonus} 晶核`, 'warm');
    syncHud();
  },
  onEnemyKilled(enemy) {
    state.credits += enemy.reward;
    state.score += enemy.score;
    state.kills += 1;
    state.orbitalCharge = Math.min(100, state.orbitalCharge + (enemy.isBoss ? 40 : 4.8));
    spawnFloatTag(enemy.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), `+${enemy.reward}`, enemy.isBoss ? 'aurora' : 'gold');
    syncHud();
  },
  onBossUpdate(boss) {
    if (boss) {
      elBossWrap.classList.remove('hidden');
      elBossName.textContent = boss.name;
      const pct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
      elBossFill.style.width = `${pct}%`;
      elBossText.textContent = `${pct}%`;
    } else {
      elBossWrap.classList.add('hidden');
    }
  },
  onCoreHit(dmg) {
    if (state.gameOver) return;
    state.coreHp = Math.max(0, state.coreHp - dmg);
    state.shake = Math.max(state.shake, 0.45);
    spawnFloatTag(world.corePosition.clone().add(new THREE.Vector3(0, 2.2, 0)), `-${dmg} CORE`, 'red');
    if (state.coreHp <= 0) {
      triggerGameOver();
    }
    syncHud();
  },
  onOrbitalImpact() {
    elOrbitalFlash.style.opacity = '0.85';
    setTimeout(() => { elOrbitalFlash.style.opacity = '0'; }, 160);
    showToast('天基轨道光柱轰击命中！', 'warm');
  },
  onCameraShake(amt) {
    state.shake = Math.max(state.shake, amt);
  }
});

function triggerGameOver() {
  state.gameOver = true;
  state.demoMode = false;
  btnDemo.classList.remove('demo-on');
  btnDemo.textContent = 'AI 指挥: 关';
  elFinalWave.textContent = combat.waveNumber;
  elFinalKills.textContent = state.kills;
  elFinalScore.textContent = state.score.toLocaleString();
  elGameOver.classList.remove('hidden');
}

function seedStarterDefenses() {
  // Pre-build 2 iconic starter towers so battle immediately erupts with gold laser + cyan lightning!
  combat.placeTower(world.pads[2], 'prism');
  combat.placeTower(world.pads[7], 'tesla');
}

function restartGame() {
  elGameOver.classList.add('hidden');
  combat.resetAll();
  state.credits = 340;
  state.score = 0;
  state.kills = 0;
  state.coreHp = state.coreMaxHp;
  state.orbitalCharge = 68;
  state.selectedTower = null;
  state.gameOver = false;
  closeInspector();
  seedStarterDefenses();
  combat.startNextWave(false);
  syncHud();
}

function syncHud() {
  elWave.textContent = `WAVE ${String(Math.max(1, combat.waveNumber)).padStart(2, '0')}`;
  elCredits.textContent = Math.floor(state.credits);
  elScore.textContent = String(state.score).padStart(5, '0');
  elKills.textContent = state.kills;

  elCoreHp.textContent = `${state.coreHp} / ${state.coreMaxHp}`;
  const hpPct = (state.coreHp / state.coreMaxHp) * 100;
  elCoreFill.style.width = `${hpPct}%`;
  elCoreFill.classList.toggle('danger', hpPct <= 35);

  const charge = Math.floor(state.orbitalCharge);
  elOrbitalFill.style.width = `${charge}%`;
  elOrbitalBtn.classList.toggle('ready', charge >= 100);
  elOrbitalStatus.textContent = charge >= 100 ? '充能完毕 · 点击轰击!' : `充能中 ${charge}%`;

  elWaveBtnSub.textContent = combat.waveActive ? '提前出波 +45晶核' : `下一波 ${Math.ceil(Math.max(0, combat.interWaveTimer))}s`;

  towerBtns.forEach((btn) => {
    const t = btn.dataset.tower;
    btn.classList.toggle('active', t === state.selectedBuildType);
    btn.classList.toggle('cant-afford', state.credits < TOWER_DEFS[t].cost);
  });

  if (state.selectedTower) {
    updateInspector(state.selectedTower);
  }
}

function updateInspector(tower) {
  const def = TOWER_DEFS[tower.type];
  elInspector.classList.remove('hidden');
  elInspBadge.style.background = `#${def.color.toString(16).padStart(6, '0')}`;
  elInspName.textContent = `${def.name} Lv.${tower.level}`;
  elInspStats.textContent = `射程 ${def.ranges[tower.level - 1].toFixed(1)} · ${def.shortDesc}`;

  if (tower.level >= 3) {
    elBtnUpgrade.disabled = true;
    elBtnUpgrade.querySelector('span').textContent = '已满级 MAX';
    elInspUpgCost.textContent = '巅峰形态';
  } else {
    const cost = def.upgradeCosts[tower.level - 1];
    elBtnUpgrade.disabled = state.credits < cost;
    elBtnUpgrade.querySelector('span').textContent = `升级 Lv.${tower.level + 1}`;
    elInspUpgCost.textContent = `${cost} 晶核`;
  }
  elInspSellVal.textContent = `+${Math.round(tower.totalSpent * 0.75)}`;
  world.showRangePreview(tower.pad.x, tower.pad.z, def.ranges[tower.level - 1], def.color);
}

function closeInspector() {
  state.selectedTower = null;
  elInspector.classList.add('hidden');
  world.hideRangePreview();
}

// Raycasting Interaction (Hover preview & Click to build/inspect)
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const padHitTargets = world.pads.flatMap((p) => p.hitMeshes);
let pointerDownPos = { x: 0, y: 0 };

function updatePointer(ev) {
  pointer.x = (ev.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(ev.clientY / window.innerHeight) * 2 + 1;
}

renderer.domElement.addEventListener('pointermove', (ev) => {
  updatePointer(ev);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(padHitTargets, false);
  if (hits.length > 0) {
    const padIdx = hits[0].object.userData.padIndex;
    state.hoveredPadIndex = padIdx;
    renderer.domElement.style.cursor = 'pointer';
    const pad = world.pads[padIdx];
    if (!state.selectedTower) {
      if (pad.tower) {
        const def = TOWER_DEFS[pad.tower.type];
        world.showRangePreview(pad.x, pad.z, def.ranges[pad.tower.level - 1], def.color);
      } else {
        const def = TOWER_DEFS[state.selectedBuildType];
        world.showRangePreview(pad.x, pad.z, def.ranges[0], def.color);
      }
    }
  } else {
    state.hoveredPadIndex = -1;
    renderer.domElement.style.cursor = 'grab';
    if (!state.selectedTower) world.hideRangePreview();
  }
});

renderer.domElement.addEventListener('pointerdown', (ev) => {
  audio.init();
  pointerDownPos = { x: ev.clientX, y: ev.clientY };
});

renderer.domElement.addEventListener('pointerup', (ev) => {
  if (state.gameOver) return;
  const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
  if (dist > 7) return; // Dragged camera

  updatePointer(ev);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(padHitTargets, false);
  if (hits.length === 0) {
    closeInspector();
    return;
  }

  const pad = world.pads[hits[0].object.userData.padIndex];
  if (pad.tower) {
    state.selectedTower = pad.tower;
    updateInspector(pad.tower);
    return;
  }

  // Build selected tower on empty pad
  const def = TOWER_DEFS[state.selectedBuildType];
  if (state.credits < def.cost) {
    showToast(`晶核不足（需 ${def.cost} 晶核）`, 'alert', 'funds');
    return;
  }
  state.credits -= def.cost;
  const built = combat.placeTower(pad, state.selectedBuildType);
  if (built) {
    closeInspector();
    spawnFloatTag(pad.position.clone().add(new THREE.Vector3(0, 1.8, 0)), `-${def.cost}`, 'cyan');
    syncHud();
  }
});

// UI Controls Wiring
function unlockAudio() {
  audio.init();
}

towerBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    unlockAudio();
    state.selectedBuildType = btn.dataset.tower;
    closeInspector();
    syncHud();
  });
});

moodBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    unlockAudio();
    state.mood = btn.dataset.mood;
    world.setMood(state.mood);
    moodBtns.forEach((b) => b.classList.toggle('active', b === btn));
    showToast(`极地天色切换：${MOODS[state.mood].name}`, '', 'mood');
  });
});

function toggleDemo(force) {
  unlockAudio();
  state.demoMode = typeof force === 'boolean' ? force : !state.demoMode;
  btnDemo.classList.toggle('demo-on', state.demoMode);
  btnDemo.textContent = state.demoMode ? 'AI 指挥: 开' : 'AI 指挥: 关';
  if (state.demoMode) {
    showToast('AI 智能指挥官已接管：自动构筑全系晶塔 & 轨道轰炸！', 'warm');
  }
}
btnDemo.addEventListener('click', () => toggleDemo());

function cycleCamera(nextIdx = null) {
  unlockAudio();
  state.cameraMode = nextIdx !== null ? (nextIdx % CAMERA_MODES.length) : (state.cameraMode + 1) % CAMERA_MODES.length;
  cameraCut=true;
  updateLens();
  const cm = CAMERA_MODES[state.cameraMode];
  btnCamera.textContent = `视角: ${cm.label}`;
  controls.enabled = state.cameraMode === 0;
  if (state.cameraMode === 0) {
    camera.position.set(15.5, 21.5, 25.5);
    controls.target.set(0, 0.5, 0.5);
  }
}
btnCamera.addEventListener('click', () => cycleCamera());

btnSpeed.addEventListener('click', () => {
  unlockAudio();
  state.speedMult = state.speedMult === 1 ? 2 : 1;
  btnSpeed.textContent = `倍速: ${state.speedMult}×`;
  btnSpeed.classList.toggle('active', state.speedMult > 1);
});

btnBgm.addEventListener('click', () => {
  const next = !audio.bgmEnabled;
  audio.setBgmEnabled(next);
  btnBgm.textContent = next ? '音乐: 开' : '音乐: 关';
  btnBgm.classList.toggle('active', next);
});

btnSound.addEventListener('click', () => {
  const next = !audio.sfxEnabled;
  audio.setSfxEnabled(next);
  btnSound.textContent = next ? '音效: 开' : '音效: 关';
  btnSound.classList.toggle('active', next);
});

function fireOrbitalStrike() {
  unlockAudio();
  if (state.gameOver || state.orbitalCharge < 100) return false;
  state.orbitalCharge = 0;
  combat.triggerOrbitalStrike();
  syncHud();
  return true;
}
elOrbitalBtn.addEventListener('click', fireOrbitalStrike);

btnNextWave.addEventListener('click', () => {
  unlockAudio();
  if (state.gameOver) return;
  combat.startNextWave(true);
});

document.getElementById('btn-insp-close').addEventListener('click', closeInspector);

elBtnUpgrade.addEventListener('click', () => {
  unlockAudio();
  if (!state.selectedTower || state.selectedTower.level >= 3) return;
  const cost = TOWER_DEFS[state.selectedTower.type].upgradeCosts[state.selectedTower.level - 1];
  if (state.credits < cost) return;
  state.credits -= cost;
  combat.upgradeTower(state.selectedTower);
  syncHud();
});

document.getElementById('btn-sell').addEventListener('click', () => {
  unlockAudio();
  if (!state.selectedTower) return;
  const refund = combat.sellTower(state.selectedTower);
  state.credits += refund;
  closeInspector();
  syncHud();
});

document.getElementById('btn-restart').addEventListener('click', () => {
  unlockAudio();
  restartGame();
});

// Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === '1') { state.selectedBuildType = 'prism'; closeInspector(); syncHud(); }
  else if (k === '2') { state.selectedBuildType = 'tesla'; closeInspector(); syncHud(); }
  else if (k === '3') { state.selectedBuildType = 'mortar'; closeInspector(); syncHud(); }
  else if (k === '4') { state.selectedBuildType = 'cryo'; closeInspector(); syncHud(); }
  else if (k === 'c') cycleCamera();
  else if (k === 't') toggleDemo();
  else if (k === 'f') btnSpeed.click();
  else if (k === 'b') btnBgm.click();
  else if (k === 'm') btnSound.click();
  else if (k === 'n') btnNextWave.click();
  else if (k === ' ') { e.preventDefault(); fireOrbitalStrike(); }
  else if (k === 'u' && state.selectedTower) elBtnUpgrade.click();
  else if (k === 'x' && state.selectedTower) document.getElementById('btn-sell').click();
  else if (k === 'r' && state.gameOver) restartGame();
});

// AI Commander Auto-Play Blueprint (Priority choke pads with rich 4-tower variety!)
const AI_BUILD_PLAN = [
  { pad: 6, type: 'cryo' },
  { pad: 3, type: 'mortar' },
  { pad: 8, type: 'prism' },
  { pad: 11, type: 'tesla' },
  { pad: 4, type: 'mortar' },
  { pad: 12, type: 'prism' },
  { pad: 1, type: 'cryo' },
  { pad: 0, type: 'tesla' },
  { pad: 10, type: 'mortar' },
  { pad: 9, type: 'prism' },
  { pad: 13, type: 'tesla' },
  { pad: 14, type: 'cryo' },
  { pad: 5, type: 'mortar' },
  { pad: 15, type: 'prism' }
];
let aiTickTimer = 0.5;

function updateAiCommander(dt) {
  if (!state.demoMode || state.gameOver) return;
  aiTickTimer -= dt;
  if (aiTickTimer > 0) return;
  aiTickTimer = 0.65;

  // 1. Fire Orbital Strike as soon as charged and enemies exist!
  if (state.orbitalCharge >= 100 && combat.enemies.length >= 3) {
    fireOrbitalStrike();
    return;
  }

  // 2. Build across choke points first until 8 towers exist, then interleave upgrades
  const nextPlan = AI_BUILD_PLAN.find((p) => !world.pads[p.pad].tower);
  if (nextPlan && (combat.towers.length < 8 || Math.random() < 0.55)) {
    const cost = TOWER_DEFS[nextPlan.type].cost;
    if (state.credits >= cost) {
      state.credits -= cost;
      combat.placeTower(world.pads[nextPlan.pad], nextPlan.type);
      syncHud();
      return;
    }
  }

  // 3. Upgrade existing towers to Lv.2 / Lv.3 for dazzling visual escalation!
  const upgradable = combat.towers
    .filter((t) => t.level < 3)
    .sort((a, b) => a.level - b.level);
  if (upgradable.length > 0) {
    const pick = upgradable[0];
    const cost = TOWER_DEFS[pick.type].upgradeCosts[pick.level - 1];
    if (state.credits >= cost) {
      state.credits -= cost;
      combat.upgradeTower(pick);
      syncHud();
      return;
    }
  }

  // 4. Accelerate wave tempo if few hostiles remain so Boss arrives swiftly
  if (combat.enemies.length <= 2 && combat.waveNumber < 6) {
    combat.startNextWave(true);
  }
}

// Cinematic Non-Chase Camera Controller
const desiredCamPos = new THREE.Vector3();
const desiredLookAt = new THREE.Vector3();
const smoothLookAt = new THREE.Vector3(0, 0.8, 1.0);

let cameraCut=true, nextSectorTime=0;
const sector=new THREE.Vector3();
const candidate=new THREE.Vector3(), bestShot=new THREE.Vector3();

function updateLens() {
  const vertical=[78,57,51,60][state.cameraMode];
  const half=Math.tan(THREE.MathUtils.degToRad(vertical*0.5));
  camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(half*Math.max(1,Math.min(1.58,1.54/camera.aspect))));
  camera.updateProjectionMatrix();
}

// Clearance is evaluated along the whole sightline from the sector to the lens.
// Raising the near end preserves the framing through transitions and tower upgrades.
function clearHeight(eye,look) {
  const dx=eye.x-look.x,dz=eye.z-look.z;
  const len=dx*dx+dz*dz;
  let height=eye.y;
  function clear(x,z,radius,top) {
    if(len<0.001) return;
    const along=((x-look.x)*dx+(z-look.z)*dz)/len;
    const gap=(x-look.x-along*dx)**2+(z-look.z-along*dz)**2;
    if(gap>=radius*radius) return;
    const spread=Math.sqrt((radius*radius-gap)/len);
    if(along+spread<0.12 || along-spread>1) return;
    const near=Math.max(0.12,along-spread);
    height=Math.max(height,look.y+(top-look.y)/near);
  }
  clear(-1,-15.4,3.2,5.55);
  clear(0,14.2,3.0,5.65);
  for(const pad of world.pads) if(pad.tower) clear(pad.x,pad.z,1.15,4.0);
  return height;
}

function updateCamera(dt,elapsed) {
  const mode=state.cameraMode;
  if(mode===0) {
    controls.update();
  } else {
    if(mode===1) {
      // The southwest flank places the south reactor on screen right.
      const sway=1.15*Math.sin(elapsed*0.18);
      desiredCamPos.set(-20.5+sway,8.2+0.20*Math.sin(elapsed*0.21),20+0.65*Math.cos(elapsed*0.18));
      desiredLookAt.set(-1,2.2,-3.5);
    } else if(mode===2) {
      if(cameraCut || elapsed>=nextSectorTime) {
        nextSectorTime=elapsed+1.6;
        sector.copy(combat.getActiveHotspot());
        let best=Infinity;
        for(const [x,z] of [[8.9,8.4],[-8.9,8.4],[11.3,4.2],[-11.3,4.2],[5,11],[-5,11]]) {
          candidate.set(sector.x+x,7.5,Math.max(-5,Math.min(11.9,sector.z+z)));
          candidate.y=clearHeight(candidate,sector);
          const score=candidate.y+0.065*candidate.distanceTo(camera.position);
          if(score<best) { best=score; bestShot.copy(candidate); }
        }
      }
      desiredCamPos.copy(bestShot);
      desiredLookAt.copy(sector);
    } else {
      const a=elapsed*0.22+0.6;
      desiredCamPos.set(Math.cos(a)*32,16.5+2.5*Math.sin(elapsed*0.3),Math.sin(a)*32);
      desiredLookAt.set(0,1.5,0);
    }
    const blend=cameraCut?1:1-Math.exp(-dt*2.7);
    camera.position.lerp(desiredCamPos,blend);
    smoothLookAt.lerp(desiredLookAt,blend);
    if(mode===2) camera.position.y=clearHeight(camera.position,smoothLookAt);
    camera.lookAt(smoothLookAt);
  }
  cameraCut=false;

  // Apply subtle impact camera shake
  if (state.shake > 0.005) {
    camera.position.x += (Math.random() - 0.5) * state.shake;
    camera.position.y += (Math.random() - 0.5) * state.shake * 0.7;
    state.shake = Math.max(0, state.shake - dt * 2.4);
  }
}

// Update screen-projected floating tags
const projVec = new THREE.Vector3();
function updateFloatTags(dt) {
  for (let i = floatTags.length - 1; i >= 0; i--) {
    const f = floatTags[i];
    f.age += dt;
    if (f.age >= f.maxAge) {
      f.el.remove();
      floatTags.splice(i, 1);
      continue;
    }
    f.pos.y += dt * 1.65;
    projVec.copy(f.pos).project(camera);
    if (projVec.z > 1) {
      f.el.style.opacity = '0';
      continue;
    }
    const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
    f.el.style.left = `${sx}px`;
    f.el.style.top = `${sy}px`;
    f.el.style.opacity = String(1 - f.age / f.maxAge);
  }
}

// Resize Handling
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  updateLens();
  renderer.setPixelRatio(pixelRatio());
  composer.setPixelRatio(renderer.getPixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// Expose debug/capture helper without touching gameplay
window.__auroraGame = { camera, state, combat, world, cycleCamera, toggleDemo, fireOrbitalStrike };

updateLens();

// Boot Game Immediately into Live Interactive Polar Bastion!
seedStarterDefenses();
combat.startNextWave(false);
syncHud();

let lastTime = performance.now();
let elapsed = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const simDt = state.gameOver ? rawDt * 0.25 : rawDt * state.speedMult;
  elapsed += rawDt;

  // Passive orbital recharge
  if (!state.gameOver && state.orbitalCharge < 100) {
    state.orbitalCharge = Math.min(100, state.orbitalCharge + simDt * 1.9);
    const charge = Math.floor(state.orbitalCharge);
    elOrbitalFill.style.width = `${charge}%`;
    elOrbitalBtn.classList.toggle('ready', charge >= 100);
    elOrbitalStatus.textContent = charge >= 100 ? '充能完毕 · 点击轰击!' : `充能中 ${charge}%`;
  }

  world.update(
    elapsed,
    rawDt,
    state.coreHp / state.coreMaxHp,
    state.hoveredPadIndex,
    state.selectedTower ? state.selectedTower.pad.index : -1
  );
  combat.update(simDt, elapsed, camera);
  updateAiCommander(simDt);
  updateCamera(rawDt, elapsed);
  world.frameHorizon(camera);
  updateFloatTags(rawDt);

  composer.render();
}

requestAnimationFrame(animate);
