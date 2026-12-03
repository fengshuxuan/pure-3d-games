import * as THREE from 'three';
import { Miniature, TAU, paint as p, surface, seeded, lantern } from './miniature.js';
import { lightShaft, createCrystalMaterial } from './shaders.js';

const horizontal = [Math.PI / 2, 0, 0];
const crystal = createCrystalMaterial();

// Upper Citadel Acropolis sits at local (0, 1.24, -0.92) in normalized 6.4-radius coords!
const UPPER_Y = 1.24;
const MID_Y = 0.28;

function rotPt(x, z, dx, dz, rotY) {
  const c = Math.cos(rotY),
    s = Math.sin(rotY);
  return [x + dx * c + dz * s, z - dx * s + dz * c];
}

// Multi-story Ghibli / European half-timbered townhouse with stone foundation, dormers & chimney
function townhouse(m, x, z, y, scale, roof = p.roof, wall = p.cream, rotY = 0, floors = 1) {
  const s = scale;
  const h = (floors === 2 ? 1.82 : 1.15) * s;
  const w = 1.42 * s,
    d = 1.14 * s;
  const R = [0, rotY, 0];

  // Stone foundation plinth
  m.box(x, y + 0.14 * s, z, w + 0.12 * s, 0.28 * s, d + 0.12 * s, p.shadow, 'matte', R);
  // Main plaster walls
  m.box(x, y + 0.24 * s + h * 0.5, z, w, h, d, wall, 'matte', R);

  // Corner timber pilasters & horizontal cross-beams
  for (const fx of [-0.48, 0.48]) {
    for (const fz of [-0.48, 0.48]) {
      const [px, pz] = rotPt(x, z, fx * w, fz * d, rotY);
      m.box(px, y + 0.24 * s + h * 0.5, pz, 0.09 * s, h, 0.09 * s, p.beam, 'matte', R);
    }
  }
  if (floors === 2) {
    m.box(x, y + 0.24 * s + h * 0.5, z, w + 0.08 * s, 0.09 * s, d + 0.08 * s, p.beam, 'matte', R);
  }

  // Steep pitched gable roof
  const g = surface(
    [-1, 0, -1, 1, 0, -1, 0, 0.92, -1, -1, 0, 1, 1, 0, 1, 0, 0.92, 1],
    [0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 2, 5, 4, 2, 4, 1, 0, 1, 4, 0, 4, 3]
  ).toNonIndexed();
  g.computeVertexNormals();
  m.piece(g, [x, y + 0.24 * s + h, z], [w * 0.62, 0.94 * s, d * 0.63], roof, 'matte', R);

  // Warm glowing mullioned windows on front & back facades
  const levels = floors === 2 ? [0.58, 1.32] : [0.68];
  for (const ly of levels) {
    for (const dx of [-0.33, 0.33]) {
      for (const side of [-1, 1]) {
        const [wx, wz] = rotPt(x, z, dx * s, side * (d * 0.505), rotY);
        m.box(wx, y + ly * s, wz, 0.28 * s, 0.36 * s, 0.05 * s, p.glass, 'light', R);
        const [mx, mz] = rotPt(x, z, dx * s, side * (d * 0.535), rotY);
        m.box(mx, y + ly * s, mz, 0.03 * s, 0.38 * s, 0.03 * s, p.wood, 'matte', R);
      }
    }
  }

  // Stone chimney & cap
  const [cx, cz] = rotPt(x, z, 0.38 * s, -0.26 * s, rotY);
  m.box(cx, y + 0.24 * s + h + 0.52 * s, cz, 0.22 * s, 0.85 * s, 0.24 * s, p.shadow, 'matte', R);
  m.box(cx, y + 0.24 * s + h + 0.96 * s, cz, 0.3 * s, 0.1 * s, 0.32 * s, p.stone, 'matte', R);
}

function marketStall(m, x, z, y, rotY = 0, stripeA = p.roof, stripeB = p.cream) {
  const R = [0, rotY, 0];
  m.box(x, y + 0.22, z, 1.15, 0.44, 0.64, p.wood, 'matte', R);
  for (const dx of [-0.52, 0.52]) {
    for (const dz of [-0.26, 0.26]) {
      const [px, pz] = rotPt(x, z, dx, dz, rotY);
      m.box(px, y + 0.62, pz, 0.06, 0.95, 0.06, p.beam, 'matte', R);
    }
  }
  // Striped fabric awning
  for (let i = 0; i < 5; i++) {
    const dx = -0.44 + i * 0.22;
    const [ax, az] = rotPt(x, z, dx, 0, rotY);
    m.box(ax, y + 1.12, az, 0.22, 0.06, 0.78, i % 2 ? stripeB : stripeA, 'matte', [0.22, rotY, 0]);
  }
}

function fountain(m, x, z, y) {
  m.cylinder(x, y + 0.16, z, 0.78, 0.84, 0.32, p.stone, 'matte', 16);
  m.cylinder(x, y + 0.28, z, 0.66, 0.66, 0.1, 0x5ccfd6, 'glass', 16);
  m.cylinder(x, y + 0.52, z, 0.14, 0.22, 0.58, p.cream, 'matte', 10);
  m.cylinder(x, y + 0.82, z, 0.38, 0.18, 0.14, p.stone, 'matte', 12);
  m.oval(x, y + 0.98, z, 0.16, 0.22, 0.16, 0x9ef7ff, 'glass');
}

function leafyTree(m, x, z, y, size, blossom, seed) {
  const rand = seeded(seed);
  m.rod([x, y, z], [x + 0.06, y + 1.48 * size, z], 0.115 * size, p.wood);
  for (let i = 0; i < 9; i++) {
    const a = (TAU * i) / 8,
      r = (i === 8 ? 0 : 0.48 + rand() * 0.2) * size;
    const X = x + Math.cos(a) * r,
      Z = z + Math.sin(a) * r;
    const Y = y + (i === 8 ? 2.24 : 1.54 + rand() * 0.44) * size;
    if (i % 2 === 0) m.rod([x, y + 0.75 * size, z], [X, Y, Z], 0.062 * size, p.wood);
    const color = blossom ? [0xda819b, 0xf2acb7, 0xffc7c0, 0xe995af][i % 4] : [p.pine, 0x54835a, 0x759958][i % 3];
    m.oval(X, Y, Z, (0.44 + rand() * 0.18) * size, 0.46 * size, 0.5 * size, color);
    if (blossom)
      m.oval(X + 0.12 * size, Y + 0.26 * size, Z + 0.08 * size, 0.32 * size, 0.22 * size, 0.3 * size, 0xffccd2);
  }
}

