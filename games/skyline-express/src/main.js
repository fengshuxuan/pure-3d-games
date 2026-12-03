import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { cumulusBanks, livingSky } from './sky-life.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import {
  atmosphere,
  createGhibliSkyMaterial,
  createCloudSeaMaterial,
  createRainbowMaterial
} from './shaders.js';
import { SkyArchipelago } from './islands.js';
import { SkyRailway } from './railway.js';
import { SkyTrainAudio } from './audio.js';

// --- Mood Presets (Studio Ghibli Palettes) ---
const MOODS = {
  sunset: {
    zenith: 0x1e254c,
    mid: 0x8a4a68,
    horizon: 0xff9d5c,
    sunDir: [-0.55, 0.16, -0.82],
    sunColor: 0xffd282,
    sunStrength: 1.25,
    starStrength: 0.0,
    cloudTop: 0xffcfa0,
    cloudMid: 0x9b647d,
    cloudDeep: 0x3b2d55,
    fogColor: 0xc27a72,
    fogDensity: 0.0033,
    keyColor: 0xffb874,
    keyIntensity: 2.35,
    hemiSky: 0xffb892,
    hemiGround: 0x3f3359,
    hemiIntensity: 1.05,
    windowGlow: 1.65,
    rainbowOpacity: 0.24,
    bloomStrength: 0.30,
    bloomThreshold: 0.9,
    exposure: 0.98,
    moteColor: 0xffe29a
  },
  day: {
    zenith: 0x1a6cc4,
    mid: 0x54a8e8,
    horizon: 0xd9f2ff,
    sunDir: [0.42, 0.62, -0.66],
    sunColor: 0xfff8de,
    sunStrength: 1.15,
    starStrength: 0.0,
    cloudTop: 0xfff3d9,
    cloudMid: 0xc6def2,
    cloudDeep: 0x769ec4,
    fogColor: 0xbfe2fa,
    fogDensity: 0.0024,
    keyColor: 0xfff4d6,
    keyIntensity: 2.65,
    hemiSky: 0xbce6ff,
    hemiGround: 0x5c7c98,
    hemiIntensity: 1.25,
    windowGlow: 0.35,
    rainbowOpacity: 0.34,
    bloomStrength: 0.24,
    bloomThreshold: 0.96,
    exposure: 0.94,
    moteColor: 0xfffce0
  },
  dawn: {
    zenith: 0x3f4c84,
    mid: 0xd48aa6,
    horizon: 0xffcfb4,
    sunDir: [0.62, 0.2, -0.76],
    sunColor: 0xffe1c2,
    sunStrength: 1.15,
    starStrength: 0.12,
    cloudTop: 0xffe4df,
    cloudMid: 0xc893ae,
    cloudDeep: 0x584d7a,
    fogColor: 0xe3b1b8,
    fogDensity: 0.0031,
    keyColor: 0xffd2b8,
    keyIntensity: 2.25,
    hemiSky: 0xffd7e0,
    hemiGround: 0x564c76,
    hemiIntensity: 1.15,
    windowGlow: 0.95,
    rainbowOpacity: 0.28,
    bloomStrength: 0.34,
    bloomThreshold: 0.92,
    exposure: 1.0,
    moteColor: 0xffd4e4
  },
  night: {
    zenith: 0x060a1c,
    mid: 0x132046,
    horizon: 0x2a4576,
    sunDir: [-0.4, 0.42, -0.82],
    sunColor: 0xc6deff,
    sunStrength: 0.72,
    starStrength: 1.0,
    cloudTop: 0x526fa0,
    cloudMid: 0x263960,
    cloudDeep: 0x0d152c,
    fogColor: 0x18284e,
    fogDensity: 0.0036,
    keyColor: 0x9ac0ff,
    keyIntensity: 1.25,
    hemiSky: 0x5c82c4,
    hemiGround: 0x121830,
    hemiIntensity: 0.72,
    windowGlow: 2.35,
    rainbowOpacity: 0.0,
    bloomStrength: 0.36,
    bloomThreshold: 0.89,
    exposure: 1.08,
    moteColor: 0xffe08a
  }
};

