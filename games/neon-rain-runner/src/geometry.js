import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const unitBox = new THREE.BoxGeometry();
const unitBall = new THREE.SphereGeometry(1, 16, 12);

export function part(group, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

export function box(group, material, x, y, z, w, h, d) {
  const mesh = part(group, unitBox, material, x, y, z);
  mesh.scale.set(w, h, d);
  return mesh;
}

export function ellipsoid(group, material, x, y, z, rx, ry, rz) {
  const mesh = part(group, unitBall, material, x, y, z);
  mesh.scale.set(rx, ry, rz);
  return mesh;
}

// Cross sections run from nose to tail: [z, half width, keel height, crown height].
export function hull(sections) {
  const profile = [[-.67,1],[-1,.67],[-1,.25],[-.72,0],[.72,0],[1,.25],[1,.67],[.67,1]];
  const xyz = [], uv = [], indices = [];
  for (const [z, width, low, high] of sections) {
    for (const [x, y] of profile) {
      xyz.push(x * width, low + y * (high - low), z);
      uv.push(x * .5 + .5, y);
    }
  }
  const last = (sections.length - 1) * 8;
  for (let i = 0; i < last; i++) {
    const next = Math.floor(i / 8) * 8 + (i + 1) % 8;
    indices.push(i, next, next + 8, i, next + 8, i + 8);
  }
  for (let i = 1; i < 7; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

// Bake rigid parts once so panel detail costs vertices, not a draw call per bolt.
export function batchParts(group) {
  const batches = new Map();
  for (const mesh of [...group.children]) {
    if (!mesh.isMesh) continue;
    mesh.updateMatrix();
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrix);
    if (!batches.has(mesh.material)) batches.set(mesh.material, []);
    batches.get(mesh.material).push(geo);
    group.remove(mesh);
  }
  for (const [material, parts] of batches) {
    group.add(new THREE.Mesh(mergeGeometries(parts), material));
  }
  return group;
}

// Soft GPU-animated droplets in two low sheets, shared by traffic and rider.
export function sprayWake(count, width, length, tint, clock) {
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: clock, uExtent: { value: new THREE.Vector2(width, length) },
      uColor: { value: new THREE.Color(tint) }, uDrive: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime, uDrive;
      uniform vec2 uExtent;
      varying float vAlpha;
      void main() {
        float age = fract(position.z + uTime * (.95 + .55 * position.y));
        float side = position.x < .5 ? -1. : 1.;
        float spread = fract(position.x * 2.);
        vec3 p = vec3(side * uExtent.x * (.62 + age * (.4 + spread)),
          .05 + sin(age * 3.14) * (.09 + position.y * .33),
          age * uExtent.y * (1. + .35 * uDrive));
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((35. + age * 125.) / max(1., -mv.z), 1., 30.);
        vAlpha = sin(age * 3.1416) * (.036 + .078 * position.y) * (1. + .4 * uDrive);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.;
        p.y *= 1.65;
        float mist = max(0., 1. - dot(p,p));
        gl_FragColor = vec4(uColor, vAlpha * mist * mist);
      }`
  });
  const wake = new THREE.Points(geo, material);
  wake.frustumCulled = false;
  return wake;
}