function cypress(m, x, z, y, h = 1.8) {
  m.rod([x, y, z], [x, y + h * 0.45, z], 0.08, p.wood);
  m.oval(x, y + h * 0.65, z, 0.32, h * 0.58, 0.32, 0x2f6849);
  m.oval(x, y + h * 1.05, z, 0.19, h * 0.34, 0.19, 0x427c54);
}

function flagpole(m, x, z, y, h = 1.9, color = p.roof) {
  m.rod([x, y, z], [x, y + h, z], 0.032, p.brass, 'metal');
  m.oval(x, y + h + 0.05, z, 0.065, 0.065, 0.065, p.brass, 'metal');
  m.box(x + 0.28, y + h - 0.16, z, 0.52, 0.24, 0.03, color, 'matte', [0, 0.15, -0.05]);
}

function parapet(m, r, y, count, cx = 0, cz = 0) {
  m.ring(cx, y + 0.35, cz, r, 0.038, p.brass, 'metal', horizontal);
  for (let i = 0; i < count; i++) {
    const a = (TAU * i) / count,
      x = cx + Math.cos(a) * r,
      z = cz + Math.sin(a) * r;
    if (i % 4 === 0) {
      m.cylinder(x, y + 0.14, z, 0.076, 0.096, 0.28, p.stone, 'matte', 8);
      m.cylinder(x, y + 0.3, z, 0.098, 0.086, 0.08, p.cream, 'matte', 8);
    } else {
      m.cylinder(x, y + 0.16, z, 0.04, 0.052, 0.38, p.iron, 'metal', 6);
    }
  }
}

// =========================================================================
// 1. 星海灯塔总站 — Grand Imperial Sky-Port Capital
// =========================================================================
function lighthouse(m, root, animate) {
  const cz = -0.92;
  // Grand Lighthouse rising from the raised Stone Acropolis
  m.cylinder(0, UPPER_Y + 0.25, cz, 1.24, 1.38, 0.5, p.shadow, 'matte', 24);
  m.cylinder(0, UPPER_Y + 3.0, cz, 0.66, 1.18, 5.4, p.cream, 'matte', 24);
  for (const [y, r, h] of [
    [UPPER_Y + 1.65, 1.07, 0.88],
    [UPPER_Y + 3.65, 0.88, 0.82]
  ])
    m.cylinder(0, y, cz, r - 0.04, r + 0.04, h, p.roof, 'matte', 24);
  for (let i = 0; i < 8; i++) {
    const a = 0.4 + i * 0.85,
      y = UPPER_Y + 0.95 + i * 0.58,
      r = 1.16 - 0.092 * (y - UPPER_Y - 0.25);
    m.box(Math.sin(a) * r, y, cz + Math.cos(a) * r, 0.24, 0.36, 0.07, p.glass, 'light', [0, a, 0]);
  }
  m.cylinder(0, UPPER_Y + 5.72, cz, 1.12, 0.78, 0.36, p.stone, 'matte', 24);
  parapet(m, 1.05, UPPER_Y + 5.9, 20, 0, cz);
  m.cylinder(0, UPPER_Y + 6.42, cz, 0.58, 0.58, 0.95, p.glass, 'light', 16);
  for (let i = 0; i < 10; i++) {
    const a = (TAU * i) / 10;
    m.cylinder(0.64 * Math.cos(a), UPPER_Y + 6.44, cz + 0.64 * Math.sin(a), 0.042, 0.042, 1.05, p.iron, 'metal', 6);
  }
  m.cylinder(0, UPPER_Y + 6.96, cz, 0.8, 0.84, 0.14, p.brass, 'metal', 20);
  m.cylinder(0, UPPER_Y + 7.34, cz, 0.1, 0.94, 0.68, p.roof, 'matte', 20);
  m.rod([0, UPPER_Y + 7.64, cz], [0, UPPER_Y + 8.12, cz], 0.04, p.brass, 'metal');

  // Dual opposing feathered volumetric searchlight beams!
  const pivot = new THREE.Group();
  pivot.position.set(0, UPPER_Y + 6.46, cz);
  const beamA = lightShaft(21, 3.1, 0.2);
  beamA.position.z = 0.58;
  const beamB = lightShaft(18, 2.7, 0.14);
  beamB.rotation.y = Math.PI;
  beamB.position.z = -0.58;
  pivot.add(beamA, beamB);
  root.add(pivot);
  animate.push((t) => {
    pivot.rotation.y = t * 0.48 + 0.9;
  });

  // Flanking copper-domed Port Authority Hall on the Acropolis terrace
  m.box(-1.68, UPPER_Y + 0.62, cz + 0.22, 1.18, 1.24, 1.1, p.cream);
  m.piece(new THREE.SphereGeometry(0.68, 20, 12, 0, TAU, 0, Math.PI / 2), [-1.68, UPPER_Y + 1.24, cz + 0.22], [1, 1, 1], p.copper, 'metal');
  m.box(-1.68, UPPER_Y + 0.68, cz + 0.78, 0.52, 0.48, 0.06, p.glass, 'light');

  // Mid-level Capital Townhouses stepping around the harbor plaza
  townhouse(m, -2.95, 0.55, MID_Y, 0.88, p.roof, p.cream, 0.38, 2);
  townhouse(m, -2.35, -2.05, MID_Y, 0.82, p.tile, 0xf7dca9, -0.45, 1);
  townhouse(m, 2.95, 0.45, MID_Y, 0.9, p.tile, p.cream, -0.35, 2);
  townhouse(m, 2.35, -2.15, MID_Y, 0.84, p.roof, 0xfce6bd, 0.5, 1);
  townhouse(m, 0.0, -3.55, MID_Y, 0.85, 0xc77d3b, p.cream, 0, 1);

  // Central Harbor Square Fountain + Market Stalls + Cypresses + Flags
  fountain(m, 0, 2.25, MID_Y);
  marketStall(m, -1.78, 2.15, MID_Y, 0.28, p.roof, p.cream);
  marketStall(m, 1.82, 2.1, MID_Y, -0.28, p.copper, p.cream);
  cypress(m, -1.35, -2.95, MID_Y, 2.1);
  cypress(m, 1.45, -2.9, MID_Y, 2.3);
  leafyTree(m, 3.15, -1.0, MID_Y, 0.85, false, 10);
  leafyTree(m, -3.35, -0.8, MID_Y, 0.78, false, 22);
  flagpole(m, 1.55, cz + 0.85, UPPER_Y, 1.9, p.roof);
  flagpole(m, -2.4, 2.6, MID_Y, 1.75, 0xe8a845);
}

