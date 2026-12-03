import { TAU, lerp, lantern, plinth } from './craft.js';

// A rectangular xieshan changes from four hipped slopes to two gables at the
// break. Both the corner lift and the concave pitch are part of the surface.
function teahouseRoof(d, snow, y, w, depth, height) {
  const shoulder = 0.54,
    ridge = w * 0.56;
  const halfX = (t) => lerp(w, ridge, Math.min(t / shoulder, 1));
  const rise = (u, t) =>
    y + height * t ** 1.65 + 0.23 * w * Math.abs(u) ** 3 * Math.max(0, 1 - t / shoulder) ** 2;
  function slope(face, surface, flip) {
    d.patch('tile', 14, 10, surface, 0xffffff, flip);
    snow.patch(
      'snow',
      14,
      9,
      (u, v) => {
        const start = 0.075 + 0.035 * Math.sin(u * 22 + face);
        const p = surface(0.014 + u * 0.972, lerp(start, 0.997, v));
        p[1] += 0.022;
        return p;
      },
      0xffffff,
      flip
    );
    const rim = Array.from({ length: 13 }, (_, i) => surface(i / 12, 0));
    d.path('wood', rim, 0.039, 0xbca389);
    d.path(
      'tile',
      rim.map(([x, h, z]) => [x, h + 0.03, z]),
      0.035,
      0xc9d6d4
    );
  }
  for (const side of [-1, 1]) {
    slope(
      side,
      (u, t) => [(2 * u - 1) * halfX(t), rise(2 * u - 1, t), side * depth * (1 - t)],
      side < 0
    );
    slope(
      side + 3,
      (u, v) => {
        const k = v * shoulder,
          a = 2 * u - 1;
        return [side * halfX(k), rise(a, k), a * depth * (1 - k)];
      },
      side > 0
    );
    // Close the upper gable with a white plaster pediment under the ridge.
    d.patch(
      'chalk',
      1,
      5,
      (u, v) => {
        const t = lerp(shoulder, 1, v);
        return [side * (ridge - 0.018), rise(0, t) - 0.012, (2 * u - 1) * depth * (1 - t)];
      },
      0xfff4dd,
      side > 0
    );
    for (const end of [-1, 1]) {
      const hip = Array.from({ length: 8 }, (_, i) => {
        const t = (shoulder * i) / 7;
        return [side * halfX(t), rise(1, t) + 0.026, end * depth * (1 - t)];
      });
      d.path('tile', hip, 0.043, 0xc3d2d6);
    }
  }
  const ridgeLine = Array.from({ length: 11 }, (_, i) => {
    const u = i / 5 - 1;
    return [u * (ridge + 0.11), y + height + 0.04 + 0.09 * u ** 6, 0];
  });
  d.path('tile', ridgeLine, 0.056, 0xd5d7cd);
}

function pagodaRoof(d, snow, y, r, h) {
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6,
      b = ((i + 1) * TAU) / 6;
    const surface = (u, t) => {
      const rad = r * (1 - 0.94 * t);
      return [
        lerp(Math.sin(a), Math.sin(b), u) * rad,
        y + h * t ** 1.65 + 0.24 * r * Math.abs(2 * u - 1) ** 3 * (1 - t) ** 3,
        lerp(Math.cos(a), Math.cos(b), u) * rad
      ];
    };
    d.patch('tile', 8, 8, surface);
    snow.patch('snow', 8, 7, (u, v) => {
      const p = surface(0.018 + 0.964 * u, lerp(0.09 + 0.025 * Math.sin(u * 13), 1, v));
      p[1] += 0.02;
      return p;
    });
    d.path(
      'wood',
      Array.from({ length: 9 }, (_, k) => surface(k / 8, 0)),
      0.036 * r,
      0xc4aa87
    );
    d.path(
      'tile',
      Array.from({ length: 8 }, (_, k) => surface(0, k / 7)),
      0.034 * r,
      0xd4d4bc
    );
  }
}