// --- Helpers ---
function createSoftGlowSpriteTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,244,210,0.65)');
  g.addColorStop(1.0, 'rgba(255,220,160,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function createRainbowArcGeometry(innerR = 46, outerR = 54, segs = 64) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const angle = u * Math.PI;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    positions.push(ca * innerR, sa * innerR, 0);
    uvs.push(u, 0);
    positions.push(ca * outerR, sa * outerR, 0);
    uvs.push(u, 1);
    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// --- Core Scene Setup ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(MOODS.sunset.fogColor, MOODS.sunset.fogDensity);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.25, 850);
camera.position.set(0, 32, 68);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = MOODS.sunset.exposure;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  MOODS.sunset.bloomStrength,
  0.55,
  MOODS.sunset.bloomThreshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.target.set(0, 2.2, -3.5);
controls.minDistance = 13;
controls.maxDistance = 148;
controls.maxPolarAngle = Math.PI * 0.485;
controls.minPolarAngle = 0.16;

// --- Lights ---
const hemiLight = new THREE.HemisphereLight(MOODS.sunset.hemiSky, MOODS.sunset.hemiGround, MOODS.sunset.hemiIntensity);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(MOODS.sunset.keyColor, MOODS.sunset.keyIntensity);
sunLight.position.set(-54, 38, -72);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 6;
sunLight.shadow.camera.far = 230;
const dShadow = 68;
sunLight.shadow.camera.left = -dShadow;
sunLight.shadow.camera.right = dShadow;
sunLight.shadow.camera.top = dShadow;
sunLight.shadow.camera.bottom = -dShadow;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

const fillLight = new THREE.DirectionalLight(0x88b4ff, 0.55);
fillLight.position.set(42, 18, 48);
scene.add(fillLight);

// --- Sky Dome, Cloud Sea, Rainbow & Drifting Motes ---
const skyMat = createGhibliSkyMaterial();
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 24), skyMat);
scene.add(skyDome);

const cloudSeaMat = createCloudSeaMaterial();
const cloudSeaGeo = new THREE.PlaneGeometry(680, 680, 96, 96);
cloudSeaGeo.rotateX(-Math.PI / 2);
const cloudSea = new THREE.Mesh(cloudSeaGeo, cloudSeaMat);
cloudSea.position.y = -18.5;
scene.add(cloudSea);

cloudSea.renderOrder = -5;
const veil = new THREE.Mesh(cloudSeaGeo, createCloudSeaMaterial(true));
veil.position.y = -15.0;
veil.renderOrder = -4;
scene.add(veil);

const cloudPuffs = cumulusBanks();
scene.add(cloudPuffs);
const animateSkyLife = livingSky(scene);

const rainbowMat = createRainbowMaterial();
const rainbowMesh = new THREE.Mesh(createRainbowArcGeometry(68, 80, 64), rainbowMat);
rainbowMesh.position.set(10, -18, -96);
rainbowMesh.rotation.y = -0.18;
rainbowMesh.renderOrder = -6;
scene.add(rainbowMesh);

// Drifting golden sky motes / fireflies
const MOTE_COUNT = 120;
const motePositions = new Float32Array(MOTE_COUNT * 3);
const moteBase = [];
for (let i = 0; i < MOTE_COUNT; i++) {
  const x = (Math.random() - 0.5) * 118;
  const y = -6 + Math.random() * 28;
  const z = (Math.random() - 0.5) * 105;
  motePositions[i * 3] = x;
  motePositions[i * 3 + 1] = y;
  motePositions[i * 3 + 2] = z;
  moteBase.push({ x, y, z, phase: Math.random() * Math.PI * 2, spd: 0.4 + Math.random() * 0.6 });
}
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
const moteMat = new THREE.PointsMaterial({
  size: 0.28,
  map: createSoftGlowSpriteTex(),
  color: MOODS.sunset.moteColor,
  transparent: true,
  opacity: 0.78,
  depthWrite: false,
  blending: THREE.AdditiveBlending
});
const motes = new THREE.Points(moteGeo, moteMat);
scene.add(motes);

// --- PMREM Sky Environment for metallic brass & domes ---
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), skyMat));
function refreshEnvironment() {
  const nextRT = pmrem.fromScene(envScene, 0.04);
  if (envRT) envRT.dispose();
  envRT = nextRT;
  scene.environment = envRT.texture;
}

// --- Archipelago, Railway & Audio Systems ---
const archipelago = new SkyArchipelago(scene);
const railway = new SkyRailway(scene, archipelago);
const audio = new SkyTrainAudio();