// =========================================================================
// 2. 微风风车岛 — Twin-Windmill Golden Wheat Village
// =========================================================================
function buildWindmillTower(m, root, animate, x, z, y, scale, speed, phase) {
  const s = scale;
  m.cylinder(x, y + 0.3 * s, z, 1.24 * s, 1.38 * s, 0.6 * s, p.shadow, 'matte', 18);
  m.cylinder(x, y + 2.2 * s, z, 0.78 * s, 1.22 * s, 3.8 * s, p.stone, 'matte', 18);
  m.cylinder(x, y + 4.45 * s, z, 0.1 * s, 1.15 * s, 1.0 * s, p.roof, 'matte', 18);
  m.ring(x, y + 2.6 * s, z, 0.98 * s, 0.075 * s, p.beam, 'matte', horizontal);
  m.box(x, y + 1.5 * s, z + 1.04 * s, 0.34 * s, 0.48 * s, 0.08 * s, p.glass, 'light');

  const sails = new Miniature();
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4,
      local = (lx, ly, lz) => [lx * Math.cos(a) - ly * Math.sin(a), lx * Math.sin(a) + ly * Math.cos(a), lz];
    sails.rod(local(0, 0, 0), local(0, 2.95 * s, 0), 0.056 * s, p.wood);
    sails.rod(local(0.58 * s, 0.75 * s, 0), local(0.58 * s, 2.9 * s, 0), 0.035 * s, p.wood);
    for (let j = 0; j < 7; j++) {
      const ly = (0.78 + j * 0.315) * s;
      sails.rod(local(-0.1 * s, ly, 0.04 * s), local(0.62 * s, ly, 0.04 * s), 0.026 * s, p.wood);
      if (j > 1 && j < 6)
        sails.box(...local(0.29 * s, ly + 0.12 * s, 0), 0.56 * s, 0.25 * s, 0.036 * s, j % 2 ? p.cream : 0xebc98f, 'matte', [0, 0, a]);
    }
    sails.rod(local(0.02 * s, 0.78 * s, 0.046 * s), local(0.56 * s, 2.9 * s, 0.046 * s), 0.024 * s, p.wood);
  }
  sails.oval(0, 0, 0, 0.21 * s, 0.21 * s, 0.22 * s, p.brass, 'metal');
  const hub = sails.build();
  hub.position.set(x, y + 3.62 * s, z + 1.05 * s);
  root.add(hub);
  animate.push((t) => {
    hub.rotation.z = phase - t * speed;
  });
}

function windmill(m, root, animate) {
  const cz = -0.92;
  // Hero Windmill on the Upper Acropolis + Secondary Hillside Windmill!
  buildWindmillTower(m, root, animate, -0.35, cz, UPPER_Y, 1.08, 0.68, 0.42);
  buildWindmillTower(m, root, animate, 2.45, -1.6, MID_Y, 0.76, 0.92, 1.8);

  // Cozy Miller's Village & Grain Silo
  townhouse(m, -2.75, 0.35, MID_Y, 0.88, p.roof, p.cream, 0.42, 2);
  townhouse(m, -2.15, -2.15, MID_Y, 0.78, 0xc97b38, 0xf6dfad, -0.3, 1);
  townhouse(m, 1.55, 1.55, MID_Y, 0.82, p.roof, p.cream, -0.5, 1);
  // Cylindrical stone grain silo beside upper mill
  m.cylinder(1.38, UPPER_Y + 0.85, cz - 0.15, 0.56, 0.6, 1.7, p.stone, 'matte', 14);
  m.cylinder(1.38, UPPER_Y + 1.92, cz - 0.15, 0.08, 0.68, 0.48, p.copper, 'metal', 14);

  // Spinning Wooden Waterwheel & Trough on eastern garden terrace
  const wheel = new Miniature();
  wheel.ring(0, 0, 0, 0.72, 0.07, p.wood, 'matte', [0, Math.PI / 2, 0]);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    wheel.rod([0, 0, 0], [0, Math.sin(a) * 0.72, Math.cos(a) * 0.72], 0.035, p.beam);
    wheel.box(0, Math.sin(a) * 0.72, Math.cos(a) * 0.72, 0.28, 0.06, 0.16, p.wood, 'matte', [a, 0, 0]);
  }
  const wh = wheel.build();
  wh.position.set(2.85, MID_Y + 0.78, 0.95);
  root.add(wh);
  animate.push((t) => {
    wh.rotation.x = t * 0.95;
  });

  // Expansive terraced swaying golden wheat fields + stacked hay bales
  const field = new Miniature(),
    rand = seeded(71);
  for (let i = 0; i < 95; i++) {
    const ang = rand() * TAU;
    const rad = 1.6 + rand() * 1.95;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (z < -0.5 && x < 0.8) continue;
    if (z > 2.35) continue;
    const h = 0.42 + rand() * 0.34;
    field.rod([x, MID_Y, z], [x + 0.08, MID_Y + h, z], 0.019, 0xb19848);
    field.oval(x + 0.09, MID_Y + h, z, 0.065, 0.16, 0.06, i % 3 ? 0xf0c766 : 0xdc9b45, 'matte', [0, 0, -0.19]);
  }
  const wheat = field.build();
  root.add(wheat);
  animate.push((t) => {
    wheat.rotation.z = 0.025 * Math.sin(t * 2.1);
  });

  // Hay bales & trees
  for (const [hx, hz] of [[-1.25, 1.95], [-0.72, 2.15], [0.65, 2.25]]) {
    m.cylinder(hx, MID_Y + 0.22, hz, 0.24, 0.24, 0.44, 0xe8bc5b, 'matte', 10, [0, 0.4, Math.PI / 2]);
  }
  leafyTree(m, -3.2, -0.95, MID_Y, 0.92, false, 41);
  leafyTree(m, 0.5, -3.35, MID_Y, 0.85, false, 42);
  cypress(m, 3.1, -0.25, MID_Y, 1.95);
}