function balcony(d, y, w, depth) {
  d.box('wood', 0, y, 0, 2 * w, 0.085, 2 * depth);
  const corners = [
    [-w, depth],
    [w, depth],
    [w, -depth],
    [-w, -depth]
  ];
  for (let k = 0; k < 4; k++) {
    const [x, z] = corners[k],
      [xx, zz] = corners[(k + 1) % 4];
    for (const h of [0.12, 0.28]) d.beam('wood', [x, y + h, z], [xx, y + h, zz], 0.031);
    for (let j = 0; j < 6; j++) {
      const u = j / 6,
        px = lerp(x, xx, u),
        pz = lerp(z, zz, u);
      d.beam('wood', [px * 0.96, y, pz * 0.96], [px, y + 0.29, pz], j ? 0.016 : 0.032);
    }
  }
}

function houseStory(d, y, w, depth, h, upper) {
  d.box(upper ? 'wood' : 'chalk', 0, y + h / 2, 0, 2 * w, h, 2 * depth);
  for (const side of [-1, 1]) {
    for (const x of [-w, w]) d.box('wood', x, y + h / 2, side * depth, 0.07, h, 0.075);
    for (const i of [-1, 1]) {
      d.box('window', i * w * 0.48, y + h * 0.54, side * (depth + 0.012), w * 0.59, h * 0.43, 0.024);
    }
    d.box('window', side * (w + 0.012), y + h * 0.53, 0, 0.025, h * 0.43, depth * 0.89);
    d.box('wood', 0, y + h * 0.27, side * (depth + 0.018), 1.72 * w, 0.045, 0.068);
  }
}

export function house(d, snow, cell, dockDirection) {
  plinth(d, false);
  const y = 0.37;
  if (cell.level < 3) {
    houseStory(d, y, 0.78, 0.62, 1.12, false);
    teahouseRoof(d, snow, 1.46, 1.09, 0.87, cell.level === 1 ? 0.78 : 0.37);
    lantern(d, 0.87, 1.6, 0.76, 0.93);
    if (cell.level === 2) {
      const floor = 1.87;
      houseStory(d, floor, 0.52, 0.43, 0.78, true);
      balcony(d, floor, 0.78, 0.65);
      teahouseRoof(d, snow, floor + 0.76, 0.91, 0.73, 0.64);
      lantern(d, -0.71, floor + 0.81, 0.66, 0.84);
    }
  } else {
    let base = y,
      apex = 0;
    for (let tier = 0; tier < cell.level; tier++) {
      const shrink = 1 - tier * 0.15,
        r = 0.92 * shrink,
        h = 1.05 * shrink;
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6,
          b = ((i + 1) * TAU) / 6;
        const wall = (u, v, offset = 0) => [
          lerp(Math.sin(a), Math.sin(b), u) * (r + offset),
          base + v * h,
          lerp(Math.cos(a), Math.cos(b), u) * (r + offset)
        ];
        d.patch(tier ? 'wood' : 'chalk', 1, 1, wall);
        d.patch('window', 1, 1, (u, v) => wall(0.16 + 0.68 * u, 0.25 + 0.51 * v, 0.012));
        d.beam('wood', wall(0, 0), wall(0, 1), 0.046 * shrink);
        if (tier === 0 && i % 2 === 0)
          lantern(d, 1.18 * Math.sin(a), base + h + 0.17, 1.18 * Math.cos(a), 0.85);
      }
      const roofH = tier === cell.level - 1 ? 0.77 * shrink : 0.58 * shrink;
      pagodaRoof(d, snow, base + h, 1.44 * shrink, roofH);
      apex = base + h + roofH;
      base += h + 0.29 * shrink;
    }
    d.beam('gold', [0, apex - 0.02, 0], [0, apex + 0.57, 0], 0.086, 0.008);
    for (let i = 0; i < 3; i++)
      d.oval('gold', 0, apex + i * 0.115, 0, 0.11 - i * 0.022, 0.061, 0.11 - i * 0.022);
  }
  if (dockDirection !== null) {
    const nx = Math.sin(dockDirection),
      nz = Math.cos(dockDirection);
    for (let i = 0; i < 4; i++) {
      const r = 1.12 + i * 0.11,
        p = [nx * r, 0.28 - i * 0.04, nz * r];
      d.beam(
        'boat',
        [p[0] - 0.33 * nz, p[1], p[2] + 0.33 * nx],
        [p[0] + 0.33 * nz, p[1], p[2] - 0.33 * nx],
        0.067,
        0.067,
        4
      );
    }
  }
}

