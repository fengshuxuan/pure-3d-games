import * as THREE from 'three';
import { TAU, lerp, randomFrom, lantern, plinth } from './craft.js';

function leaf(d, start, tip, width, angle, swatch, tint) {
  const dx = Math.cos(angle) * width,
    dz = Math.sin(angle) * width;
  d.patch(
    swatch,
    2,
    3,
    (u, v) => {
      const spread = (2 * u - 1) * Math.sin(Math.PI * v);
      return [
        lerp(start[0], tip[0], v) + dx * spread,
        lerp(start[1], tip[1], v) + 0.035 * Math.sin(Math.PI * v) * (1 - Math.abs(2 * u - 1)),
        lerp(start[2], tip[2], v) + dz * spread
      ];
    },
    tint
  );
}

function willow(d, fronds, rng) {
  const fork = [-0.1, 1.36, 0.02];
  d.beam('wood', [0.21, 0.28, -0.09], [0.08, 0.82, -0.04], 0.18, 0.14);
  d.beam('wood', [0.08, 0.82, -0.04], fork, 0.14, 0.1);
  for (let k = 0; k < 7; k++) {
    const a = (k * TAU) / 7 + 0.27,
      ca = Math.cos(a),
      sa = Math.sin(a);
    const arm = [ca * 0.43, 1.81 + rng() * 0.2, sa * 0.43],
      end = [ca * 0.71, arm[1] - 0.04, sa * 0.71];
    d.beam('wood', fork, arm, 0.095, 0.053);
    d.beam('wood', arm, end, 0.053, 0.017);
    for (let j = 0; j < 8; j++) {
      const b = a + (rng() - 0.5) * 0.78,
        reach = 0.56 + rng() * 0.49,
        drop = 0.72 + rng() * 0.68;
      const tone = [0xdef2a0, 0xbad99a, 0x9ac98a, 0xe7eeb3][j % 4];
      const strand = (t) => {
        const r = lerp(0.26, reach, Math.sin(t * Math.PI * 0.54));
        return [
          Math.cos(b) * r + 0.09 * t * t,
          arm[1] + 0.21 * Math.sin(Math.PI * t) - drop * t ** 1.7,
          Math.sin(b) * r
        ];
      };
      fronds.path(
        'leaf',
        Array.from({ length: 7 }, (_, i) => strand(i / 6)),
        0.012,
        tone,
        4
      );
      for (let s = 0; s < 8; s++) {
        const t = 0.06 + s * 0.116,
          p = strand(t),
          q = strand(Math.min(1, t + 0.17));
        const sign = s % 2 ? 1 : -1;
        q[0] += 0.085 * Math.sin(b) * sign;
        q[2] -= 0.085 * Math.cos(b) * sign;
        leaf(fronds, p, q, 0.034 + rng() * 0.018, b + 0.6, 'leaf', tone);
      }
    }
  }
}

function maple(d, rng) {
  const fork = [0.16, 1.12, -0.09];
  d.beam('wood', [0, 0.28, 0], fork, 0.145, 0.106);
  d.beam('wood', fork, [0.07, 1.99, 0.03], 0.106, 0.033);
  for (let k = 0; k < 8; k++) {
    const a = 2.39996 * k,
      spread = k === 7 ? 0.1 : 0.32 + 0.31 * (1 - k / 8);
    const cx = Math.cos(a) * spread,
      cz = Math.sin(a) * spread,
      cy = 1.48 + 0.088 * k;
    d.beam('wood', [0.1, 1.03 + 0.081 * k, 0], [cx, cy, cz], 0.056, 0.023);
    for (let j = 0; j < 30; j++) {
      const b = TAU * rng(),
        r = Math.sqrt(rng()) * 0.54;
      const x = cx + r * Math.cos(b),
        z = cz + r * Math.sin(b),
        y = cy + 0.14 * (1 - r / 0.54) + 0.15 * rng();
      const size = 0.11 + 0.105 * rng(),
        tint = [0xffe68a, 0xd99691, 0xffc097, 0xd56264, 0xffebc1][j % 5];
      // Five serrated points form each palmate maple spray.
      d.patch(
        'maple',
        10,
        1,
        (u, v) => {
          const angle = u * TAU + b,
            radius = v * (Math.round(u * 10) % 2 ? 0.43 : 1) * size;
          return [
            x + radius * Math.cos(angle),
            y + radius * (0.43 * Math.sin(angle) - 0.42),
            z + radius * Math.sin(angle)
          ];
        },
        tint
      );
    }
  }
}

