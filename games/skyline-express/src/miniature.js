import * as THREE from 'three';

// Bake the pieces of a rigid miniature into one indexed mesh per surface finish.
// Animated assemblies (a sail, wheelset or clock hand) get their own local batch.
export const TAU = 2 * Math.PI;
export const paint = {
  stone: 0xdbbe92,
  shadow: 0x80766e,
  cream: 0xffe4b5,
  wood: 0x805235,
  beam: 0x513c36,
  iron: 0x35464d,
  steel: 0x9daeb0,
  brass: 0xdca853,
  copper: 0x498d80,
  roof: 0xb95340,
  tile: 0x425e71,
  glass: 0xffdfa3,
  pine: 0x397553,
  leaf: 0x78964e,
  moss: 0x91a455
};

const finishes = {
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.61 }),
  glass: new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.23,
    metalness: 0.22,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide
  }),
  light: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffbe6a, emissiveIntensity: 0.8 })
};
export function setLampGlow(value) {
  finishes.light.emissiveIntensity = value * 0.7;
}

const primitives = new Map();
function primitive(key, make) {
  if (!primitives.has(key)) primitives.set(key, make());
  return primitives.get(key);
}
const boxGeo = new THREE.BoxGeometry();
const orbGeo = new THREE.SphereGeometry(1, 16, 10);
const budGeo = new THREE.SphereGeometry(1, 8, 5);
const up = new THREE.Vector3(0, 1, 0);
const indexColor = new THREE.Color();
const vector = new THREE.Vector3();
const identity = new THREE.Quaternion();

export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function surface(vertices, indices, colors) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export class Miniature {
  constructor() {
    this.parts = new Map();
  }

  piece(geo, xyz, scale, color, finish = 'matte', rotation) {
    let out = this.parts.get(finish);
    if (!out) {
      out = { positions: [], normals: [], colors: [], indices: [] };
      this.parts.set(finish, out);
    }
    const quaternion = Array.isArray(rotation)
      ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation))
      : rotation || identity;
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...xyz), quaternion, new THREE.Vector3(...scale));
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const { position, normal, color: tint } = geo.attributes;
    indexColor.set(color);
    const offset = out.positions.length / 3;
    for (let i = 0; i < position.count; i++) {
      vector.fromBufferAttribute(position, i).applyMatrix4(matrix);
      out.positions.push(vector.x, vector.y, vector.z);
      vector.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
      if (vector.lengthSq() > 1e-8) vector.normalize();
      else vector.set(0, 1, 0);
      out.normals.push(vector.x, vector.y, vector.z);
      out.colors.push(
        indexColor.r * (tint ? tint.getX(i) : 1),
        indexColor.g * (tint ? tint.getY(i) : 1),
        indexColor.b * (tint ? tint.getZ(i) : 1)
      );
    }
    const indices = geo.index;
    for (let i = 0; i < (indices ? indices.count : position.count); i++)
      out.indices.push(offset + (indices ? indices.getX(i) : i));
  }

  box(x, y, z, w, h, d, color, finish, rotation) {
    this.piece(boxGeo, [x, y, z], [w, h, d], color, finish, rotation);
  }
  oval(x, y, z, rx, ry, rz, color, finish, rotation) {
    this.piece(Math.max(rx, ry, rz) < 0.32 ? budGeo : orbGeo, [x, y, z], [rx, ry, rz], color, finish, rotation);
  }
  cylinder(x, y, z, top, bottom, height, color, finish, sides = 12, rotation) {
    const r = Math.max(top, bottom);
    const ratio = top / r,
      base = bottom / r;
    const key = 'c/' + sides + '/' + ratio.toFixed(3) + '/' + base.toFixed(3);
    const geo = primitive(key, () => new THREE.CylinderGeometry(ratio, base, 1, sides));
    this.piece(geo, [x, y, z], [r, height, r], color, finish, rotation);
  }
  rod(a, b, radius, color, finish, sides = 6) {
    const start = new THREE.Vector3(...a),
      end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start),
      len = delta.length();
    if (len < 0.0001) return;
    const q = new THREE.Quaternion().setFromUnitVectors(up, delta.normalize());
    const mid = start.lerp(end, 0.5);
    this.cylinder(mid.x, mid.y, mid.z, radius, radius, len, color, finish, sides, q);
  }
  ring(x, y, z, radius, tube, color, finish, rotation, segments = 32) {
    const geo = primitive(
      'ring/' + segments + '/' + (tube / radius).toFixed(3),
      () => new THREE.TorusGeometry(1, tube / radius, 6, segments)
    );
    this.piece(geo, [x, y, z], [radius, radius, radius], color, finish, rotation);
  }
  build(parent = new THREE.Group()) {
    for (const [finish, out] of this.parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(out.positions, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(out.normals, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(out.colors, 3));
      g.setIndex(out.indices);
      const mesh = new THREE.Mesh(g, finishes[finish] || finish);
      mesh.castShadow = finish === 'matte' || finish === 'metal';
      mesh.receiveShadow = mesh.castShadow;
      parent.add(mesh);
    }
    this.parts.clear();
    return parent;
  }
}

export function disposeModel(group) {
  group.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
  });
  group.removeFromParent();
}

export function lantern(batch, x, y, z, size = 1) {
  batch.cylinder(x, y + 0.46 * size, z, 0.033 * size, 0.057 * size, 0.92 * size, paint.iron, 'metal', 8);
  batch.cylinder(x, y + 0.92 * size, z, 0.13 * size, 0.065 * size, 0.12 * size, paint.brass, 'metal', 6);
  batch.cylinder(x, y + 1.07 * size, z, 0.125 * size, 0.095 * size, 0.23 * size, paint.glass, 'light', 6);
  batch.cylinder(x, y + 1.23 * size, z, 0.025 * size, 0.165 * size, 0.12 * size, paint.iron, 'metal', 6);
}
