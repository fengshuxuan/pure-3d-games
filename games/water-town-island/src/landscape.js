import * as THREE from 'three';
import { Draft, TAU, lerp, randomFrom } from './craft.js';
import { createCloudMaterial, createWaterfallMaterial } from './shaders.js';

const falls = [
  { angle: 1.97, width: 2.1, drop: 7.9 },
  { angle: 0.53, width: 1.65, drop: 6.9 },
  { angle: 0.35, width: 0.66, drop: 6.6 }
];
const rim = (a) =>
  11.77 +
  0.33 * Math.cos(6 * a) +
  0.29 * Math.sin(3 * a + 0.2) +
  0.18 * Math.cos(7 * a + 0.4) +
  0.12 * Math.sin(13 * a);
const radial = (a, r, y) => [r * Math.cos(a), y, r * Math.sin(a)];
function notch(a) {
  let cut = 0;
  for (const f of falls) {
    const diff = Math.abs(Math.atan2(Math.sin(a - f.angle), Math.cos(a - f.angle))) * rim(a);
    cut = Math.max(cut, 1 - THREE.MathUtils.smoothstep(diff, f.width * 0.46, f.width * 0.62 + 0.14));
  }
  return cut;
}

function mountain(craft, snow) {
  const d = new Draft(),
    n = 168;
  const strata = [
    [-0.31, -0.27, 'stone', 0xb9c2aa],
    [0.08, 0.17, 'moss', 0xe3e6c4],
    [0.53, 0.43, 'moss', 0xffffdb],
    [0.92, 0.18, 'cliff', 0xe5e6ce],
    [0.87, -0.49, 'cliff', 0xbcc4b3],
    [0.43, -0.77, 'cliff', 0xacbcb2],
    [0.54, -1.06, 'cliff', 0xd2d4bd],
    [0.1, -1.92, 'cliff', 0xaebdb6],
    [-0.69, -2.64, 'cliff', 0xbfc4ac],
    [-0.45, -2.83, 'cliff', 0x91a59e],
    [-1.85, -3.83, 'cliff', 0x9aafa7],
    [-3.9, -5.16, 'cliff', 0x899e9b],
    [-7.2, -6.45, 'cliff', 0x829a99],
    [-11.3, -7.12, 'cliff', 0x678589]
  ];
  function edge(a, j) {
    const [offset, h] = strata[j],
      cut = notch(a);
    const flute = 0.3 * Math.sin(17 * a + 0.7) + 0.16 * Math.cos(31 * a) + 0.08 * Math.sin(57 * a);
    const fold = Math.sin(8 * a + 0.5) * 0.34 + Math.sin(19 * a) * 0.19;
    const r = Math.max(0.12, rim(a) + offset + flute * Math.min(j * 0.19, 1.7));
    const y =
      j <= 3
        ? lerp(h + 0.11 * Math.sin(14 * a) + 0.055 * Math.cos(23 * a), -0.13 - j * 0.009, cut)
        : h + fold * Math.min(1.8, j * 0.17) + 0.11 * Math.sin(4 * a + j * 0.47);
    return radial(a, r, y);
  }
  for (let j = 0; j < strata.length - 1; j++) {
    const s = strata[j + 1][2];
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n,
        b = ((i + 1) * TAU) / n;
      const tint = new THREE.Color(strata[j + 1][3]).multiplyScalar(
        0.95 + 0.07 * Math.sin(17 * a) + 0.06 * Math.cos(31 * a)
      );
      d.quad(s, edge(a, j), edge(b, j), edge(a, j + 1), edge(b, j + 1), tint.getHex());
      if (j === 1 && notch((a + b) * 0.5) < 0.15) {
        const cap = (angle, v) => {
          const p = edge(angle, 1),
            q = edge(angle, 2);
          return [lerp(p[0], q[0], v), lerp(p[1], q[1], v) + 0.016, lerp(p[2], q[2], v)];
        };
        snow.quad('snow', cap(a, 0.09), cap(b, 0.09), cap(a, 0.96), cap(b, 0.96));
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const keel = [-0.28, -7.68, 0.16];
    d.quad(
      'cliff',
      edge((i * TAU) / n, strata.length - 1),
      edge(((i + 1) * TAU) / n, strata.length - 1),
      keel,
      keel,
      0x788f91
    );
  }
  // Buttresses grow out of the terraces. Unequal ledges narrow into hanging teeth.
  const rng = randomFrom(0.82);
  for (let k = 0; k < 17; k++) {
    const a = (k * TAU) / 17 + 0.07 * rng(),
      r = 6.3 + rng() * 2.0;
    const cx = r * Math.cos(a),
      cz = r * Math.sin(a),
      length = 2.4 + 3 * rng(),
      width = 1.35 + rng();
    const spine = (u, v) => {
      const b = TAU * u + a,
        taper = (1 - v) ** 0.79;
      const rad = width * taper * (1 + 0.16 * Math.sin(3 * b) + 0.13 * Math.cos(5 * b));
      return [
        cx + rad * Math.cos(b) - v * 0.77 * Math.cos(a),
        -2.45 - v * length + 0.2 * taper * Math.cos(b * 3),
        cz + rad * Math.sin(b) - v * 0.77 * Math.sin(a)
      ];
    };
    d.patch('cliff', 9, 5, spine, 0x8faaa4);
  }
  return d.mesh(craft);
}

function waterSurface(material) {
  const p = [0, 0, 0],
    indices = [],
    n = 168;
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n;
    p.push(...radial(a, rim(a) + 0.12 + 0.49 * notch(a), 0));
    indices.push(0, 1 + ((i + 1) % n), 1 + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(indices);
  return new THREE.Mesh(g, material);
}

function waterfallSheets() {
  const positions = [],
    uvs = [],
    indices = [];
  for (const f of falls) {
    const start = positions.length / 3,
      cols = 12,
      rows = 24;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const t = j / rows,
          u = i / cols;
        const width = f.width * (1 - 0.12 * Math.sin(t * Math.PI) + 0.2 * t * t);
        const a = f.angle + ((u - 0.5) * width) / rim(f.angle);
        const r =
          rim(a) +
          0.04 +
          1.48 * (1 - Math.exp(-6.3 * t)) +
          0.31 * t +
          0.047 * Math.sin(19 * u + t * 4) * t;
        positions.push(...radial(a, r, 0.025 - f.drop * t ** 2.32));
        uvs.push(u, 1 - t);
        if (!i || !j) continue;
        const q = start + j * (cols + 1) + i;
        indices.push(q - cols - 2, q - 1, q - cols - 1, q - cols - 1, q - 1, q);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const mesh = new THREE.Mesh(g, createWaterfallMaterial());
  mesh.renderOrder = 2;
  mesh.layers.set(1);
  return mesh;
}

function cloudBanks() {
  // One batched set of camera-facing washes. The last attribute distinguishes
  // rising spray at the actual foot of each fall from broad distant cloud banks.
  const pos = [],
    uv = [],
    data = [],
    indices = [],
    rng = randomFrom(0.419);
  function wash(x, y, z, w, h, phase, spray) {
    const i = pos.length / 3;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1]
    ]) {
      pos.push(x, y, z);
      uv.push(u, v);
      data.push(w, h, phase, spray);
    }
    indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  }
  for (let k = 0; k < 64; k++) {
    const a = k * 2.39996,
      r = 11 + rng() * 48;
    wash(
      Math.cos(a) * r,
      -9 - rng() * 5,
      Math.sin(a) * r,
      9 + rng() * 16,
      1.8 + rng() * 3.5,
      TAU * rng(),
      0
    );
  }
  for (const f of falls)
    for (let i = 0; i < 9; i++) {
      const a = f.angle + (rng() - 0.5) * f.width * 0.1,
        r = rim(a) + 1.72 + rng() * 0.9;
      wash(
        r * Math.cos(a),
        -f.drop - 0.38 + rng() * 0.55,
        r * Math.sin(a),
        1.5 + rng() * 1.7,
        1 + rng() * 1.4,
        (TAU * i) / 9,
        1
      );
    }
  const g = new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('wash', new THREE.Float32BufferAttribute(data, 4));
  const mesh = new THREE.Mesh(g, createCloudMaterial());
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.layers.set(1);
  return mesh;
}

