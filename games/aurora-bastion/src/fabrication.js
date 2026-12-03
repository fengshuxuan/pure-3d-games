import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Both finishes come from a repeatable height field. The green channel drives
// roughness and its gradient gives the fine scratches a real tangent-space normal.
function surfaceMaps(frost) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  let seed = frost ? 7351 : 2161;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  ctx.fillStyle = frost ? '#bcbcbc' : '#858585';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2200; i++) {
    const x = random() * size, y = random() * size;
    const length = 2 + random() * (frost ? 28 : 64);
    ctx.strokeStyle = random() < 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.13)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length, y + length * (frost ? -0.23 : 0.015));
    ctx.stroke();
  }
  ctx.strokeStyle = frost ? '#979797' : '#393939';
  ctx.lineWidth = 2;
  for (const x of [6, 134]) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x + 92, 8);
    ctx.lineTo(x + 113, 29);
    ctx.lineTo(x + 113, 117);
    ctx.lineTo(x, 117);
    ctx.closePath();
    ctx.stroke();
    if (!frost) {
      ctx.fillStyle = '#494949';
      for (let i = 0; i < 5; i++) ctx.fillRect(x + 10, 78 + i * 5, 28, 2);
      for (const [dx, dy] of [[6, 15], [105, 38], [104, 109], [7, 109]]) {
        ctx.beginPath();
        ctx.arc(x + dx, dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const roughnessMap = new THREE.CanvasTexture(canvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;
  if (!frost) return { roughnessMap, bumpMap: roughnessMap, bumpScale: 0.045 };

  const pixels = ctx.getImageData(0, 0, size, size).data;
  const normalCanvas = canvas.cloneNode();
  const nc = normalCanvas.getContext('2d');
  const normals = nc.createImageData(size, size);
  const height = (x, y) => pixels[4 * (((y + size) % size) * size + (x + size) % size)];
  const n = new THREE.Vector3();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      n.set((height(x - 1, y) - height(x + 1, y)) / 96,
        (height(x, y - 1) - height(x, y + 1)) / 96, 1).normalize();
      const p = (y * size + x) * 4;
      normals.data.set([127.5 * (1 + n.x), 127.5 * (1 + n.y), 127.5 * (1 + n.z), 255], p);
    }
  }
  nc.putImageData(normals, 0, 0);
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = 4;
  return { normalMap, roughnessMap };
}

export const armorMaps = surfaceMaps(false);
export const frostMaps = surfaceMaps(true);
export const alloy = new THREE.MeshStandardMaterial({
  ...armorMaps, vertexColors: true, metalness: 0.78, roughness: 0.70
});
export const gunmetal = 0x354557, titanium = 0x8397a7, carbon = 0x182637;
export const brass = 0xca9952, copper = 0xaa6242;

export function enamel(color, intensity = 1) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).multiplyScalar(0.26), emissive: color,
    emissiveIntensity: intensity, metalness: 0.32, roughness: 0.26
  });
}

export function glass(color, light, opacity = 0.84) {
  return new THREE.MeshPhysicalMaterial({
    color, emissive: light, emissiveIntensity: 0.92, metalness: 0.22, roughness: 0.18,
    clearcoat: 1, clearcoatRoughness: 0.10, transparent: true, opacity, depthWrite: false,
    flatShading: true
  });
}

export const cylinder = (top, bottom, height, sides = 6) => new THREE.CylinderGeometry(top, bottom, height, sides);
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const ring = (radius, width, sides = 32, arc = Math.PI * 2) => new THREE.TorusGeometry(radius, width, 6, sides, arc);

// A bevelled plate cut to a side profile. Extrusion runs across its thickness.
export function plate(profile, thickness, bevel = 0.035) {
  const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1
  });
  return geo.translate(0, 0, -thickness / 2);
}

// Asymmetric mineral habit with a broken crown, a cleavage plane and broad prism faces.
export function mineral(radius, height) {
  const outline = Array.from({ length: 6 }, (_, i) => {
    const a = i * Math.PI / 3;
    return [Math.cos(a) * radius * (1 + 0.12 * Math.sin(i * 5)), Math.sin(a) * radius];
  });
  const foot = outline.map(([x, z]) => [x * 0.63, 0, z * 0.63]);
  const shoulder = outline.map(([x, z], i) => [x, height * (0.63 + 0.10 * Math.cos(i)), z]);
  const tip = [radius * 0.34, height, -radius * 0.22];
  const vertices = [], uvs = [];
  function face(a, b, c) {
    vertices.push(...a, ...b, ...c);
    uvs.push(0, 0, 1, 0, 0.5, 1);
  }
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    face(foot[i], shoulder[i], foot[j]);
    face(foot[j], shoulder[i], shoulder[j]);
    face(shoulder[i], tip, shoulder[j]);
    face([0, 0, 0], foot[i], foot[j]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

// Bake the rigid pieces of each moving assembly into one draw per finish.
// Input geometries belong to the batch. The finished geometry can be shared by clones.
export class Assembly {
  constructor() {
    this.buckets = new Map();
    this.pose = new THREE.Object3D();
  }

  add(geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], tint = gunmetal, scale = [1, 1, 1]) {
    const pose = this.pose;
    pose.position.fromArray(position);
    pose.rotation.set(...rotation);
    pose.scale.fromArray(scale);
    pose.updateMatrix();
    geometry.applyMatrix4(pose.matrix);
    const geo = geometry.index ? geometry.toNonIndexed() : geometry;
    if (geo !== geometry) geometry.dispose();
    geo.clearGroups();
    if (material.vertexColors) {
      const color = new THREE.Color(tint);
      const data = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i < data.length; i += 3) color.toArray(data, i);
      geo.setAttribute('color', new THREE.BufferAttribute(data, 3));
    }
    if (!this.buckets.has(material)) this.buckets.set(material, []);
    this.buckets.get(material).push(geo);
  }

  finish(parent, cast = true) {
    for (const [material, pieces] of this.buckets) {
      const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
      mesh.castShadow = cast && !material.transparent;
      mesh.receiveShadow = !material.transparent;
      parent.add(mesh);
      for (const geo of pieces) geo.dispose();
    }
    this.buckets.clear();
    return parent;
  }
}
