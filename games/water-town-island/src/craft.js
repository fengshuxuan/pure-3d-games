import * as THREE from 'three';

export const TAU = 2 * Math.PI;
export const lerp = THREE.MathUtils.lerp;
export function randomFrom(seed) {
  let state = (seed * 2147483647) >>> 0;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// One painted atlas and its matching light mask let a whole building, boat or
// garden share a draw call. Each swatch has a padded border for mipmapping.
const swatches = [
  ['chalk', '#fff3d9'],
  ['tile', '#354554'],
  ['wood', '#794d35'],
  ['window', '#ffd48b'],
  ['stone', '#a6aaa0'],
  ['cliff', '#939f99'],
  ['moss', '#82a258'],
  ['lantern', '#e44930'],
  ['leaf', '#9cb968'],
  ['maple', '#da4d37'],
  ['boat', '#956442'],
  ['woven', '#37424a'],
  ['gold', '#dbad60'],
  ['petal', '#ffbdc9'],
  ['snow', '#edf6fb'],
  ['dark', '#48524e']
];
const slots = Object.fromEntries(swatches.map(([name], i) => [name, i]));
const TILE = 128,
  SIZE = 4 * TILE,
  PAD = 4;

export function createCraftMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const light = canvas.cloneNode();
  const ctx = canvas.getContext('2d'),
    glow = light.getContext('2d');
  glow.fillStyle = '#000';
  glow.fillRect(0, 0, SIZE, SIZE);
  const rand = randomFrom(0.37);
  swatches.forEach(([name, color], i) => {
    const x = (i % 4) * TILE,
      y = Math.floor(i / 4) * TILE;
    for (const c of [ctx, glow]) {
      c.save();
      c.translate(x, y);
      c.beginPath();
      c.rect(0, 0, TILE, TILE);
      c.clip();
    }
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, TILE, TILE);
    for (let k = 0; k < 1350; k++) {
      ctx.fillStyle = k % 2 ? 'rgba(255,249,225,.10)' : 'rgba(36,44,39,.075)';
      ctx.fillRect(rand() * TILE, rand() * TILE, 1 + rand() * 2, 1);
    }
    if (name === 'tile' || name === 'woven' || name === 'wood' || name === 'boat') {
      const pitch = name === 'tile' ? 10 : 5;
      for (let p = 0; p < TILE; p += pitch) {
        ctx.fillStyle = 'rgba(6,18,24,.32)';
        ctx.fillRect(p, 0, 2, TILE);
        ctx.fillStyle = 'rgba(214,224,210,.21)';
        ctx.fillRect(p + 2, 0, 1.5, TILE);
        if (name === 'woven' || name === 'tile') {
          ctx.fillStyle = 'rgba(12,20,20,.24)';
          ctx.fillRect(0, p * (name === 'tile' ? 1.7 : 1), TILE, 1.5);
        }
      }
    }
    if (name === 'cliff' || name === 'stone') {
      for (let j = 0; j < 20; j++) {
        const row = rand() * TILE;
        ctx.strokeStyle = 'rgba(40,62,60,.14)';
        ctx.beginPath();
        ctx.moveTo(0, row);
        ctx.bezierCurveTo(42, row - rand() * 10, 90, row + rand() * 12, TILE, row + 4);
        ctx.stroke();
      }
    }
    if (name === 'window') {
      glow.fillStyle = '#ff982f';
      glow.fillRect(0, 0, TILE, TILE);
      for (const c of [ctx, glow]) {
        c.strokeStyle = c === ctx ? '#563725' : '#040200';
        c.lineWidth = 9;
        c.strokeRect(6, 6, 116, 116);
        c.lineWidth = 4;
        for (const p of [29, 64, 99]) {
          c.beginPath();
          c.moveTo(p, 6);
          c.lineTo(p, 122);
          c.stroke();
        }
        for (const p of [28, 88, 102]) {
          c.beginPath();
          c.moveTo(6, p);
          c.lineTo(122, p);
          c.stroke();
        }
        for (const p of [46, 81]) {
          c.beginPath();
          c.moveTo(p, 31);
          c.lineTo(p + 17, 56);
          c.lineTo(p, 82);
          c.lineTo(p - 17, 56);
          c.closePath();
          c.stroke();
        }
      }
    }
    if (name === 'lantern') {
      glow.fillStyle = '#fb4617';
      glow.fillRect(0, 0, TILE, TILE);
      for (let j = 0; j < TILE; j += 16) {
        ctx.fillStyle = 'rgba(105,24,16,.3)';
        ctx.fillRect(j, 0, 2, TILE);
      }
    }
    if (name === 'chalk') {
      glow.fillStyle = '#393831';
      glow.fillRect(0, 0, TILE, TILE);
    }
    ctx.restore();
    glow.restore();
  });
  const maps = [canvas, light].map((c) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
  return new THREE.MeshStandardMaterial({
    map: maps[0],
    emissiveMap: maps[1],
    emissive: 0xffffff,
    vertexColors: true,
    roughness: 0.79,
    side: THREE.DoubleSide
  });
}