function distantPeaks() {
  const p = [],
    color = [],
    indices = [],
    rng = randomFrom(0.715);
  // Two broken ranges with mist showing between their suspended feet.
  for (let k = 0; k < 48; k++) {
    const a = k * 2.39996,
      r = 59 + (k % 2) * 33 + rng() * 11,
      w = 3 + rng() * 7,
      h = 3 + rng() * 10;
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      base = -11 - rng() * 8;
    const start = p.length / 3,
      cols = 16;
    const rings = [
      [0.05, -0.52],
      [0.54, -0.27],
      [1, 0],
      [0.77, 0.21],
      [0.44, 0.51],
      [0.2, 0.84],
      [0.025, 1]
    ];
    rings.forEach(([rad, y], j) => {
      for (let i = 0; i <= cols; i++) {
        const b = (i / cols) * TAU,
          aRad = rad * w * (1 + 0.17 * Math.sin(3 * b + k) + 0.11 * Math.cos(5 * b));
        p.push(
          x + aRad * Math.cos(b) + y * w * 0.33,
          base + y * h + 0.12 * h * rad * Math.sin(2 * b),
          z + aRad * Math.sin(b)
        );
        const shade = 0.65 + 0.22 * y + 0.065 * Math.cos(b);
        color.push(shade, shade, shade);
        if (j && i) {
          const n = start + j * (cols + 1) + i;
          indices.push(n - cols - 2, n - 1, n - cols - 1, n - cols - 1, n - 1, n);
        }
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

export function landscape(root, craft, snowMaterial, waterMaterial) {
  const caps = new Draft(),
    cliff = mountain(craft, caps);
  const snow = caps.mesh(snowMaterial),
    water = waterSurface(waterMaterial);
  const sheets = waterfallSheets(),
    clouds = cloudBanks(),
    peaks = distantPeaks();
  root.add(cliff, snow, water, sheets, clouds, peaks);
  return { water, sheets, clouds, peaks };
}