// Pre-build a welcoming starter sky-rail triangle & dispatch the first steam train!
railway.addTrack(0, 1);
railway.addTrack(0, 2);
railway.addTrack(1, 2);
railway.dispatchTrain();

// --- Game State ---
const state = {
  mood: 'sunset',
  mode: 'build', // 'build' | 'remove'
  camMode: 'overview', // 'overview' | 'follow' | 'cab'
  selectedId: null,
  hoveredId: null,
  prosperity: 120,
  deliveries: 0,
  photoMode: false,
  audioUnlocked: false
};

// --- DOM References ---
const elProsperity = document.getElementById('prosperity-val');
const elConnected = document.getElementById('connected-val');
const elTrains = document.getElementById('trains-val');
const elDeliveries = document.getElementById('deliveries-val');
const elTrainSub = document.getElementById('train-btn-sub');
const elStatusTip = document.getElementById('status-tip');
const elToastFeed = document.getElementById('toast-feed');
const elLabels = document.getElementById('island-labels');

const btnBuild = document.getElementById('tool-build');
const btnRemove = document.getElementById('tool-remove');
const btnAddTrain = document.getElementById('btn-add-train');
const btnAutoNet = document.getElementById('btn-auto-net');
const btnCam = document.getElementById('btn-cam');
const btnWhistle = document.getElementById('btn-whistle');
const btnBgm = document.getElementById('btn-bgm');
const btnSound = document.getElementById('btn-sound');
const btnPhoto = document.getElementById('btn-photo');
const btnExitPhoto = document.getElementById('btn-exit-photo');
const moodBtns = [...document.querySelectorAll('.mood-btn')];

// Create projected DOM tags for all 8 islands
const islandLabelEls = archipelago.islands.map((isl) => {
  const tag = document.createElement('div');
  tag.className = 'island-tag';
  tag.innerHTML = `<span>${isl.name}</span><span class="cargo-pill">${isl.cargo}</span>`;
  elLabels.appendChild(tag);
  return tag;
});

function showToast(msg) {
  const div = document.createElement('div');
  div.className = 'toast';
  div.textContent = msg;
  elToastFeed.appendChild(div);
  setTimeout(() => div.remove(), 2100);
}

function unlockAudio() {
  if (!state.audioUnlocked) {
    state.audioUnlocked = true;
    audio.init();
  }
}

function updateHUD() {
  elProsperity.textContent = String(state.prosperity);
  elConnected.textContent = `${railway.getConnectedIslandCount()} / ${archipelago.islands.length}`;
  elTrains.textContent = `${railway.trains.length} 列`;
  elDeliveries.textContent = String(state.deliveries);
  elTrainSub.textContent = railway.trains.length >= 5
    ? '已达 5/5 列上限 · 满编运行'
    : `当前 ${railway.trains.length}/5 列 · 免费增派`;
}

function setMode(mode) {
  state.mode = mode;
  state.selectedId = null;
  railway.showPreview(null, null);
  archipelago.setHighlight(null, state.hoveredId);
  btnBuild.classList.toggle('active', mode === 'build');
  btnRemove.classList.toggle('active', mode === 'remove');
  elStatusTip.innerHTML = mode === 'build'
    ? '点击任意浮空岛作为起点，再点另一座岛铺设空中铁桥 · 按 <code>C</code> 切跟车/车头视角 · <code>Space</code> 鸣笛'
    : '拆除模式：依次点击两座已连通的浮空岛，拆除它们之间的空中铁桥';
}