// =========================================================================
// 3. 云雾花茶岛 — Multi-Tier Sakura Pagoda & Koi Sanctuary
// =========================================================================
function curvedEaveTier(m, cx, cz, y, w, d, roofCol) {
  const verts = [cx, y + 0.72, cz],
    idx = [];
  for (const [dx, dz, lift] of [
    [w, d, 0.26],
    [0, d, 0],
    [-w, d, 0.26],
    [-w, 0, 0],
    [-w, -d, 0.26],
    [0, -d, 0],
    [w, -d, 0.26],
    [w, 0, 0]
  ])
    verts.push(cx + dx, y + lift, cz + dz);
  for (let j = 0; j < 8; j++) idx.push(0, 1 + ((j + 1) % 8), 1 + j);
  m.piece(surface(verts, idx), [0, 0, 0], [1, 1, 1], roofCol);
}

function teahouse(m, root, animate) {
  const cz = -0.92;
  // 3-Tier Vermilion & Slate-Eaved Tea Pagoda on Upper Citadel
  for (let tier = 0; tier < 3; tier++) {
    const s = 1 - tier * 0.22;
    const ty = UPPER_Y + tier * 1.28;
    m.box(0, ty + 0.58, cz, 1.65 * s, 1.05, 1.65 * s, p.cream);
    m.box(0, ty + 0.58, cz + 0.84 * s, 0.7 * s, 0.48, 0.05, p.glass, 'light');
    m.box(0, ty + 0.58, cz - 0.84 * s, 0.7 * s, 0.48, 0.05, p.glass, 'light');
    for (const sx of [-0.82 * s, 0.82 * s])
      for (const sz of [-0.82 * s, 0.82 * s]) m.cylinder(sx, ty + 0.56, cz + sz, 0.06, 0.075, 1.12, p.roof);
    curvedEaveTier(m, 0, cz, ty + 1.05, 1.38 * s, 1.38 * s, tier === 1 ? p.roof : p.tile);
  }
  m.rod([0, UPPER_Y + 4.3, cz], [0, UPPER_Y + 5.25, cz], 0.05, p.brass, 'metal');
  for (let r = 0; r < 3; r++) m.ring(0, UPPER_Y + 4.55 + r * 0.16, cz, 0.15 - r * 0.025, 0.025, p.brass, 'metal', horizontal);

  // Mid-level Lakeside Tea Pavilion + Jade Koi Pond + Arched Red Bridge
  m.cylinder(1.55, MID_Y + 0.04, 1.45, 1.55, 1.6, 0.08, 0x4fb8b0, 'glass', 22);
  m.ring(1.55, MID_Y + 0.08, 1.45, 1.58, 0.14, p.stone, 'matte', horizontal, 24);
  // Arched crimson drum-bridge spanning the pond
  for (let i = 0; i < 9; i++) {
    const f = i / 8 - 0.5;
    const by = MID_Y + 0.14 + Math.cos(f * Math.PI) * 0.45;
    m.box(1.55 + f * 2.1, by, 1.45, 0.3, 0.09, 0.58, p.wood);
    for (const s of [-0.28, 0.28]) m.box(1.55 + f * 2.1, by + 0.22, 1.45 + s, 0.05, 0.36, 0.05, p.roof);
  }
  // West Tea Veranda & Red Torii-style Entrance Gate
  m.box(-2.45, MID_Y + 0.65, 0.85, 1.85, 1.08, 1.25, p.cream);
  m.box(-2.45, MID_Y + 0.68, 1.49, 1.05, 0.46, 0.05, p.glass, 'light');
  curvedEaveTier(m, -2.45, 0.85, MID_Y + 1.15, 1.38, 1.02, p.roof);
  // Glowing hanging red lanterns
  for (const [lx, lz] of [[-3.2, 1.45], [-1.7, 1.45], [-0.95, 2.25], [0.95, 2.25]]) {
    m.oval(lx, MID_Y + 1.02, lz, 0.14, 0.2, 0.14, 0xe03d2e);
    m.cylinder(lx, MID_Y + 0.86, lz, 0.08, 0.08, 0.05, p.glass, 'light');
  }
  // Vermilion Garden Gate framing the grand staircase
  for (const gx of [-0.95, 0.95]) m.cylinder(gx, MID_Y + 0.92, 2.25, 0.085, 0.1, 1.84, p.roof);
  m.box(0, MID_Y + 1.82, 2.25, 2.45, 0.16, 0.2, p.roof);
  m.box(0, MID_Y + 1.54, 2.25, 2.05, 0.1, 0.12, p.roof);

  // 6 Lush Layered Sakura Blossom Trees!
  leafyTree(m, -2.6, -1.7, MID_Y, 1.2, true, 17);
  leafyTree(m, 2.55, -1.75, MID_Y, 1.15, true, 36);
  leafyTree(m, 3.1, -0.1, MID_Y, 0.96, true, 54);
  leafyTree(m, -3.2, -0.25, MID_Y, 0.92, true, 63);
  leafyTree(m, 0.2, -3.35, MID_Y, 1.1, true, 79);
  leafyTree(m, -1.4, 2.35, MID_Y, 0.78, true, 88);

  // Swirling Sakura Petals
  const count = 48,
    petals = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 6, 4),
      new THREE.MeshStandardMaterial({ color: 0xffb8c9, roughness: 0.75 }),
      count
    );
  petals.frustumCulled = false;
  root.add(petals);
  const pose = new THREE.Object3D();
  animate.push((t) => {
    for (let i = 0; i < count; i++) {
      const v = (t * (0.11 + (i % 4) * 0.02) + i * 0.618) % 1;
      const a = i * 2.399 + t * 0.15;
      const rad = 1.4 + (i % 5) * 0.55;
      pose.position.set(
        Math.cos(a) * rad + Math.sin(i * 7 + v * 6) * 0.5,
        3.6 - v * 3.3,
        Math.sin(a) * rad + Math.cos(i + v * 4) * 0.6
      );
      pose.rotation.set(t + i, v * 6, i + t * 0.3);
      pose.scale.set(0.055, 0.02, 0.09);
      pose.updateMatrix();
      petals.setMatrixAt(i, pose.matrix);
    }
    petals.instanceMatrix.needsUpdate = true;
  });
}

