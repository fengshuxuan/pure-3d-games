import * as THREE from 'three';

import { Miniature, paint as p, TAU, seeded, surface, lantern, setLampGlow } from './miniature.js';
import { buildLandmark } from './landmarks.js';
import { stationArc, layRails, railHeight } from './trackwork.js';
import { createWaterfallMaterial } from './shaders.js';

export const ISLAND_DEFS = [
  { id: 0, name: '星海灯塔总站', cargo: '灯塔信标', pos: [0, 0.9, 0], radius: 7.2, theme: 'lighthouse' },
  { id: 1, name: '微风风车岛', cargo: '黄金麦粉', pos: [-26.0, 3.6, -15.0], radius: 6.4, theme: 'windmill' },
  { id: 2, name: '云雾花茶岛', cargo: '樱露花茶', pos: [25.5, 2.4, -16.8], radius: 6.4, theme: 'teahouse' },
  { id: 3, name: '霞光钟楼镇', cargo: '云端邮包', pos: [-28.5, -0.8, 19.5], radius: 6.7, theme: 'clocktown' },
  { id: 4, name: '星辉矿石岛', cargo: '星辰晶矿', pos: [27.8, -1.4, 18.8], radius: 6.3, theme: 'crystal' },
  { id: 5, name: '穹顶观星台', cargo: '星象图纸', pos: [0.8, 6.4, -37.5], radius: 6.2, theme: 'observatory' },
  { id: 6, name: '翡翠花房岛', cargo: '浮空兰草', pos: [-42.5, 2.8, 1.2], radius: 6.1, theme: 'greenhouse' },
  { id: 7, name: '彩虹邮驿站', cargo: '飞艇快件', pos: [43.2, 4.0, 1.0], radius: 6.1, theme: 'airpost' }
];

const waterfallMaterial = createWaterfallMaterial();
const turf = [0x88a862, 0xa2b968, 0x779752, 0x6f8d4e];
const rock = [0x656c7d, 0x767483, 0x5c566d, 0x827580];
const warmCliff = [0xc9ab84, 0xb79675, 0xa4856e, 0xd4ba92];

const terracedProfile = [
  // [radiusFrac, heightFrac, radialDisp, swatches]
  [0.05, 0.048, 0.0, turf],
  [0.42, 0.046, 0.032, turf],
  [0.58, 0.036, 0.032, turf],
  [0.68, 0.018, 0.025, [0x869a5e, 0x9ea366]],
  [0.77, 0.012, 0.014, turf],
  [0.96, 0.005, 0.01, turf],
  [1.035, -0.016, 0.032, turf],
  [1.055, -0.078, 0.058, [0x6f874e, 0x88964c]],
  [1.02, -0.145, 0.072, warmCliff],
  [0.97, -0.25, 0.088, warmCliff],
  [0.90, -0.39, 0.096, [0x9a8679, 0x967c70]],
  [0.83, -0.46, 0.105, [0x6d7f50, 0x87905a]],
  [0.87, -0.53, 0.115, [0xa89680, 0x978574]],
  [0.76, -0.74, 0.125, rock],
  [0.66, -0.94, 0.135, rock],
  [0.64, -1.04, 0.125, [0x8b7f7d, 0x746d79]],
  [0.50, -1.28, 0.145, rock],
  [0.36, -1.52, 0.165, rock],
  [0.20, -1.72, 0.155, rock],
  [0.04, -1.86, 0.095, rock]
];