function setMood(moodKey) {
  const m = MOODS[moodKey];
  if (!m) return;
  state.mood = moodKey;

  skyMat.uniforms.uZenith.value.setHex(m.zenith);
  skyMat.uniforms.uMid.value.setHex(m.mid);
  skyMat.uniforms.uHorizon.value.setHex(m.horizon);
  skyMat.uniforms.uSunDir.value.set(...m.sunDir).normalize();
  skyMat.uniforms.uSunColor.value.setHex(m.sunColor);
  skyMat.uniforms.uSunStrength.value = m.sunStrength;
  skyMat.uniforms.uStarStrength.value = m.starStrength;

  cloudSeaMat.uniforms.uCloudTop.value.setHex(m.cloudTop);
  cloudSeaMat.uniforms.uCloudMid.value.setHex(m.cloudMid);
  cloudSeaMat.uniforms.uCloudDeep.value.setHex(m.cloudDeep);
  cloudSeaMat.uniforms.uHorizonCol.value.setHex(m.horizon);
  atmosphere.uSunDir.value.copy(skyMat.uniforms.uSunDir.value);
  atmosphere.uSunColor.value.setHex(m.sunColor);

  rainbowMat.uniforms.uOpacity.value = m.rainbowOpacity;

  scene.fog.color.setHex(m.fogColor);
  scene.fog.density = m.fogDensity;

  sunLight.color.setHex(m.keyColor);
  sunLight.intensity = m.keyIntensity;
  sunLight.position.set(m.sunDir[0] * 98, Math.max(22, m.sunDir[1] * 98), m.sunDir[2] * 98);

  hemiLight.color.setHex(m.hemiSky);
  hemiLight.groundColor.setHex(m.hemiGround);
  hemiLight.intensity = m.hemiIntensity;

  archipelago.setWindowGlow(m.windowGlow);
  railway.setWindowGlow(m.windowGlow);
  railway.setMood(moodKey);
  moteMat.color.setHex(m.moteColor);

  bloomPass.strength = m.bloomStrength;
  bloomPass.threshold = m.bloomThreshold;

  refreshEnvironment();

  for (const b of moodBtns) {
    b.classList.toggle('active', b.dataset.mood === moodKey);
  }
}

function cycleCameraMode() {
  const order = ['overview', 'follow', 'cab'];
  const next = order[(order.indexOf(state.camMode) + 1) % order.length];
  state.camMode = next;

  const labels = {
    overview: '视角: 全景',
    follow: '视角: 跟车',
    cab: '视角: 车头'
  };
  btnCam.textContent = labels[next];
  btnCam.classList.toggle('active', next !== 'overview');
  controls.enabled = next === 'overview';

  if (next === 'overview') {
    camera.position.set(0, 32, 68);
    controls.target.set(0, 2.2, -3.5);
    controls.update();
    showToast('已切换至全景总览视角');
  } else if (next === 'follow') {
    showToast('正在跟随 1 号蒸汽列车巡航云海');
  } else {
    showToast('已进入车头司乘第一人称视角！');
  }
}

function togglePhotoMode(force) {
  state.photoMode = typeof force === 'boolean' ? force : !state.photoMode;
  document.body.classList.toggle('photo-mode', state.photoMode);
  btnExitPhoto.classList.toggle('hidden', !state.photoMode);
}

// --- Raycasting & Island Weaving Interaction ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

function pickIsland(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(archipelago.pickMeshes, false);
  return hits.length > 0 ? hits[0].object.userData.islandId : null;
}

renderer.domElement.addEventListener('pointermove', (e) => {
  if (state.camMode !== 'overview') return;
  const hitId = pickIsland(e.clientX, e.clientY);
  if (hitId !== state.hoveredId) {
    state.hoveredId = hitId;
    archipelago.setHighlight(state.selectedId, state.hoveredId);
    if (state.selectedId !== null && state.hoveredId !== null && state.hoveredId !== state.selectedId) {
      railway.showPreview(state.selectedId, state.hoveredId);
    } else {
      railway.showPreview(null, null);
    }
  }
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  unlockAudio();
  downPos = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (e.button !== 0 || state.camMode !== 'overview') return;
  const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  if (dist > 6) return; // User orbited the camera

  const hitId = pickIsland(e.clientX, e.clientY);
  if (hitId === null) {
    state.selectedId = null;
    railway.showPreview(null, null);
    archipelago.setHighlight(null, state.hoveredId);
    return;
  }

  if (state.selectedId === null) {
    state.selectedId = hitId;
    archipelago.setHighlight(state.selectedId, state.hoveredId);
    const isl = archipelago.getIsland(hitId);
    elStatusTip.innerHTML = state.mode === 'build'
      ? `已选中起点【${isl.name}】，请点击另一座浮空岛架设空中铁桥`
      : `拆除起点【${isl.name}】，请点击另一座已连通的浮空岛拆除铁桥`;
    return;
  }

  if (state.selectedId === hitId) {
    state.selectedId = null;
    railway.showPreview(null, null);
    archipelago.setHighlight(null, state.hoveredId);
    return;
  }

  const islA = archipelago.getIsland(state.selectedId);
  const islB = archipelago.getIsland(hitId);

  if (state.mode === 'build') {
    if (railway.addTrack(state.selectedId, hitId)) {
      state.prosperity += 40;
      audio.playBuildChord();
      showToast(`已架设云端铁桥：${islA.name} ↔ ${islB.name} (+40 繁荣)`);
      if (railway.trains.length === 0) railway.dispatchTrain();
      updateHUD();
    } else {
      showToast(`${islA.name} 与 ${islB.name} 之间已铺设铁桥`);
    }
  } else {
    if (railway.removeTrack(state.selectedId, hitId)) {
      showToast(`已拆除铁桥：${islA.name} ↔ ${islB.name}`);
      updateHUD();
    } else {
      showToast(`这两座岛之间没有铁桥可拆除`);
    }
  }

  state.selectedId = null;
  railway.showPreview(null, null);
  archipelago.setHighlight(null, state.hoveredId);
});