// =========================================================================
// 4. 霞光钟楼镇 — European Hilltop Clock-City (Kiki / Colmar Village!)
// =========================================================================
function clocktown(m, root, animate) {
  const cz = -0.92;
  // Grand Cathedral Clocktower rising from the Upper Citadel
  m.box(0, UPPER_Y + 2.35, cz, 1.56, 4.7, 1.56, p.cream);
  for (const x of [-0.78, 0.78]) for (const z of [-0.78, 0.78]) m.box(x, UPPER_Y + 2.35, cz + z, 0.14, 4.7, 0.14, p.beam);
  for (const y of [0.38, 2.75, 4.62]) m.box(0, UPPER_Y + y, cz, 1.8, 0.18, 1.8, p.wood);
  m.cylinder(0, UPPER_Y + 5.55, cz, 0.1, 1.38, 1.85, p.tile, 'matte', 4, [0, Math.PI / 4, 0]);
  m.oval(0, UPPER_Y + 6.55, cz, 0.13, 0.16, 0.13, p.brass, 'metal');
  m.rod([0, UPPER_Y + 6.6, cz], [0, UPPER_Y + 7.12, cz], 0.04, p.brass, 'metal');

  // Illuminated Clock Faces (front & back!)
  for (const side of [1, -1]) {
    m.cylinder(0, UPPER_Y + 3.85, cz + side * 0.81, 0.62, 0.62, 0.1, p.glass, 'light', 32, horizontal);
    m.ring(0, UPPER_Y + 3.85, cz + side * 0.88, 0.61, 0.055, p.brass, 'metal');
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      m.box(0.47 * Math.sin(a), UPPER_Y + 3.85 + 0.47 * Math.cos(a), cz + side * 0.89, 0.04, 0.11, 0.025, p.iron, 'matte', [
        0,
        0,
        -a
      ]);
    }
  }
  for (const [length, speed, phase] of [
    [0.3, 0.028, 0.7],
    [0.44, 0.336, 2.6]
  ]) {
    const hand = new Miniature();
    hand.box(0, length * 0.45, 0, 0.055, length, 0.032, p.iron);
    const pivot = hand.build();
    pivot.position.set(0, UPPER_Y + 3.85, cz + 0.93 + (speed > 0.1 ? 0.025 : 0));
    root.add(pivot);
    animate.push((t) => {
      pivot.rotation.z = -phase - t * speed;
    });
  }

  // Dense multi-height European hillside townhouses clustering around the clocktower!
  townhouse(m, -1.78, cz + 0.25, UPPER_Y, 0.76, p.roof, 0xffe6bd, 0.25, 1);
  townhouse(m, 1.72, cz + 0.12, UPPER_Y, 0.74, p.tile, 0xf8d9a8, -0.25, 1);
  townhouse(m, -2.95, 0.55, MID_Y, 0.94, p.roof, p.cream, 0.42, 2);
  townhouse(m, -2.55, -2.05, MID_Y, 0.86, 0xc77d3b, 0xf7e0b6, -0.42, 2);
  townhouse(m, 2.95, 0.48, MID_Y, 0.92, p.tile, 0xffe8c2, -0.38, 2);
  townhouse(m, 2.45, -2.15, MID_Y, 0.84, p.roof, 0xf5d6a4, 0.48, 1);
  townhouse(m, 0.05, -3.45, MID_Y, 0.88, 0x4b7766, p.cream, 0.06, 2);

  // Market square with fountain, striped stalls, street lamps & cypresses
  fountain(m, 0, 2.15, MID_Y);
  marketStall(m, -1.7, 2.1, MID_Y, 0.22, p.roof, p.cream);
  marketStall(m, 1.75, 2.05, MID_Y, -0.25, p.tile, p.cream);
  cypress(m, -1.35, -2.95, MID_Y, 1.9);
  cypress(m, 1.35, -3.0, MID_Y, 2.1);
  lantern(m, -2.3, MID_Y, 1.55, 0.85);
  lantern(m, 2.3, MID_Y, 1.55, 0.85);
}

