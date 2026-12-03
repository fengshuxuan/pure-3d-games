import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import {
  HEX_RADIUS,
  createHexGrid,
  getNeighbors,
  computeBridgeAngle,
  applyStarterVillage,
  applyRandomVillage,
  computeHarmony
} from './hex.js';
import { IslandBuilder } from './builder.js';
import { CanalMirror } from './reflection.js';
import { WeatherSystem, MOODS } from './weather.js';
import { GuzhengAudio } from './audio.js';

// ============================================================================
// 1. Renderer, Scene, Camera, Post-Processing & Shadows
// ============================================================================
const container = document.getElementById('canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xc9d7cf, 0.0085);

const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.2, 300);
camera.layers.enable(1);
const homeDirection = new THREE.Vector3(13, 17, 33).normalize();
camera.position.copy(homeDirection).multiplyScalar(38);
camera.position.y -= 2.1;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0, -2.1, 0);
controls.minDistance = 10;
controls.maxDistance = 82;
controls.maxPolarAngle = Math.acos((0.35 - controls.target.y) / controls.minDistance);
controls.minPolarAngle = 0.28;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.65;

// Fit the rim, roofline and waterfall feet in the unobscured part of the
// canvas. Retain the user's relative zoom and orbit when the viewport changes.
let homeDistance = 38;
function frameIsland() {
  const w = window.innerWidth, h = window.innerHeight;
  const photo = document.body.classList.contains('photo-mode');
  const dock = document.getElementById('hud-bottom');
  const bottom = photo ? 15 : dock.offsetHeight + parseFloat(getComputedStyle(dock).bottom) + 10;
  const top = photo ? 15 : (w < 650
    ? Math.max(document.getElementById('hud-top-left').getBoundingClientRect().bottom,
      document.getElementById('hud-top-right').getBoundingClientRect().bottom) + 8 : 22);
  camera.setViewOffset(w, h, 0, (bottom-top)/2, w, h);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  const usableY = Math.max(.2, (h-bottom-top)/h) * tan;
  const usableX = .93*w/h*tan;
  const right = new THREE.Vector3().crossVectors(camera.up, homeDirection).normalize();
  const up = new THREE.Vector3().crossVectors(homeDirection, right);
  let distance = 14;
  function fit(x,y,z) {
    const p = new THREE.Vector3(x,y+2.1,z);
    const depth = p.dot(homeDirection);
    distance = Math.max(distance, depth+Math.abs(p.dot(right))/usableX,
      depth+Math.abs(p.dot(up))/usableY);
  }
  for (let i=0;i<48;i++) {
    const a=i*Math.PI/24, x=Math.cos(a), z=Math.sin(a);
    fit(13.4*x,.5,13.4*z); fit(7.6*x,3.5,7.6*z); fit(7.5*x,-7.75,7.5*z);
  }
  fit(-2.56,5.4,0);
  fit(-5.6,-8.35,12.5);
  fit(12.1,-7.4,6.9);
  const zoom = camera.position.distanceTo(controls.target)/homeDistance;
  homeDistance = distance*1.04;
  controls.maxDistance = Math.max(82,homeDistance*2.2);
  camera.position.sub(controls.target).setLength(THREE.MathUtils.clamp(homeDistance*zoom,
    controls.minDistance,controls.maxDistance)).add(controls.target);
  controls.update();
}
frameIsland();

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.28,
  0.42,
  1.02
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ============================================================================
// 2. Lighting Rig
// ============================================================================
const dirLight = new THREE.DirectionalLight(0xfff0d4, 2.3);
dirLight.position.set(15, 12, -20);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.near = 2;
dirLight.shadow.camera.far = 70;
dirLight.shadow.camera.left = -18;
dirLight.shadow.camera.right = 18;
dirLight.shadow.camera.top = 18;
dirLight.shadow.camera.bottom = -18;
dirLight.shadow.bias = -0.0005;
dirLight.shadow.normalBias = 0.022;
scene.add(dirLight);

const hemiLight = new THREE.HemisphereLight(0xaed2d6, 0x4f5a4f, 1.0);
scene.add(hemiLight);

// Warm village lantern fill light (illuminates canals & eaves in rain/sunset/snow)
const villageGlow = new THREE.PointLight(0xff9b42, 0.0, 26, 1.4);
villageGlow.position.set(0, 3.6, 0);
scene.add(villageGlow);

// ============================================================================
// 3. Hex Grid, Island Builder, Weather & Audio
// ============================================================================
const grid = createHexGrid();
applyStarterVillage(grid);