function mountain(batch, def, rand) {
  const n = 52,
    r = def.radius,
    verts = [],
    indices = [],
    colors = [],
    phase = rand() * TAU;

  for (let j = 0; j < terracedProfile.length; j++) {
    const [radius, h, displace, swatches] = terracedProfile[j];
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n;
      const fissure =
        0.58 * Math.sin(5 * a + phase) +
        0.34 * Math.sin(9 * a - phase * 1.1) +
        0.28 * Math.sin(15 * a + j * 0.25) +
        0.16 * Math.cos(21 * a - j * 0.18);
      const rr = r * radius * (1 + displace * fissure);
      const drop = Math.max(0, -h);
      verts.push(
        Math.cos(a) * rr + drop * 0.42 * Math.sin(phase + j * 0.1),
        r * (h + displace * (0.28 * Math.sin(3 * a + phase) + 0.16 * Math.sin(7 * a + 0.24 * j))),
        Math.sin(a) * rr - drop * 0.34
      );
      const c = new THREE.Color(swatches[Math.floor(rand() * swatches.length)]);
      c.multiplyScalar(0.86 + 0.22 * rand() + 0.09 * Math.sin(a * 7 + phase));
      colors.push(c.r, c.g, c.b);
      if (j > 0) {
        const top = (j - 1) * n + i,
          next = (j - 1) * n + ((i + 1) % n);
        indices.push(top, next, top + n, next, next + n, top + n);
      }
    }
  }
  for (let i = 1; i < n - 1; i++) indices.push(0, i + 1, i);
  const base = (terracedProfile.length - 1) * n;
  for (let i = 1; i < n - 1; i++) indices.push(base, base + i, base + i + 1);
  const g = surface(verts, indices, colors);
  batch.piece(g, [0, 0, 0], [1, 1, 1], 0xffffff);

  // Sculpted fractured rock buttresses & hanging cliff spires
  const shard = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 30; i++) {
    const a = (i * TAU) / 30 + 0.14 * rand();
    const tier = i % 3;
    const rr = r * (tier === 0 ? 0.68 + 0.18 * rand() : tier === 1 ? 0.46 + 0.2 * rand() : 0.22 + 0.18 * rand());
    const y = -r * (tier === 0 ? 0.35 + 0.25 * rand() : tier === 1 ? 0.72 + 0.34 * rand() : 1.18 + 0.36 * rand());
    batch.piece(
      shard,
      [Math.cos(a) * rr, y, Math.sin(a) * rr],
      [r * (0.12 + 0.08 * rand()), r * (0.3 + 0.38 * rand()), r * (0.14 + 0.06 * rand())],
      [0x99897d, 0x726d7a, 0x857888, 0xb59f84, 0x676273][i % 5],
      'matte',
      [0.14 * Math.sin(a), a, 0.14 * Math.cos(a)]
    );
  }

  // Ancient Laputa masonry buttress ribs & cantilevered cliff corbels beneath the rim
  const archCount = 16;
  for (let i = 0; i < archCount; i++) {
    const a = (i * TAU) / archCount;
    const ca = Math.cos(a),
      sa = Math.sin(a);
    const outer = r * 1.015;
    const inner = r * 0.78;
    // Diagonal stone flying-buttress strut bracing the perimeter railway wall
    batch.rod([ca * inner, -r * 0.34, sa * inner], [ca * outer, -0.32, sa * outer], 0.16, p.shadow, 'matte', 6);
    batch.box(ca * (r * 0.99), -0.58, sa * (r * 0.99), 0.34, 0.56, 0.34, p.stone, 'matte', [0, -a, 0]);
    if (i % 2 === 0) {
      // Recessed stone ruin arch cornice every second rib
      batch.box(ca * (r * 0.87), -r * 0.28, sa * (r * 0.87), 0.42, 0.72, 0.52, p.shadow, 'matte', [0, -a, 0]);
    }
  }
}