// =========================================================================
// 5. 星辉矿石岛 — Starlight Crystal Quarry & Steampunk Foundry
// =========================================================================
function mine(m, root, animate) {
  const cz = -0.92;
  // Towering Glowing Crystal Cathedral Spires on the Upper Acropolis
  for (let i = 0; i < 14; i++) {
    const a = i * 2.399,
      r = i === 0 ? 0 : 0.48 + (i % 4) * 0.36,
      h = i === 0 ? 4.4 : 1.45 + (i % 5) * 0.56;
    const w = 0.32 + (i % 3) * 0.09;
    const shape = new THREE.LatheGeometry(
      [
        new THREE.Vector2(w * 0.72, 0),
        new THREE.Vector2(w, h * 0.22),
        new THREE.Vector2(w * 0.84, h * 0.78),
        new THREE.Vector2(0.015, h)
      ],
      6
    ).toNonIndexed();
    shape.computeVertexNormals();
    m.piece(shape, [0.35 + Math.cos(a) * r, UPPER_Y, cz + Math.sin(a) * r], [1, 1, 1], 0xffffff, crystal, [
      0.14 * Math.cos(a),
      a,
      0.24 * Math.sin(a)
    ]);
  }

  // Secondary Glowing Crystal Outcrop in the eastern quarry pit
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    const h = 1.2 + (i % 3) * 0.55;
    const shape = new THREE.LatheGeometry(
      [new THREE.Vector2(0.18, 0), new THREE.Vector2(0.26, h * 0.25), new THREE.Vector2(0.01, h)],
      5
    ).toNonIndexed();
    shape.computeVertexNormals();
    m.piece(shape, [2.75 + Math.cos(a) * 0.48, MID_Y, 0.65 + Math.sin(a) * 0.48], [1, 1, 1], 0xffffff, crystal, [
      0.2 * Math.cos(a),
      a,
      0.2 * Math.sin(a)
    ]);
  }

  // Steampunk Brick & Iron Ore Foundry Hall + Tall Smokestack
  m.box(-2.45, MID_Y + 0.92, -0.95, 2.0, 1.84, 1.65, 0x9b5a46);
  m.box(-2.45, MID_Y + 1.98, -0.95, 2.15, 0.26, 1.8, p.iron, 'metal');
  m.cylinder(-3.1, MID_Y + 2.5, -1.45, 0.22, 0.34, 3.2, 0x6e4740, 'matte', 12);
  m.ring(-3.1, MID_Y + 3.95, -1.45, 0.26, 0.05, p.brass, 'metal', horizontal);
  for (const dx of [-0.52, 0.0, 0.52]) {
    m.box(-2.45 + dx, MID_Y + 0.72, -0.1, 0.34, 0.52, 0.06, p.glass, 'light');
  }

  // Heavy Timber Mine Hoist Gantry & Rotating Derrick Crane Boom
  for (const z of [-1.45, -0.35]) {
    m.rod([-1.55, UPPER_Y, z], [-1.15, UPPER_Y + 2.65, z], 0.095, p.wood);
    m.rod([-0.6, UPPER_Y, z], [-1.15, UPPER_Y + 2.65, z], 0.095, p.wood);
  }
  m.box(-0.9, UPPER_Y + 2.65, -0.9, 1.75, 0.18, 1.3, p.beam);

  const crane = new Miniature();
  crane.cylinder(0, 0.55, 0, 0.12, 0.16, 1.1, p.iron, 'metal');
  crane.rod([0, 0.95, 0], [1.65, 2.05, 0], 0.065, p.wood);
  crane.rod([1.65, 2.05, 0], [1.65, 0.65, 0], 0.024, p.iron, 'metal');
  crane.oval(1.65, 0.52, 0, 0.25, 0.22, 0.25, 0x62f2ff, 'light');
  const cr = crane.build();
  cr.position.set(1.65, MID_Y + 0.2, 1.45);
  root.add(cr);
  animate.push((t) => {
    cr.rotation.y = Math.sin(t * 0.45) * 0.75;
  });

  // Narrow-gauge Ore Tracks, Loaded Crystal Carts & Miner Cottages
  for (const x of [-1.95, -1.35]) m.box(x, MID_Y + 0.08, 1.45, 0.07, 0.08, 2.35, p.steel, 'metal');
  for (const cz2 of [0.95, 1.95]) {
    m.box(-1.65, MID_Y + 0.44, cz2, 0.82, 0.44, 0.72, p.wood);
    m.box(-1.65, MID_Y + 0.68, cz2, 0.9, 0.08, 0.8, p.iron, 'metal');
    m.oval(-1.65, MID_Y + 0.74, cz2, 0.34, 0.22, 0.28, 0x58e4ef, 'light');
  }
  townhouse(m, 2.35, -2.0, MID_Y, 0.82, p.tile, p.cream, 0.4, 1);
  townhouse(m, 0.0, -3.45, MID_Y, 0.78, p.roof, p.cream, 0, 1);
  leafyTree(m, -2.9, 1.25, MID_Y, 0.85, false, 92);
}

// =========================================================================
// 6. 穹顶观星台 — Celestial Double-Dome Observatory Academy
// =========================================================================
function dome(m, cx, cz, r, y, color, glass = false) {
  const gap = glass ? 0 : 0.45,
    start = -Math.PI / 2 + gap / 2;
  const g = new THREE.SphereGeometry(r, 36, 16, start, TAU - gap, 0, Math.PI / 2);
  m.piece(g, [cx, y, cz], [1, 1, 1], color, glass ? 'glass' : 'metal');
  for (let i = 0; i <= (glass ? 14 : 16); i++) {
    const a = start + ((TAU - gap) * i) / 16;
    const pt = (t) => [
      cx - Math.cos(a) * Math.cos(t) * (r + 0.025),
      y + Math.sin(t) * (r + 0.025),
      cz + Math.sin(a) * Math.cos(t) * (r + 0.025)
    ];
    for (let k = 0; k < 7; k++)
      m.rod(pt((k * Math.PI) / 14), pt(((k + 1) * Math.PI) / 14), glass ? 0.034 : 0.04, glass ? p.iron : p.brass, 'metal');
  }
  if (glass) {
    for (const angle of [0.18, 0.48, 0.85])
      m.ring(cx, y + Math.sin(angle) * r, cz, Math.cos(angle) * r, 0.036, p.iron, 'metal', horizontal);
  }
}