const builder = new IslandBuilder(scene, grid);
const mirror = new CanalMirror(renderer, scene, builder.land.water);
mirror.resize(window.innerWidth, window.innerHeight);
const weather = new WeatherSystem(
  scene,
  { dir: dirLight, hemi: hemiLight, villageGlow },
  bloomPass,
  renderer
);
const audio = new GuzhengAudio();

builder.rebuildAll(false);
weather.setMood('morning', builder);

// Glowing hexagonal hover highlight ring
const hoverGeo = new THREE.RingGeometry(HEX_RADIUS * 0.78, HEX_RADIUS * 0.94, 6);
hoverGeo.rotateX(-Math.PI / 2);
hoverGeo.rotateY(Math.PI / 6);
const hoverMat = new THREE.MeshBasicMaterial({
  color: 0xf4c872,
  transparent: true,
  opacity: 0.85,
  side: THREE.DoubleSide,
  depthWrite: false
});
const hoverRing = new THREE.Mesh(hoverGeo, hoverMat);
hoverRing.position.y = 0.08;
hoverRing.visible = false;
hoverRing.layers.set(1);
builder.islandRoot.add(hoverRing);

// ============================================================================
// 4. UI State, Raycasting & Tactile Build / Erase Interaction
// ============================================================================
let activeTool = 'house';
let hoveredKey = null;

const elHarmony = document.getElementById('harmony-val');
const elTileCount = document.getElementById('tile-count');
const elMoodRank = document.getElementById('mood-rank');
const elToastBox = document.getElementById('toast-box');
const btnExitPhoto = document.getElementById('btn-exit-photo');

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  elToastBox.appendChild(el);
  setTimeout(() => el.remove(), 1820);
}

function updateStatsUI() {
  const { score, builtCount, rank } = computeHarmony(grid);
  elHarmony.textContent = score.toLocaleString();
  elTileCount.textContent = String(builtCount);
  elMoodRank.textContent = rank;
}
updateStatsUI();

function setTool(tool) {
  activeTool = tool;
  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
  hoverMat.color.setHex(tool === 'erase' ? 0xe65344 : 0xf4c872);
}

function refreshAdjacentBridgesAndDocks(cell) {
  for (const { cell: nb } of getNeighbors(grid, cell)) {
    if (nb.type === 'bridge') {
      nb.bridgeAngle = computeBridgeAngle(grid, nb);
      builder.rebuildCell(nb, false);
    } else if (nb.type === 'house') {
      builder.rebuildCell(nb, false);
    }
  }
}

function interactCell(key, isRightClick = false) {
  const cell = grid.get(key);
  if (!cell) return;

  const erasing = isRightClick || activeTool === 'erase';

  if (erasing) {
    if (cell.type === 'water') return;
    if (cell.type === 'house' && cell.level > 1) {
      cell.level -= 1;
      builder.rebuildCell(cell, true);
    } else {
      cell.type = 'water';
      cell.level = 0;
      builder.rebuildCell(cell, false);
    }
    builder.triggerWaterRipple(cell.x, cell.z);
    refreshAdjacentBridgesAndDocks(cell);
    audio.playSplash();
    updateStatsUI();
    return;
  }

  if (activeTool === 'house') {
    if (cell.type === 'house') {
      cell.level = cell.level < 4 ? cell.level + 1 : 1;
    } else {
      cell.type = 'house';
      cell.level = 1;
    }
    builder.rebuildCell(cell, true);
    audio.playPluck(cell.level, false);
  } else if (activeTool === 'bridge') {
    cell.type = 'bridge';
    cell.level = 1;
    cell.bridgeAngle = computeBridgeAngle(grid, cell);
    builder.rebuildCell(cell, true);
    audio.playPluck(2, true);
  } else if (activeTool === 'garden') {
    if (cell.type === 'garden') {
      cell.variant = (cell.variant + 1) % 3; // Cycle willow / red maple!
    } else {
      cell.type = 'garden';
      cell.level = 1;
    }
    builder.rebuildCell(cell, true);
    audio.playPluck(1, false);
  } else if (activeTool === 'lotus') {
    if (cell.type === 'lotus') {
      cell.variant = (cell.variant + 1) % 3; // Toggle moored sampan boat vs pure lotus
    } else {
      cell.type = 'lotus';
      cell.level = 1;
    }
    builder.rebuildCell(cell, true);
    audio.playPluck(3, false);
  }

  builder.triggerWaterRipple(cell.x, cell.z);
  refreshAdjacentBridgesAndDocks(cell);
  updateStatsUI();
}

// Raycaster & Drag-vs-Click Discrimination
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