export function bridge(d, snow) {
  const walk = (z) => 0.36 + 0.74 * Math.cos((Math.min(1, Math.abs(z) / 1.48) * Math.PI) / 2);
  const inner = (a) => [1.07 * Math.sin(a), -0.13 + 0.94 * Math.cos(a)];
  const outer = (a) => [1.28 * Math.sin(a), -0.13 + 1.19 * Math.cos(a)];
  const xyz = (x, [z, y]) => [x, y, z];
  // Independent wedge faces reveal the radial masonry joints around the opening.
  const stones = 17;
  for (let j = 0; j < stones; j++) {
    const start = -Math.PI / 2 + (Math.PI * j) / stones,
      end = start + Math.PI / stones;
    const tint = [0xeeead8, 0xc9d1cd, 0xdce0d7, 0xffffff][j % 4];
    for (const side of [-1, 1]) {
      d.patch(
        'stone',
        3,
        1,
        (u, v) => xyz(side * 0.52, (v ? outer : inner)(lerp(start + 0.003, end - 0.003, u))),
        tint,
        side > 0
      );
    }
    d.patch('stone', 3, 1, (u, v) => xyz(lerp(-0.52, 0.52, v), inner(lerp(start, end, u))), 0xbbc7bf);
  }
  for (const side of [-1, 1]) {
    d.patch(
      'stone',
      32,
      1,
      (u, v) => {
        const a = (u - 0.5) * Math.PI,
          [z, y] = outer(a);
        return [side * 0.5, lerp(y, walk(z), v), z];
      },
      0xe6e8df,
      side > 0
    );
    // Solid parapet sill, open balustrade and an unbroken curved handrail.
    for (const [offset, radius] of [
      [0.085, 0.06],
      [0.34, 0.045]
    ]) {
      const points = Array.from({ length: 25 }, (_, i) => {
        const z = lerp(-1.37, 1.37, i / 24);
        return [side * 0.51, walk(z) + offset, z];
      });
      d.path('stone', points, radius, 0xfff6df);
      if (offset > 0.3)
        snow.path(
          'snow',
          points.map(([x, y, z]) => [x, y + 0.035, z]),
          0.031
        );
    }
    for (let k = 0; k < 7; k++) {
      const z = lerp(-1.32, 1.32, k / 6),
        y = walk(z);
      d.box('stone', side * 0.51, y + 0.21, z, 0.1, 0.42, 0.1);
      d.oval('stone', side * 0.51, y + 0.43, z, 0.071, 0.096, 0.071);
      snow.oval('snow', side * 0.51, y + 0.48, z, 0.064, 0.052, 0.064);
    }
    d.box('stone', 0, 0.09, side * 1.29, 1.15, 0.51, 0.33);
    for (let j = 0; j < 3; j++)
      d.box('stone', 0, 0.29 - j * 0.037, side * (1.37 + j * 0.1), 1.09, 0.17, 0.13);
  }
  d.patch('stone', 1, 32, (u, v) => {
    const z = lerp(1.48, -1.48, v);
    return [lerp(-0.55, 0.55, u), walk(z), z];
  });
}