function bamboo(d, rng) {
  for (let k = 0; k < 8; k++) {
    const x = (rng() - 0.5) * 1.05,
      z = (rng() - 0.5) * 0.88,
      h = 1.25 + rng() * 1.42,
      lean = (rng() - 0.5) * 0.49;
    const stem = (t) => [x + t * t * lean, 0.31 + t * h, z + t * 0.11];
    d.beam('leaf', stem(0), stem(1), 0.044, 0.025, 7, 0x79c385);
    for (let j = 1; j < 8; j++) {
      const p = stem(j / 8),
        q = [p[0], p[1] + 0.026, p[2]];
      d.beam('leaf', p, q, 0.048 - j * 0.002, 0.046 - j * 0.002, 7, 0xd7edac);
      if (j < 3) continue;
      const a = k * 2.4 + j * 2,
        tip = [p[0] + 0.34 * Math.cos(a), p[1] + 0.18, p[2] + 0.34 * Math.sin(a)];
      d.beam('leaf', p, tip, 0.017, 0.007, 5);
      for (let n = 0; n < 4; n++) {
        const b = a + (n - 1.5) * 0.61;
        leaf(
          d,
          tip,
          [tip[0] + 0.31 * Math.cos(b), tip[1] - 0.15 + n * 0.05, tip[2] + 0.31 * Math.sin(b)],
          0.043,
          b + Math.PI / 2,
          'leaf',
          n % 2 ? 0x94d09b : 0xc5e3a0
        );
      }
    }
  }
}

function scholarStone(d, snow) {
  // Bevel an irregular limestone profile with two through-holes.
  const shape = new THREE.Shape();
  shape.moveTo(-0.26, 0);
  shape.bezierCurveTo(-0.34, 0.22, -0.05, 0.31, -0.26, 0.52);
  shape.bezierCurveTo(-0.44, 0.81, -0.12, 1.06, 0.08, 0.85);
  shape.bezierCurveTo(0.19, 0.73, 0.26, 1.02, 0.32, 0.77);
  shape.bezierCurveTo(0.4, 0.58, 0.11, 0.48, 0.18, 0.32);
  shape.quadraticCurveTo(0.32, 0.13, 0.24, 0);
  shape.closePath();
  for (const [x, y, rx, ry] of [
    [-0.075, 0.65, 0.1, 0.125],
    [0.048, 0.31, 0.078, 0.092]
  ]) {
    const hole = new THREE.Path();
    hole.absellipse(x, y, rx, ry, 0, TAU, true, 0.28);
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelSize: 0.026,
    bevelThickness: 0.035,
    bevelSegments: 2,
    curveSegments: 6
  });
  const pos = g.attributes.position;
  const start = d.positions.length / 3;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    d.vertex([x - 0.7 + 0.08 * Math.sin(y * 6), y + 0.31, z + 0.12], 'stone', 0.5 + x, y, 0xc3d3c9);
    d.indices.push(start + i);
  }
  g.dispose();
  snow.oval('snow', -0.84, 1.192, 0.23, 0.119, 0.034, 0.12);
  snow.oval('snow', -0.48, 1.11, 0.22, 0.069, 0.028, 0.105);
}

export function garden(d, snow, fronds, cell) {
  plinth(d, true);
  scholarStone(d, snow);
  const rng = randomFrom(cell.seed + 0.123);
  if (cell.variant === 0) willow(d, fronds, rng);
  else if (cell.variant === 1) maple(d, rng);
  else bamboo(d, rng);
}

function blossom(d, x, y, z, r) {
  d.beam('leaf', [x, 0.016, z], [x, y, z], 0.012, 0.009, 5);
  for (let layer = 0; layer < 2; layer++)
    for (let j = 0; j < 8 - layer * 2; j++) {
      const a = (j * TAU) / (8 - layer * 2) + layer * 0.39;
      d.patch(
        'petal',
        4,
        5,
        (u, v) => {
          const radial = r * (layer ? 0.55 : 0.92) * v,
            spread = (u - 0.5) * r * Math.sin(Math.PI * v) * 0.9;
          return [
            x + Math.cos(a) * radial - Math.sin(a) * spread,
            y +
              r *
                ((layer ? 0.91 : 0.55) * v * v +
                  0.16 * Math.sin(Math.PI * v) +
                  0.15 * Math.abs(2 * u - 1) * Math.sin(Math.PI * v)),
            z + Math.sin(a) * radial + Math.cos(a) * spread
          ];
        },
        layer ? 0xfff8ef : 0xffbbc5
      );
    }
  d.oval('gold', x, y + 0.046, z, r * 0.23, 0.033, r * 0.23);
}