// --- UI Button Listeners ---
btnBuild.addEventListener('click', () => {
  unlockAudio();
  setMode('build');
});

btnRemove.addEventListener('click', () => {
  unlockAudio();
  setMode('remove');
});

btnAddTrain.addEventListener('click', () => {
  unlockAudio();
  if (railway.tracks.size === 0) {
    showToast('请先在两座浮空岛之间铺设云轨！');
    return;
  }
  if (railway.dispatchTrain()) {
    state.prosperity += 30;
    audio.playWhistle();
    showToast(`🚂 第 ${railway.trains.length} 列天空蒸汽列车发车！`);
    updateHUD();
  } else {
    showToast('已达到 5 列蒸汽列车运行上限');
  }
});

btnAutoNet.addEventListener('click', () => {
  unlockAudio();
  const scenicEdges = [
    [0, 1], [1, 5], [5, 2], [2, 7],
    [7, 4], [4, 0], [0, 3], [3, 6],
    [6, 1], [0, 2], [3, 4]
  ];
  let added = 0;
  for (const [a, b] of scenicEdges) {
    if (railway.addTrack(a, b)) added++;
  }
  while (railway.trains.length < 3) {
    railway.dispatchTrain();
  }
  state.prosperity += added * 35;
  audio.playWhistle();
  audio.playBuildChord();
  showToast(added > 0
    ? `✦ 梦幻云端大环线全岛贯通！新增 ${added} 座跨云铁桥`
    : '✦ 云端大环线已全岛贯通，3 列蒸汽列车全线运行中');
  updateHUD();
});

btnCam.addEventListener('click', () => {
  unlockAudio();
  cycleCameraMode();
});

btnWhistle.addEventListener('click', () => {
  unlockAudio();
  audio.playWhistle();
  showToast('🚂 呜——！蒸汽汽笛响彻云海');
});

btnBgm.addEventListener('click', () => {
  unlockAudio();
  const next = !audio.bgmEnabled;
  audio.setBgmEnabled(next);
  btnBgm.textContent = next ? '音乐: 开' : '音乐: 关';
  btnBgm.classList.toggle('active', next);
});

btnSound.addEventListener('click', () => {
  unlockAudio();
  const next = !audio.enabled;
  audio.setEnabled(next);
  btnSound.textContent = next ? '音效: 开' : '音效: 关';
  btnSound.classList.toggle('active', next);
});

btnPhoto.addEventListener('click', () => togglePhotoMode(true));
btnExitPhoto.addEventListener('click', () => togglePhotoMode(false));

for (const b of moodBtns) {
  b.addEventListener('click', () => {
    unlockAudio();
    setMood(b.dataset.mood);
  });
}

window.addEventListener('keydown', (e) => {
  unlockAudio();
  if (e.code === 'Space') {
    e.preventDefault();
    audio.playWhistle();
    showToast('🚂 呜——！蒸汽汽笛响彻云海');
  } else if (e.key === 'c' || e.key === 'C') {
    cycleCameraMode();
  } else if (e.key === 'h' || e.key === 'H') {
    togglePhotoMode();
  } else if (e.key === 'b' || e.key === 'B') {
    btnBgm.click();
  } else if (e.key === 'm' || e.key === 'M') {
    btnSound.click();
  } else if (e.key === '1') {
    setMode('build');
  } else if (e.key === '2') {
    setMode('remove');
  }
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
});

// Initialize default mood & HUD
setMood('sunset');
updateHUD();

// --- Main Animation Loop ---
const clock = new THREE.Clock();
const camDesiredPos = new THREE.Vector3();
const camDesiredLook = new THREE.Vector3();
const smoothLook = new THREE.Vector3(0, 2.2, -3.5);
const projVec = new THREE.Vector3();
const labelHeights = [11.2, 8.8, 7.8, 9.8, 7.2, 7.6, 6.2, 10.6];

