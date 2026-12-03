import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;

// Indexed parametric surfaces. Samples may supply a linear-space vertex color.
export function surface(cols, rows, sample, reverse = false) {
  const positions = [], colors = [], uvs = [], indices = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows;
      const [x, y, z, color] = sample(u, v);
      positions.push(x, y, z);
      uvs.push(u, v);
      if (color) colors.push(color.r, color.g, color.b);
      if (i < cols && j < rows) {
        const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
        if (reverse) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colors.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geo, mat);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

const up = new THREE.Vector3(0, 1, 0);
const direction = new THREE.Vector3();
export function fitLink(part, a, b) {
  direction.subVectors(b, a);
  part.position.copy(a).addScaledVector(direction, 0.5);
  part.scale.y = direction.length();
  part.quaternion.setFromUnitVectors(up, direction.normalize());
}

export function beam(parent, material, start, end, r0, r1 = r0, sides = 8) {
  const part = mesh(parent, new THREE.CylinderGeometry(r1, r0, 1, sides), material);
  fitLink(part, new THREE.Vector3(...start), new THREE.Vector3(...end));
  return part;
}

// Bake a local, static assembly into one indexed draw per material. Call before
// attaching animated children. Source geometries can be shared by other assemblies.
export function batch(group) {
  const buckets = new Map();
  group.updateWorldMatrix(true, true);
  const inverse = group.matrixWorld.clone().invert();
  const local = new THREE.Matrix4();
  group.traverse(part => {
    if (!part.isMesh) return;
    let geo = part.geometry.clone();
    geo.applyMatrix4(local.multiplyMatrices(inverse, part.matrixWorld));
    for (const attr of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(attr)) geo.deleteAttribute(attr);
    }
    if (!geo.index) geo.setIndex(Array.from({length: geo.attributes.position.count}, (_, i) => i));
    if (!buckets.has(part.material)) buckets.set(part.material, []);
    buckets.get(part.material).push(geo);
  });
  group.clear();
  for (const [material, pieces] of buckets) {
    const combined = mergeGeometries(pieces);
    mesh(group, combined, material);
    for (const geo of pieces) geo.dispose();
  }
  return group;
}

export function oval(parent, material, xyz, radii) {
  const part = mesh(parent, new THREE.SphereGeometry(1, 20, 12), material, ...xyz);
  part.scale.set(...radii);
  return part;
}