function stoneApron(batch, def) {
  const r = def.radius;

  // Outer perimeter stone retaining drum (voussoir blocks with fine dark joints)
  for (let i = 0; i < 60; i++) {
    const a = (i * TAU) / 60,
      b = a + (TAU / 60) * 0.975;
    const xyz = (t, rad, y) => [Math.cos(t) * r * rad, y, Math.sin(t) * r * rad];
    const verts = [
      xyz(a, 0.78, 0.19),
      xyz(b, 0.78, 0.19),
      xyz(b, 1.032, 0.19),
      xyz(a, 1.032, 0.19),
      xyz(a, 1.032, -0.36),
      xyz(b, 1.032, -0.36)
    ].flat();
    batch.piece(
      surface(verts, [0, 1, 2, 0, 2, 3, 3, 2, 4, 2, 5, 4]),
      [0, 0, 0],
      [1, 1, 1],
      [0xbba58c, 0xc7b59a, 0xb3a18c, 0xcfbda0][(i + def.id) % 4]
    );
  }

  // Cobblestone mid-level town plaza ring inside the railway loop
  batch.cylinder(0, 0.22, 0, r * 0.785, r * 0.805, 0.16, 0xc6b498, 'matte', 36);
  // Decorative low stone inner balustrade curbing with openings for station stairs
  const curbCount = 32;
  for (let i = 0; i < curbCount; i++) {
    const a = (i * TAU) / curbCount;
    // Leave wide plaza entrance on the southern station side (around a = PI/2)
    if (Math.sin(a) > 0.78) continue;
    const rad = r * 0.775;
    batch.box(Math.cos(a) * rad, 0.42, Math.sin(a) * rad, 0.22, 0.24, 0.56, p.stone, 'matte', [0, -a, 0]);
    if (i % 4 === 0) {
      batch.box(Math.cos(a) * rad, 0.58, Math.sin(a) * rad, 0.28, 0.14, 0.28, p.cream, 'matte', [0, -a, 0]);
    }
  }

  // Raised Upper Citadel Acropolis Terrace (gives dramatic Laputa multi-tier elevation!)
  const acropR = r * 0.44;
  const acropZ = -r * 0.14;
  const acropH = 0.86;
  batch.cylinder(0, 0.28 + acropH * 0.5, acropZ, acropR, acropR * 1.08, acropH, p.stone, 'matte', 24);
  batch.cylinder(0, 0.28 + acropH + 0.05, acropZ, acropR * 1.03, acropR * 1.03, 0.12, p.cream, 'matte', 24);
  batch.cylinder(0, 0.28 + acropH + 0.11, acropZ, acropR * 0.96, acropR * 0.96, 0.05, 0x8ea962, 'matte', 24);

  // Stone buttress pilasters & parapet wall ringing the Upper Citadel
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    if (Math.sin(a) > 0.72) continue; // front grand staircase opening
    const px = Math.cos(a) * acropR * 1.01;
    const pz = acropZ + Math.sin(a) * acropR * 1.01;
    batch.box(px, 0.28 + acropH * 0.5, pz, 0.24, acropH + 0.04, 0.26, p.shadow, 'matte', [0, -a, 0]);
    batch.box(px, 0.28 + acropH + 0.22, pz, 0.18, 0.26, 0.45, p.stone, 'matte', [0, -a, 0]);
  }
  // Grand monumental stone staircase descending from Upper Citadel to Town Plaza
  const steps = 6;
  for (let s = 0; s < steps; s++) {
    const frac = s / (steps - 1);
    const sy = 0.34 + (1 - frac) * (acropH - 0.08);
    const sz = acropZ + acropR * 0.96 + frac * 1.15;
    batch.box(0, sy * 0.5 + 0.14, sz, 1.38 + frac * 0.36, sy - 0.1, 0.28, s % 2 ? p.stone : p.cream, 'matte');
  }
  // Flanking staircase stone railings + twin warm brass lamps
  for (const side of [-1, 1]) {
    batch.rod(
      [side * 0.78, 0.32 + acropH + 0.28, acropZ + acropR * 0.94],
      [side * 0.94, 0.58, acropZ + acropR * 0.96 + 1.2],
      0.08,
      p.stone
    );
    lantern(batch, side * 0.98, 0.28, acropZ + acropR * 0.96 + 1.28, 0.76);
  }

  // Perimeter circular railway track
  const local = { ...def, pos: [0, 0, 0] };
  layRails(batch, stationArc(local, 0, TAU));

  // Grand Railway Station Complex along the southern promenade
  const grand = def.id === 0;
  const width = grand ? 4.4 : 2.95;
  const z = r * 0.64;
  const y = 1.48;
  batch.box(0, 0.24, z, width + 0.46, 0.32, 1.28, p.stone);
  batch.box(0, 0.41, z, width + 0.5, 0.09, 1.34, p.cream);
  // Ticket booth house integrated into center-back of station platform
  batch.box(0, 0.88, z - 0.32, width * 0.46, 0.94, 0.56, p.cream);
  batch.box(0, 0.92, z - 0.02, width * 0.28, 0.38, 0.05, p.glass, 'light');
  for (const x of [-width * 0.44, -width * 0.16, width * 0.16, width * 0.44]) {
    for (const dz of [-0.42, 0.42]) {
      batch.box(x, 0.92, z + dz, 0.1, 1.12, 0.1, p.wood);
      batch.rod([x, 1.12, z + dz], [x - Math.sign(x || 1) * 0.26, 1.44, z + dz], 0.042, p.wood);
    }
  }
  for (const side of [-1, 1]) {
    batch.box(0, y + 0.14, z + side * 0.32, width + 0.36, 0.1, 0.76, grand ? p.copper : p.tile, 'metal', [
      side * 0.32,
      0,
      0
    ]);
    batch.box(0, y + 0.01, z + side * 0.69, width + 0.38, 0.13, 0.06, p.wood);
  }
  batch.box(0, y + 0.31, z, width + 0.4, 0.08, 0.14, p.brass, 'metal');
  // Station benches, cargo crates, and warm iron lamps
  for (const bx of [-width * 0.34, width * 0.34]) {
    batch.box(bx, 0.58, z + 0.15, 0.64, 0.08, 0.24, p.wood);
    batch.box(bx, 0.72, z + 0.04, 0.64, 0.22, 0.05, p.wood);
  }
  batch.box(-width * 0.52, 0.58, z - 0.22, 0.32, 0.32, 0.32, 0x9b6b3e);
  batch.box(-width * 0.52, 0.85, z - 0.22, 0.22, 0.22, 0.22, 0xb8814a);
  lantern(batch, -width * 0.6, 0.22, z + 0.2, 0.96);
  lantern(batch, width * 0.6, 0.22, z + 0.2, 0.96);
  // Brass station name plaque
  batch.box(0, 1.32, z + 0.48, 1.05, 0.24, 0.05, p.iron);
  for (const x of [-0.28, 0, 0.28]) batch.box(x, 1.33, z + 0.51, 0.14, 0.04, 0.025, p.brass, 'metal');
}