// Indexed parametric patches. U runs across each surface, V along its sweep.
// Drafts are uploaded once, including all small trim and foliage.
const pigments = new Map();
function pigment(hex) {
  if (!pigments.has(hex)) pigments.set(hex, new THREE.Color(hex));
  return pigments.get(hex);
}
export class Draft {
  constructor() {
    this.positions = [];
    this.colors = [];
    this.uvs = [];
    this.indices = [];
  }
  vertex(p, swatch, u, v, tint) {
    const slot = slots[swatch],
      c = pigment(tint);
    this.positions.push(p[0], p[1], p[2]);
    this.colors.push(c.r, c.g, c.b);
    this.uvs.push(
      ((slot % 4) * TILE + PAD + u * (TILE - 2 * PAD)) / SIZE,
      1 - (Math.floor(slot / 4) * TILE + PAD + (1 - v) * (TILE - 2 * PAD)) / SIZE
    );
  }
  patch(swatch, cols, rows, sample, tint = 0xffffff, flip = false) {
    const start = this.positions.length / 3;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          v = j / rows,
          p = sample(u, v);
        this.vertex(p, swatch, u, v, p[3] ?? tint);
        if (!i || !j) continue;
        const d = start + j * (cols + 1) + i,
          b = d - cols - 1,
          a = b - 1,
          c = d - 1;
        if (flip) this.indices.push(a, c, b, b, c, d);
        else this.indices.push(a, b, c, b, d, c);
      }
    }
  }
  quad(s, a, b, c, d, tint) {
    this.patch(s, 1, 1, (u, v) => (v ? (u ? d : c) : u ? b : a), tint);
  }
  box(s, x, y, z, w, h, d, tint) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2,
      f = z + d / 2,
      k = z - d / 2;
    this.quad(s, [l, b, f], [r, b, f], [l, t, f], [r, t, f], tint);
    this.quad(s, [r, b, k], [l, b, k], [r, t, k], [l, t, k], tint);
    this.quad(s, [r, b, f], [r, b, k], [r, t, f], [r, t, k], tint);
    this.quad(s, [l, b, k], [l, b, f], [l, t, k], [l, t, f], tint);
    this.quad(s, [l, t, f], [r, t, f], [l, t, k], [r, t, k], tint);
    this.quad(s, [l, b, k], [r, b, k], [l, b, f], [r, b, f], tint);
  }
  beam(s, a, b, ra, rb = ra, count = 8, tint = 0xffffff) {
    const axis = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const first = new THREE.Vector3(0, 0, 1);
    if (Math.abs(axis.z) > 0.9) first.set(1, 0, 0);
    first.cross(axis).normalize();
    const next = axis.clone().cross(first);
    this.patch(
      s,
      count,
      1,
      (u, v) => {
        const radius = v ? rb : ra,
          p = v ? b : a;
        const cs = Math.cos(u * TAU) * radius,
          sn = Math.sin(u * TAU) * radius;
        return [
          p[0] + first.x * cs + next.x * sn,
          p[1] + first.y * cs + next.y * sn,
          p[2] + first.z * cs + next.z * sn
        ];
      },
      tint
    );
  }
  oval(s, x, y, z, rx, ry, rz, tint = 0xffffff, cols = 10, rows = 6) {
    this.patch(
      s,
      cols,
      rows,
      (u, v) => {
        const lat = (v - 0.5) * Math.PI,
          r = Math.cos(lat);
        return [x + rx * r * Math.cos(TAU * u), y + ry * Math.sin(lat), z + rz * r * Math.sin(TAU * u)];
      },
      tint,
      true
    );
  }
  path(s, samples, radius, tint, sides = 6) {
    for (let i = 1; i < samples.length; i++)
      this.beam(s, samples[i - 1], samples[i], radius, radius, sides, tint);
  }
  mesh(material) {
    if (!this.indices.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

export function lantern(d, x, y, z, size = 1) {
  const at = (h) => [x, y + h * size, z];
  d.beam('wood', at(0), at(-0.12), 0.012 * size);
  d.oval('lantern', x, y - 0.24 * size, z, 0.12 * size, 0.145 * size, 0.12 * size);
  for (const h of [-0.11, -0.37]) d.beam('gold', at(h), at(h - 0.028), 0.073 * size);
  d.beam('lantern', at(-0.39), at(-0.49), 0.021 * size, 0.009 * size);
}

export function plinth(d, garden) {
  const h = garden ? 0.31 : 0.37;
  const ring = (i, r, y) => [r * Math.sin((i * TAU) / 6), y, r * Math.cos((i * TAU) / 6)];
  for (let i = 0; i < 6; i++) {
    d.quad(
      'stone',
      ring(i, 1.41, -0.22),
      ring(i + 1, 1.41, -0.22),
      ring(i, 1.36, h),
      ring(i + 1, 1.36, h)
    );
    d.quad(garden ? 'moss' : 'stone', ring(i, 1.36, h), ring(i + 1, 1.36, h), [0, h, 0], [0, h, 0]);
  }
}