function updateIslandLabels() {
  if (state.photoMode || state.camMode === 'cab') {
    elLabels.style.display = 'none';
    return;
  }
  elLabels.style.display = '';
  const w = window.innerWidth;
  const h = window.innerHeight;

  for (let i = 0; i < archipelago.islands.length; i++) {
    const isl = archipelago.islands[i];
    const tag = islandLabelEls[i];
    projVec.copy(isl.labelPos);
    projVec.y += labelHeights[isl.id];
    projVec.project(camera);

    const visible = projVec.z > -1 && projVec.z < 1 && Math.abs(projVec.x) < 0.96 && Math.abs(projVec.y) < 0.92;
    if (!visible) {
      tag.style.display = 'none';
      continue;
    }
    tag.style.display = 'inline-flex';
    const sx = (projVec.x * 0.5 + 0.5) * w;
    const sy = (-projVec.y * 0.5 + 0.5) * h;
    tag.style.left = `${sx.toFixed(1)}px`;
    tag.style.top = `${sy.toFixed(1)}px`;
    tag.classList.toggle('selected', isl.id === state.selectedId);
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  skyMat.uniforms.uTime.value = t;
  cloudSeaMat.uniforms.uTime.value = t;
  cloudPuffs.rotation.y = t * 0.0022;
  renderer.toneMappingExposure = THREE.MathUtils.damp(renderer.toneMappingExposure, MOODS[state.mood].exposure, 3, dt);
  animateSkyLife(t);

  // Drift golden sky motes
  const posAttr = moteGeo.getAttribute('position');
  for (let i = 0; i < MOTE_COUNT; i++) {
    const b = moteBase[i];
    posAttr.setXYZ(
      i,
      b.x + Math.sin(t * b.spd + b.phase) * 1.4,
      b.y + Math.cos(t * b.spd * 0.7 + b.phase) * 0.9,
      b.z + Math.cos(t * b.spd * 0.6 + b.phase) * 1.2
    );
  }
  posAttr.needsUpdate = true;

  archipelago.update(dt, t);

  railway.update(dt, (arrivedIslandId) => {
    state.deliveries += 1;
    state.prosperity += 12;
    updateHUD();
    if (state.deliveries % 3 === 1) {
      audio.playDeliveryChime();
    }
    const isl = archipelago.getIsland(arrivedIslandId);
    if (state.deliveries <= 4 || state.deliveries % 4 === 0) {
      showToast(`📦 列车抵达【${isl.name}】，送达${isl.cargo} (+12 繁荣)`);
    }
  });

  audio.playSoftChug(dt, railway.trains.length);

  // Camera follow / cab modes
  if (state.camMode !== 'overview' && railway.trains.length > 0) {
    const lead = railway.trains[0];
    const fwd = lead.headForward;
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    if (state.camMode === 'follow') {
      camDesiredPos.copy(lead.headPos)
        .addScaledVector(fwd, -9.2)
        .addScaledVector(right, 3.8)
        .add(new THREE.Vector3(0, 5.0, 0));
      camDesiredLook.copy(lead.headPos).addScaledVector(fwd, 5.5).add(new THREE.Vector3(0, 1.0, 0));
      camera.position.lerp(camDesiredPos, 1 - Math.exp(-4.5 * dt));
      smoothLook.lerp(camDesiredLook, 1 - Math.exp(-6.0 * dt));
      camera.lookAt(smoothLook);
    } else if (state.camMode === 'cab') {
      // Mount camera cleanly ahead of the cowcatcher/smokestack with zero lag so the black boiler never clips the lens on island turns!
      camDesiredPos.copy(lead.headPos)
        .addScaledVector(fwd, 2.05)
        .add(new THREE.Vector3(0, 1.65, 0));
      camDesiredLook.copy(lead.headPos)
        .addScaledVector(fwd, 15.0)
        .add(new THREE.Vector3(0, 1.15, 0));
      camera.position.copy(camDesiredPos);
      smoothLook.lerp(camDesiredLook, 1 - Math.exp(-10.0 * dt));
      camera.lookAt(smoothLook);
    }
  } else {
    controls.update();
  }

  updateIslandLabels();
  composer.render();
}

animate();