function satelliteIslets(root, def, rand, animate) {
  // 2-3 smaller tethered Laputa satellite floating rocks hovering around the underside!
  const r = def.radius;
  const count = def.id === 0 ? 3 : 2;
  const shard = new THREE.IcosahedronGeometry(1, 1);

  for (let s = 0; s < count; s++) {
    const a = def.id * 1.45 + s * ((TAU / count) + 0.35) + 0.6;
    const dist = r * (0.94 + 0.18 * rand());
    const sy = -r * (0.48 + 0.32 * rand()) - s * 0.8;
    const sr = 0.78 + rand() * 0.58;

    const satBatch = new Miniature();
    // Craggy underside cone + mossy cap + tiny pine/blossom tree + hanging vine
    satBatch.piece(shard, [0, -sr * 0.55, 0], [sr * 0.92, sr * 1.45, sr * 0.88], rock[s % rock.length]);
    satBatch.piece(shard, [sr * 0.28, -sr * 0.9, -sr * 0.15], [sr * 0.48, sr * 0.85, sr * 0.44], warmCliff[s % 4]);
    satBatch.cylinder(0, sr * 0.16, 0, sr * 0.98, sr * 0.84, sr * 0.38, turf[s % turf.length], 'matte', 10);
    // Tiny shrub or crystal/sakura tuft atop satellite rock
    const isBlossom = def.theme === 'teahouse' || def.theme === 'greenhouse';
    satBatch.rod([0, sr * 0.3, 0], [0.05, sr * 1.05, 0], sr * 0.09, p.wood);
    satBatch.oval(
      0.06,
      sr * 1.25,
      0,
      sr * 0.52,
      sr * 0.45,
      sr * 0.48,
      isBlossom ? 0xf2a7b8 : p.pine
    );
    // Dangling root vine beneath satellite rock
    satBatch.rod([sr * 0.25, -sr * 0.7, 0], [sr * 0.12, -sr * 2.1, sr * 0.08], 0.032, 0x677f48);
    satBatch.rod([-sr * 0.22, -sr * 0.6, sr * 0.15], [-sr * 0.3, -sr * 1.8, sr * 0.22], 0.028, p.wood);

    const sat = satBatch.build();
    const sx = Math.cos(a) * dist;
    const sz = Math.sin(a) * dist;
    sat.position.set(sx, sy, sz);
    root.add(sat);

    // Dark iron anchor chain linking the satellite rock back to the mother mountain cliff!
    const chain = new Miniature();
    const anchor = [Math.cos(a) * r * 0.68, sy + sr * 1.35, Math.sin(a) * r * 0.68];
    const target = [sx, sy + sr * 0.25, sz];
    const mid = [
      (anchor[0] + target[0]) * 0.5,
      (anchor[1] + target[1]) * 0.5 - 0.45,
      (anchor[2] + target[2]) * 0.5
    ];
    chain.rod(anchor, mid, 0.035, p.iron, 'metal');
    chain.rod(mid, target, 0.035, p.iron, 'metal');
    root.add(chain.build());

    const phase = def.id * 1.7 + s * 2.3;
    animate.push((t) => {
      sat.position.y = sy + Math.sin(t * 0.95 + phase) * 0.22;
      sat.rotation.y = Math.sin(t * 0.25 + phase) * 0.08;
    });
  }
}

