import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geometry, material);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

export function roundedPanel(width, height, depth, radius = 0.02) {
  const x = width / 2, y = height / 2;
  const r = Math.min(radius, x * 0.9, y * 0.9);
  const s = new THREE.Shape();
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y);
  s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r);
  s.quadraticCurveTo(-x, -y, -x + r, -y);
  const bevel = Math.min(depth * 0.22, r * 0.35);
  return new THREE.ExtrudeGeometry(s, {depth, bevelEnabled: true, bevelSize: bevel,
    bevelThickness: bevel, bevelSegments: 2, curveSegments: 5}).translate(0, 0, -depth / 2);
}

export function tube(points, radius, segments = 18, closed = false) {
  const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  return new THREE.TubeGeometry(path, segments, radius, 8, closed);
}

// Stations run from nose to tail. The rings have a soft shoulder and a flatter crown.
export function coachwork(stations, wheelArches = []) {
  const pos = [], uv = [], idx = [];
  const outline = [[0,0],[0.65,0.02],[0.94,0.12],[1,0.36],[0.99,0.68],
    [0.93,0.9],[0.78,0.98],[0.55,0.96],[0,1],[-0.55,0.96],[-0.78,0.98],
    [-0.93,0.9],[-0.99,0.68],[-1,0.36],[-0.94,0.12],[-0.65,0.02]];
  const n = outline.length;
  for (const [i, [z, w, base, crown]] of stations.entries()) {
    let sill = base;
    for (const [axle, radius, hub] of wheelArches) {
      const dz = z - axle;
      if (Math.abs(dz) < radius) sill = Math.max(sill, hub + Math.sqrt(radius * radius - dz * dz));
    }
    for (let j = 0; j < n; j++) {
      const [x, h] = outline[j];
      const low = THREE.MathUtils.lerp(base, sill, THREE.MathUtils.smoothstep(Math.abs(x), 0.56, 0.89));
      pos.push(x * w, low + (crown - low) * h, z);
      uv.push(j / n, i / (stations.length - 1));
      if (i + 1 < stations.length) {
        const a = i * n + j, b = i * n + (j + 1) % n;
        idx.push(a, b, a + n, b, b + n, a + n);
      }
    }
  }
  for (const i of [0, stations.length - 1]) {
    const [z,, lo, hi] = stations[i];
    const center = pos.length / 3;
    pos.push(0, (lo + hi) / 2, z);
    uv.push(0.5, 0.5);
    for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + (j + 1) % n;
      if (i === 0) idx.push(center, b, a);
      else idx.push(center, a, b);
    }
  }
  return surface(pos, uv, idx);
}

export function surface(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Batch rigid parts by finish, leaving articulated children and their pivots intact.
export function batchParts(parent) {
  const batches = new Map();
  for (const part of [...parent.children]) {
    if (!part.isMesh || part.isInstancedMesh || part.material.transparent) continue;
    if (!batches.has(part.material)) batches.set(part.material, []);
    batches.get(part.material).push(part);
  }
  for (const [material, parts] of batches) {
    if (parts.length < 2) continue;
    const copies = parts.map(part => {
      part.updateMatrix();
      const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
      return g.applyMatrix4(part.matrix);
    });
    const combined = mesh(parent, mergeGeometries(copies), material);
    combined.castShadow = parts.some(p => p.castShadow);
    combined.receiveShadow = parts.some(p => p.receiveShadow);
    for (const part of parts) parent.remove(part);
    for (const g of copies) g.dispose();
  }
}