function updateHover(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(builder.pickMeshes, false);

  if (hits.length > 0) {
    const key = hits[0].object.userData.hexKey;
    const cell = grid.get(key);
    hoveredKey = key;
    hoverRing.position.set(cell.x, cell.type === 'water' ? 0.08 : 0.42, cell.z);
    hoverRing.visible = !document.body.classList.contains('photo-mode');
  } else {
    hoveredKey = null;
    hoverRing.visible = false;
  }
}

renderer.domElement.addEventListener('pointermove', (e) => {
  updateHover(e.clientX, e.clientY);
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (document.body.classList.contains('photo-mode')) return;
  const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  if (dist > 6) return; // User was orbiting/panning the camera
  updateHover(e.clientX, e.clientY);
  if (hoveredKey) {
    interactCell(hoveredKey, e.button === 2);
  }
});

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

// ============================================================================
// 5. Toolbar, Weather & Keyboard Bindings
// ============================================================================
document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => setTool(btn.dataset.tool));
});

document.querySelectorAll('.weather-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const w = btn.dataset.weather;
    document.querySelectorAll('.weather-btn').forEach((b) => b.classList.toggle('active', b === btn));
    weather.setMood(w, builder);
    audio.setRainAmbiance(MOODS[w].rainIntensity);
    audio.playMoodBell();
    showToast(`天色切换 · ${MOODS[w].label}`);
  });
});

const btnOrbit = document.getElementById('btn-orbit');
btnOrbit.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  btnOrbit.classList.toggle('active', controls.autoRotate);
});

document.getElementById('btn-random').addEventListener('click', () => {
  applyRandomVillage(grid);
  builder.rebuildAll(true);
  updateStatsUI();
  audio.playMoodBell();
  showToast('已生成全新江南浮岛');
});

document.getElementById('btn-clear').addEventListener('click', () => {
  for (const cell of grid.values()) {
    cell.type = 'water';
    cell.level = 0;
  }
  builder.rebuildAll(false);
  updateStatsUI();
  audio.playSplash();
  showToast('浮岛已归为静水，点击水面重新营造');
});

const btnBgm = document.getElementById('btn-bgm');
if (btnBgm) {
  btnBgm.addEventListener('click', () => {
    audio.init();
    audio.setBgmEnabled(!audio.bgmEnabled);
    btnBgm.textContent = `音乐: ${audio.bgmEnabled ? '开' : '关'}`;
    btnBgm.classList.toggle('active', audio.bgmEnabled);
  });
}

const btnSound = document.getElementById('btn-sound');
btnSound.addEventListener('click', () => {
  audio.init();
  audio.setEnabled(!audio.enabled);
  btnSound.textContent = `古琴: ${audio.enabled ? '开' : '关'}`;
  btnSound.classList.toggle('active', audio.enabled);
});

function togglePhotoMode() {
  const on = document.body.classList.toggle('photo-mode');
  btnExitPhoto.classList.toggle('hidden', !on);
  if (on) hoverRing.visible = false;
  frameIsland();
}
document.getElementById('btn-photo').addEventListener('click', togglePhotoMode);
btnExitPhoto.addEventListener('click', togglePhotoMode);

window.addEventListener('keydown', (e) => {
  if (e.key === '1') setTool('house');
  else if (e.key === '2') setTool('bridge');
  else if (e.key === '3') setTool('garden');
  else if (e.key === '4') setTool('lotus');
  else if (e.key === '5') setTool('erase');
  else if (e.key === 'h' || e.key === 'H') togglePhotoMode();
  else if (e.key === 'r' || e.key === 'R') {
    controls.autoRotate = !controls.autoRotate;
    btnOrbit.classList.toggle('active', controls.autoRotate);
  } else if (e.key === 'm' || e.key === 'M') {
    audio.init();
    audio.setEnabled(!audio.enabled);
    btnSound.textContent = `古琴: ${audio.enabled ? '开' : '关'}`;
    btnSound.classList.toggle('active', audio.enabled);
  }
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  frameIsland();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  mirror.resize(w, h);
});

// ============================================================================
// 6. Animation Loop
// ============================================================================
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  builder.update(dt, elapsed);
  weather.update(dt, elapsed);

  // Subtle hover ring pulse
  if (hoverRing.visible) {
    const s = 0.96 + Math.sin(elapsed * 5.0) * 0.04;
    hoverRing.scale.set(s, 1, s);
  }

  // Gentle breathing flicker on warm village lantern glow
  const baseGlow = MOODS[weather.currentMood].lanternLightIntensity;
  if (baseGlow > 0) {
    villageGlow.intensity = baseGlow * (1 + Math.sin(elapsed * 2.3) * 0.035);
  }

  controls.update();
  renderer.shadowMap.needsUpdate = builder.shadowDirty;
  mirror.render(camera, elapsed, builder.shadowDirty);
  composer.render();
  builder.shadowDirty = false;
}

animate();