function hangingGarden(batch, root, def, rand, animate) {
  const r = def.radius,
    sway = new Miniature();
  for (let i = 0; i < 52; i++) {
    const a = (TAU * i) / 52 + rand() * 0.08,
      rr = r * (0.99 + 0.045 * Math.sin(a * 5 + def.id));
    const x = Math.cos(a) * rr,
      z = Math.sin(a) * rr;
    batch.oval(
      x,
      -0.38 - rand() * 0.22,
      z,
      0.22 + rand() * 0.28,
      0.15 + rand() * 0.2,
      0.24 + rand() * 0.22,
      [p.moss, p.leaf, 0x627943][i % 3]
    );
    const len = 1.1 + rand() * 3.6,
      n = 5 + Math.floor(rand() * 4);
    let prev = [x, -0.42, z];
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const pt = [
        x * (1 - 0.075 * t) + 0.16 * Math.sin(i + t * 4),
        -0.42 - t * len,
        z * (1 - 0.075 * t) + 0.16 * Math.sin(3 * t + i * 0.6)
      ];
      sway.rod(prev, pt, 0.038 * (1 - 0.5 * t), i % 4 ? p.wood : 0x698047);
      if (i % 3 !== 0) {
        const sign = k % 2 ? 1 : -1;
        sway.oval(
          pt[0] + sign * 0.12,
          pt[1] - 0.07,
          pt[2],
          0.16,
          0.22,
          0.06,
          [0x5f814b, 0x80974d, 0x517852][(i + k) % 3],
          undefined,
          [0.15, a, sign * 0.58]
        );
      }
      prev = pt;
    }
  }
  const ivy = sway.build();
  root.add(ivy);
  animate.push((t) => {
    ivy.rotation.y = 0.01 * Math.sin(t * 1.05 + def.id);
    ivy.position.x = 0.03 * Math.sin(t * 0.88 + def.id);
  });

  // Wildflower clusters & decorative hedges bordering the mid-terrace promenade
  for (let i = 0; i < 82; i++) {
    const a = rand() * TAU,
      rad = r * (0.56 + rand() * 0.19),
      x = Math.cos(a) * rad,
      z = Math.sin(a) * rad;
    if (z > r * 0.35 && Math.abs(x) < 2.6) continue;
    const h = 0.15 + rand() * 0.15;
    batch.rod([x, 0.24, z], [x + 0.04, h + 0.24, z], 0.017, p.leaf);
    batch.oval(x + 0.04, h + 0.24, z, 0.075, 0.055, 0.07, i % 3 === 0 ? 0xffe49c : i % 3 === 1 ? 0xf2aec0 : 0xa5e6ff);
  }
}