function observatory(m, root, animate) {
  const cz = -0.92;
  // Grand Main Copper Slit Observatory on Upper Acropolis
  m.cylinder(0, UPPER_Y + 0.92, cz, 1.85, 1.98, 1.84, p.stone, 'matte', 28);
  for (let i = 0; i < 14; i++) {
    const a = (i * TAU) / 14;
    m.box(Math.sin(a) * 1.88, UPPER_Y + 1.08, cz + Math.cos(a) * 1.88, 0.22, 0.64, 0.07, p.glass, 'light', [0, a, 0]);
  }
  m.cylinder(0, UPPER_Y + 1.88, cz, 2.02, 2.02, 0.2, p.copper, 'metal', 28);

  const shell = new Miniature();
  dome(shell, 0, 0, 1.92, 0, p.copper);
  const rot = shell.build();
  rot.position.set(0, UPPER_Y + 1.96, cz);
  rot.rotation.y = Math.PI;
  root.add(rot);

  // Brass Refractor Telescope peering through dome slit
  m.rod([0, UPPER_Y + 2.55, cz + 0.16], [0, UPPER_Y + 3.98, cz + 2.05], 0.21, p.brass, 'metal', 14);
  m.rod([0, UPPER_Y + 3.82, cz + 1.84], [0, UPPER_Y + 4.1, cz + 2.2], 0.28, p.copper, 'metal', 14);

  // Secondary Side Astrolabe Turret + Elevated Stone Sky-Bridge connecting both domes!
  m.cylinder(-2.85, MID_Y + 1.45, -0.35, 1.05, 1.15, 2.9, p.cream, 'matte', 18);
  dome(m, -2.85, -0.35, 1.08, MID_Y + 2.9, p.brass, false);
  m.box(-1.55, MID_Y + 2.15, -0.62, 1.75, 0.34, 0.68, p.stone, 'matte', [0, 0.22, 0]);

  // Giant Rotating Triple-Ring Golden Armillary Sphere
  const rings = new Miniature();
  rings.ring(0, 0, 0, 1.05, 0.048, p.brass, 'metal', [0.28, 0, 0]);
  rings.ring(0, 0, 0, 0.92, 0.042, p.brass, 'metal', [1.18, 0.38, 0]);
  rings.ring(0, 0, 0, 0.78, 0.036, p.copper, 'metal', [0.72, -0.65, 0.4]);
  rings.oval(0, 0, 0, 0.18, 0.18, 0.18, p.glass, 'light');
  const armillary = rings.build();
  armillary.position.set(2.55, MID_Y + 2.25, 0.75);
  root.add(armillary);
  m.cylinder(2.55, MID_Y + 0.65, 0.75, 0.45, 0.62, 1.3, p.stone, 'matte', 12);
  animate.push((t) => {
    armillary.rotation.y = t * 0.32;
    armillary.rotation.x = Math.sin(t * 0.4) * 0.14;
  });

  // Star-Chart Library Hall, Scholar Cottages & Cypress Promenade
  townhouse(m, 2.35, -2.05, MID_Y, 0.9, p.tile, p.cream, 0.45, 2);
  townhouse(m, -1.85, 1.85, MID_Y, 0.82, p.tile, 0xf7e1b5, 0.22, 1);
  townhouse(m, 0.1, -3.45, MID_Y, 0.82, p.copper, p.cream, 0, 1);
  for (const [cx2, cz2] of [[-2.9, -2.2], [-1.5, -3.2], [1.65, -3.25], [3.3, -0.75], [0.2, 2.25]]) {
    cypress(m, cx2, cz2, MID_Y, 2.0 + (Math.abs(cx2) % 0.6));
  }
}

// =========================================================================
// 7. 翡翠花房岛 — Grand Victorian Botanical Crystal Palace
// =========================================================================
function greenhouse(m) {
  const cz = -0.92;
  // Grand Central Ribbed Victorian Glass Rotunda on Upper Acropolis
  m.cylinder(0, UPPER_Y + 0.28, cz, 2.05, 2.15, 0.56, p.stone, 'matte', 28);
  dome(m, 0, cz, 2.02, UPPER_Y + 0.56, 0x8ae0c8, true);
  // Crown cupola lantern atop the Crystal Palace dome
  m.cylinder(0, UPPER_Y + 2.75, cz, 0.42, 0.48, 0.52, p.copper, 'metal', 14);
  m.cylinder(0, UPPER_Y + 2.75, cz, 0.36, 0.36, 0.34, p.glass, 'light', 12);
  m.cylinder(0, UPPER_Y + 3.22, cz, 0.04, 0.5, 0.46, p.copper, 'metal', 14);

  // Twin Arched Glass Conservatory Wings extending east & west on the Mid Terrace!
  for (const side of [-1, 1]) {
    const wx = side * 2.55;
    m.box(wx, MID_Y + 0.24, -0.35, 1.85, 0.48, 1.35, p.stone);
    m.box(wx, MID_Y + 0.85, -0.35, 1.78, 0.82, 1.28, 0x86dec4, 'glass');
    m.cylinder(wx, MID_Y + 1.26, -0.35, 0.64, 0.64, 1.82, 0x8ae0c8, 'glass', 14, [0, 0, Math.PI / 2]);
    // Iron framing ribs on wing roofs
    for (const rx of [-0.75, 0, 0.75]) {
      m.ring(wx + rx, MID_Y + 1.26, -0.35, 0.66, 0.036, p.iron, 'metal', [0, Math.PI / 2, 0], 18);
    }
    // Interior glowing botanical canopy visible inside each wing
    m.oval(wx, MID_Y + 0.82, -0.35, 0.65, 0.42, 0.42, 0x56a66a);
  }

  // Lush giant interior Mother Tree glowing inside central dome
  leafyTree(m, 0, cz, UPPER_Y + 0.25, 0.92, true, 121);
  m.box(0, UPPER_Y + 0.78, cz + 1.92, 0.84, 1.15, 0.38, p.copper, 'metal');
  m.box(0, UPPER_Y + 0.86, cz + 2.13, 0.52, 0.76, 0.05, p.glass, 'light');

  // Terraced Botanical Gardens, Classical Gazebo, Fountain & Rich Groves
  fountain(m, 0, 2.05, MID_Y);
  // Classical stone garden gazebo on west plaza
  m.cylinder(-2.25, MID_Y + 0.14, 1.55, 0.92, 0.98, 0.28, p.stone, 'matte', 12);
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    m.cylinder(-2.25 + Math.cos(a) * 0.76, MID_Y + 0.84, 1.55 + Math.sin(a) * 0.76, 0.06, 0.075, 1.18, p.cream, 'matte', 8);
  }
  m.cylinder(-2.25, MID_Y + 1.68, 1.55, 0.08, 1.05, 0.62, p.copper, 'metal', 12);

  townhouse(m, 2.15, 1.55, MID_Y, 0.8, p.copper, p.cream, -0.4, 1);
  leafyTree(m, -2.55, -2.15, MID_Y, 1.08, false, 130);
  leafyTree(m, 2.65, -2.15, MID_Y, 1.05, true, 131);
  leafyTree(m, 0.0, -3.45, MID_Y, 1.15, false, 132);
  cypress(m, -3.45, 0.85, MID_Y, 1.9);
  cypress(m, 3.45, 0.85, MID_Y, 1.9);
}

