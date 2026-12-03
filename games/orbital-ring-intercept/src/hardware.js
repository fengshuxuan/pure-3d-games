import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Octagonal cross sections, ordered aftward along +Z. UVs follow the plating.
// Each section specifies z, half-width, half-height, and optional y/x offsets.
export function loft(sections) {
  const profile = [[1, .48], [.68, 1], [-.68, 1], [-1, .48],
    [-1, -.48], [-.68, -1], [.68, -1], [1, -.48]];
  const positions = [], uvs = [], indices = [];
  const firstZ = sections[0][0], length = sections.at(-1)[0] - firstZ;
  for (const [z, w, h, y = 0, x = 0] of sections) {
    for (let i = 0; i <= 8; i++) {
      const [px, py] = profile[i % 8];
      positions.push(x + px * w, y + py * h, z);
      uvs.push(i / 8, (z - firstZ) / length);
    }
  }
  for (let j = 0; j < sections.length - 1; j++) {
    for (let i = 0; i < 8; i++) {
      const a = j * 9 + i;
      indices.push(a, a + 1, a + 9, a + 1, a + 10, a + 9);
    }
  }
  for (const row of [0, sections.length - 1]) {
    const start = positions.length / 3;
    for (let i = 0; i < 8; i++) {
      const offset = (row * 9 + i) * 3;
      positions.push(positions[offset], positions[offset + 1], positions[offset + 2]);
      uvs.push(profile[i][0] * .5 + .5, profile[i][1] * .5 + .5);
    }
    for (let i = 1; i < 7; i++) {
      if (row === 0) indices.push(start, start + i + 1, start + i);
      else indices.push(start, start + i, start + i + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const faceted = geo.toNonIndexed();
  faceted.computeVertexNormals();
  return faceted;
}

export function part(group, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

export function beam(group, a, b, radius, material) {
  const delta = new THREE.Vector3().subVectors(b, a);
  const mesh = part(group, new THREE.CylinderGeometry(radius, radius, delta.length(), 6), material);
  mesh.position.copy(a).lerp(b, .5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  return mesh;
}

// Bake fixed fittings by material. Moving assemblies stay in separate groups.
export function batchHardware(group) {
  const buckets = new Map();
  for (const mesh of [...group.children]) {
    if (!mesh.isMesh) continue;
    mesh.updateMatrix();
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrix);
    if (!buckets.has(mesh.material)) buckets.set(mesh.material, []);
    buckets.get(mesh.material).push(geometry);
    group.remove(mesh);
  }
  for (const [material, geometries] of buckets) {
    group.add(new THREE.Mesh(mergeGeometries(geometries), material));
    for (const geometry of geometries) geometry.dispose();
  }
  return group;
}

export function armorMaterial(color, capital = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const lights = document.createElement('canvas');
  lights.width = canvas.width;
  lights.height = canvas.height;
  const windows = lights.getContext('2d');
  windows.fillStyle = '#000';
  windows.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#566675';
  ctx.fillRect(0, 0, 512, 256);
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 8; col++) {
      const x = col * 64 + (row % 2) * 32, y = row * 32;
      const tone = 192 + ((col + 3) * 23 + row * 13) % 48;
      ctx.fillStyle = `rgb(${tone},${tone + 3},${tone + 6})`;
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 1); ctx.lineTo(x + 57, y + 1);
      ctx.lineTo(x + 63, y + 7); ctx.lineTo(x + 63, y + 31);
      ctx.lineTo(x + 2, y + 31); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a96a1';
      ctx.fillRect(x + 6, y + 6, 2, 2);
      ctx.fillRect(x + 52, y + 25, 5, 1);
      if (capital && (row + col) % 3 === 0) {
        for (let k = 0; k < 5; k++) {
          ctx.fillStyle = '#354252'; ctx.fillRect(x + 8 + k * 8, y + 19, 6, 4);
          windows.fillStyle = k % 3 ? '#ffcb82' : '#acdeff';
          windows.fillRect(x + 9 + k * 8, y + 20, 4, 2);
        }
      }
    }
  }
  if (!capital) {
    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = '#30445a'; ctx.fillText('VG / 09', 72, 122);
    ctx.fillStyle = '#df8e30'; ctx.fillRect(72, 126, 44, 3);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({color, map, roughness: .43, metalness: .34});
  if (capital) {
    mat.emissiveMap = new THREE.CanvasTexture(lights);
    mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
    mat.emissive.setHex(0xffffff);
    mat.emissiveIntensity = 2.3;
  }
  return mat;
}