function waterfall(r, angle, width, drop) {
  const positions = [],
    uv = [],
    indices = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26,
      reach = r * (1.005 + 0.12 * (1 - Math.exp(-t * 14))) + 0.42 * t;
    const half = width * (0.62 + 0.45 * Math.sin(t * Math.PI) + t * 0.72);
    for (const side of [-1, 1]) {
      const edge = side * half;
      positions.push(
        Math.cos(angle) * reach - Math.sin(angle) * edge,
        -0.08 - drop * Math.pow(t, 1.28),
        Math.sin(angle) * reach + Math.cos(angle) * edge
      );
      uv.push(side === 1 ? 1 : 0, t);
    }
    if (i) {
      const j = i * 2;
      indices.push(j - 2, j - 1, j, j - 1, j + 1, j);
    }
  }
  const geo = surface(positions, indices);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geo, waterfallMaterial);
  mesh.renderOrder = 2;
  return mesh;
}

export class SkyArchipelago {
  constructor(scene) {
    this.scene = scene;
    this.islands = [];
    this.pickMeshes = [];
    this.animations = [];
    const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });

    const waterfallSpecs = {
      0: [0.92, 0.56, 15.8],
      2: [0.46, 0.44, 14.2],
      3: [2.25, 0.42, 13.5],
      5: [1.18, 0.45, 16.5],
      6: [1.94, 0.68, 16.2]
    };

    for (const def of ISLAND_DEFS) {
      const root = new THREE.Group(),
        batch = new Miniature(),
        rand = seeded(4908 + def.id * 715);

      mountain(batch, def, rand);
      stoneApron(batch, def);
      hangingGarden(batch, root, def, rand, this.animations);
      batch.build(root);

      satelliteIslets(root, def, rand, this.animations);
      root.add(buildLandmark(def, this.animations));

      const fall = waterfallSpecs[def.id];
      if (fall) root.add(waterfall(def.radius, ...fall));

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(def.radius * 1.035, def.radius * 1.08, 72),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.28;
      root.add(halo);

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(def.radius * 1.06, def.radius * 1.06, 9.0, 24),
        hitMaterial
      );
      hit.position.y = 2.4;
      hit.userData.islandId = def.id;
      root.add(hit);
      this.pickMeshes.push(hit);

      root.position.set(...def.pos);
      scene.add(root);

      const dockPos = root.position.clone().add(new THREE.Vector3(0, railHeight, def.radius * 0.94));
      const labelPos = root.position.clone().add(new THREE.Vector3(0, 0, -def.radius * 0.14));
      this.islands.push({ ...def, root, halo, dockPos, labelPos, baseY: def.pos[1] });
    }
  }
  getIsland(id) {
    return this.islands[id];
  }
  setHighlight(selectedId, hoveredId) {
    for (const { id, halo } of this.islands) {
      halo.visible = id === selectedId || id === hoveredId;
      halo.material.color.setHex(id === selectedId ? 0x62f4d8 : 0xf6c96e);
      halo.material.opacity = id === selectedId ? 0.86 : 0.62;
    }
  }
  setWindowGlow(intensity) {
    setLampGlow(intensity);
  }
  update(dt, time) {
    for (const animate of this.animations) animate(time);
  }
}