export function lotus(d, cell) {
  const rng = randomFrom(cell.seed + 0.43);
  // Keep a narrow mooring down the middle of the lotus tile.
  for (let j = 0; j < 8; j++) {
    const a = (j * TAU) / 8 + 0.22,
      dist = 0.62 + 0.37 * rng(),
      rad = 0.19 + 0.16 * rng();
    const x = Math.cos(a) * dist,
      z = Math.sin(a) * dist,
      y = 0.029 + 0.034 * rng(),
      notch = rng() * TAU;
    d.patch(
      'leaf',
      17,
      3,
      (u, v) => {
        const b = notch + 0.14 + u * (TAU - 0.34),
          r = rad * v * (1 + 0.055 * Math.sin(b * 5));
        return [
          x + r * Math.cos(b),
          y + 0.033 * v * v + 0.012 * Math.cos(4 * b) * v,
          z + r * Math.sin(b)
        ];
      },
      j % 2 ? 0x91c393 : 0xb7d998
    );
    if (j % 3 === 0) blossom(d, x + 0.07, y + 0.14, z, 0.18 + rng() * 0.04);
  }
  for (let j = 0; j < 10; j++) {
    const x = -0.82 + rng() * 0.24,
      z = 0.46 + rng() * 0.33,
      h = 0.24 + rng() * 0.36;
    const tip = [x + 0.08 * rng(), h, z + 0.14 * rng()];
    leaf(d, [x, 0.01, z], tip, 0.024, j, 'leaf', 0xc7c78e);
    if (j % 3 === 0) d.oval('wood', ...tip, 0.024, 0.065, 0.024);
  }
}

export function sampan(d) {
  const hull = (t, v, side) => {
    const z = t * 0.91,
      wide = 0.055 + 0.245 * (1 - t * t),
      sheer = 0.15 + 0.17 * Math.abs(t) ** 2.5;
    return [side * wide * lerp(0.48, 1, v), lerp(-0.055 + 0.14 * t * t, sheer, v), z];
  };
  for (const side of [-1, 1]) {
    d.patch('boat', 16, 4, (u, v) => hull(2 * u - 1, v, side), 0xffe0af, side > 0);
    d.path(
      'wood',
      Array.from({ length: 17 }, (_, i) => hull(i / 8 - 1, 1, side)),
      0.025,
      0xffe2ae
    );
  }
  d.patch(
    'wood',
    6,
    16,
    (u, v) => {
      const t = v * 2 - 1,
        p = hull(t, 0.75, 1);
      return [(u * 2 - 1) * p[0], p[1] - 0.024, p[2]];
    },
    0xcbb599,
    true
  );
  for (const end of [-1, 1])
    d.quad('boat', hull(end, 0, -1), hull(end, 0, 1), hull(end, 1, -1), hull(end, 1, 1));
  const arch = (u, z) => {
    const a = u * Math.PI;
    return [0.285 * Math.cos(a), 0.145 + 0.37 * Math.sin(a), z];
  };
  d.patch('woven', 16, 5, (u, v) => arch(u, lerp(-0.37, 0.39, v)), 0xd7d7c4);
  for (let i = 0; i < 6; i++) {
    const z = lerp(-0.38, 0.4, i / 5);
    d.path(
      'boat',
      Array.from({ length: 13 }, (_, j) => arch(j / 12, z)),
      0.016,
      0xbfa485,
      5
    );
  }
  d.beam('wood', [0.21, 0.25, 0.5], [0.45, 0.07, 1.05], 0.025, 0.018, 6);
  d.beam('boat', [0.45, 0.07, 1.05], [0.55, 0.025, 1.22], 0.049, 0.036, 5);
  d.beam('wood', [0, 0.25, -0.68], [0, 0.62, -0.68], 0.022);
  d.beam('wood', [0, 0.61, -0.68], [0.13, 0.61, -0.68], 0.018);
  lantern(d, 0.12, 0.61, -0.68, 0.64);
}