// =========================================================================
// 8. 彩虹邮驿站 — Sky-Harbor Airship Port & Twin Hot-Air Balloons
// =========================================================================
function buildBalloon(root, animate, x, y, z, scale, phase) {
  const balloon = new Miniature(),
    stripes = [p.roof, 0xfbca84, 0x509d9a, 0xf2dfae];
  for (let i = 0; i < 16; i++) {
    const geo = new THREE.SphereGeometry(1, 4, 18, (i * TAU) / 16, TAU / 16);
    balloon.piece(geo, [0, 2.25 * scale, 0], [1.18 * scale, 1.54 * scale, 1.18 * scale], stripes[i % 4]);
  }
  balloon.ring(0, 2.22 * scale, 0, 1.19 * scale, 0.028 * scale, p.cream, 'matte', horizontal);
  for (const dx of [-0.26 * scale, 0.26 * scale])
    for (const dz of [-0.26 * scale, 0.26 * scale])
      balloon.rod([dx, 0.4 * scale, dz], [dx * 2.55, 1.25 * scale, dz * 2.55], 0.022 * scale, p.beam);
  balloon.cylinder(0, 0.26 * scale, 0, 0.38 * scale, 0.31 * scale, 0.42 * scale, p.wood, 'matte', 8);
  balloon.oval(0, 0.74 * scale, 0, 0.12 * scale, 0.22 * scale, 0.12 * scale, p.glass, 'light');
  const g = balloon.build();
  g.position.set(x, y, z);
  root.add(g);
  animate.push((t) => {
    g.position.y = y + 0.18 * Math.sin(t * 0.78 + phase);
    g.rotation.z = 0.045 * Math.sin(t * 0.58 + phase);
    g.rotation.y = Math.sin(t * 0.22 + phase) * 0.15;
  });
}

function airpost(m, root, animate) {
  const cz = -0.92;
  // Grand Timber Airship Mooring & Control Tower on Upper Acropolis
  for (const x of [-0.62, 0.62])
    for (const z of [cz - 0.62, cz + 0.62]) m.box(x, UPPER_Y + 1.85, z, 0.15, 3.7, 0.15, p.wood);
  for (let i = 0; i < 4; i++) {
    const y = UPPER_Y + 0.25 + i * 0.86;
    m.rod([-0.62, y, cz + 0.62], [0.62, y + 0.85, cz + 0.62], 0.055, p.wood);
    m.rod([0.62, y, cz + 0.62], [-0.62, y + 0.85, cz + 0.62], 0.055, p.wood);
    m.rod([-0.62, y, cz - 0.62], [0.62, y + 0.85, cz - 0.62], 0.055, p.wood);
  }
  // Upper Traffic Control Bridge Deck & Glowing Control Room
  m.box(0, UPPER_Y + 3.72, cz, 1.85, 0.18, 1.85, p.wood);
  m.box(0, UPPER_Y + 4.28, cz, 1.25, 0.92, 1.25, p.cream);
  m.box(0, UPPER_Y + 4.34, cz, 1.32, 0.42, 0.88, p.glass, 'light');
  m.cylinder(0, UPPER_Y + 5.02, cz, 0.12, 1.05, 0.68, p.roof, 'matte', 4, [0, Math.PI / 4, 0]);
  flagpole(m, 0, cz, UPPER_Y + 5.3, 1.25, 0xf2be54);

  // TWO Tethered Colorful Striped Hot-Air Balloons!
  buildBalloon(root, animate, 1.95, UPPER_Y + 3.4, cz - 0.45, 1.15, 0.0);
  m.rod([0.85, UPPER_Y + 3.72, cz - 0.3], [1.92, UPPER_Y + 3.55, cz - 0.45], 0.03, p.wood);

  buildBalloon(root, animate, -2.55, MID_Y + 2.35, -1.65, 0.78, 2.2);
  m.rod([-2.55, MID_Y + 0.2, -1.65], [-2.55, MID_Y + 2.45, -1.65], 0.028, p.wood);

  // Grand Sky-Post Sorting Hall + Port Townhouses + Cargo Crates & Market
  townhouse(m, -2.45, 0.85, MID_Y, 0.96, p.roof, p.cream, 0.36, 2);
  townhouse(m, 2.55, 0.65, MID_Y, 0.9, p.tile, 0xf8deb0, -0.4, 2);
  townhouse(m, 0.1, -3.45, MID_Y, 0.84, p.roof, p.cream, 0.05, 1);
  marketStall(m, -0.95, 2.15, MID_Y, 0.15, p.roof, p.cream);
  marketStall(m, 1.15, 2.15, MID_Y, -0.15, 0xe8a845, p.cream);

  // Stacked airmail cargo crates & beacon lamps
  for (const [cx2, cz2, s] of [[2.25, -1.75, 0.42], [2.72, -1.55, 0.34], [2.42, -1.65, 0.28]]) {
    m.box(cx2, MID_Y + s * 0.5, cz2, s, s, s, 0xa87544);
  }
  leafyTree(m, -1.35, -3.0, MID_Y, 0.92, false, 145);
  leafyTree(m, 1.75, -2.95, MID_Y, 0.88, false, 146);
  flagpole(m, -3.15, 1.55, MID_Y, 1.8, p.roof);
  flagpole(m, 3.15, 1.45, MID_Y, 1.8, p.copper);
}

const builders = { lighthouse, windmill, teahouse, clocktown, crystal: mine, observatory, greenhouse, airpost };

export function buildLandmark(island, animate) {
  const root = new THREE.Group(),
    batch = new Miniature();
  builders[island.theme](batch, root, animate);
  batch.build(root);
  // Scale proportionally to each grand island's radius (base layout designed for r = 6.4)
  root.scale.setScalar(island.radius / 6.4);
  return root;
}
