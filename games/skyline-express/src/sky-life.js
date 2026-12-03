import * as THREE from 'three';
import { Miniature, paint as p, TAU, seeded, surface } from './miniature.js';
import { createCumulusMaterial } from './shaders.js';

export function cumulusBanks() {
  const rand = seeded(4519),
    pose = new THREE.Object3D(),
    count = 36,
    lobes = 14;
  const banks = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 20, 14),
    createCumulusMaterial(),
    count * lobes
  );
  for (let i = 0; i < count; i++) {
    const angle = ((i + 0.32 * rand()) * TAU) / count,
      range = 76 + (i % 3) * 20 + rand() * 14;
    const x = Math.cos(angle) * range,
      z = Math.sin(angle) * range,
      size = 3.8 + rand() * 2.6;
    const base = -18.5 - rand() * 3.0,
      tall = 0.72 + rand() * 0.58;
    for (let j = 0; j < lobes; j++) {
      const a = j * 2.399,
        spread = j === 0 ? 0 : Math.sqrt(j / lobes);
      const peak = 1 - spread,
        radius = size * (0.55 + 0.42 * rand() + peak * 0.25);
      const along = Math.cos(a) * spread * size * 2.25,
        side = Math.sin(a) * spread * size * 1.25;
      pose.position.set(
        x - Math.sin(angle) * along + Math.cos(angle) * side,
        base + size * (0.18 + tall * peak * peak),
        z + Math.cos(angle) * along + Math.sin(angle) * side
      );
      // Flatter, more horizontal painterly Miyazaki cloud shelves instead of tall round balls
      pose.scale.set(
        radius * (1.42 + rand() * 0.48),
        radius * (0.48 + 0.34 * peak),
        radius * (1.18 + 0.32 * rand())
      );
      pose.rotation.set(0.06 * rand(), a, rand() * 0.08);
      pose.updateMatrix();
      banks.setMatrixAt(i * lobes + j, pose.matrix);
    }
  }
  banks.computeBoundingSphere();
  return banks;
}

function dirigible() {
  const m = new Miniature(),
    root = new THREE.Group();
  const shell = new THREE.SphereGeometry(1, 32, 16);
  const pos = shell.attributes.position,
    colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const color = new THREE.Color(y < -0.42 ? 0x7b9d94 : y < -0.29 ? 0xc18b52 : y > 0.81 ? 0xffe4b1 : 0xe7cfa1);
    color.multiplyScalar(0.94 + 0.055 * Math.cos(Math.atan2(x, y) * 12));
    colors.push(color.r, color.g, color.b);
    const seam = 1 - 0.027 * Math.pow(0.5 + 0.5 * Math.cos(Math.atan2(x, y) * 12), 4);
    pos.setXYZ(i, x * seam, y * seam, z);
  }
  shell.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  shell.computeVertexNormals();
  m.piece(shell, [0, 0, 0], [1.45, 1.5, 4.2], 0xffffff);
  for (const z of [-3.2, -1.85, 0, 1.9, 3.25]) {
    const r = Math.sqrt(1 - (z / 4.2) ** 2);
    m.ring(0, 0, z, r * 1.46, 0.038, p.brass, 'metal');
  }
  const fin = surface(
    [
      -0.05, 0, -2.3, -0.05, 1.5, -3.8, -0.05, 1.72, -4.7, -0.05, 0.02, -4.15, 0.05, 0, -2.3, 0.05, 1.5, -3.8,
      0.05, 1.72, -4.7, 0.05, 0.02, -4.15
    ],
    [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3]
  );
  for (const angle of [0, Math.PI / 2, -Math.PI / 2, Math.PI])
    m.piece(fin, [0, 0, 0], [1, 1, 1], p.copper, 'matte', [0, 0, angle]);
  for (const s of [-1, 1])
    for (const z of [-1.25, 1.38]) m.rod([s * 0.98, -0.88, z * 1.15], [s * 0.42, -1.98, z], 0.032, p.beam);
  m.oval(0, -2.12, 0.22, 0.58, 0.42, 1.92, p.wood);
  m.box(0, -1.82, 0.3, 0.92, 0.52, 2.64, p.cream);
  m.box(0, -1.54, 0.3, 1.08, 0.13, 2.8, p.copper, 'metal');
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) m.box(s * 0.47, -1.8, -0.75 + i * 0.4, 0.055, 0.23, 0.26, p.glass, 'light');
  m.oval(0, -1.96, 1.8, 0.18, 0.18, 0.22, p.glass, 'light');
  m.build(root);
  const blades = new Miniature();
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3;
    blades.oval(-Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0, 0.12, 0.48, 0.06, p.wood, 'matte', [0, 0, a - 0.21]);
  }
  blades.oval(0, 0, 0, 0.14, 0.14, 0.15, p.brass, 'metal');
  const prop = blades.build();
  prop.position.set(0, -2.02, -1.85);
  root.add(prop);
  return { root, prop };
}

function gullWing(side) {
  const points = [
    0, 0, 0, 0.2, 0.09, -0.07, 0.47, 0.14, -0.21, 0.72, 0.1, -0.4, 0.91, 0.06, -0.54, 0.58, 0.015, -0.23, 0.33,
    -0.012, 0.016, 0.12, -0.034, 0.13, 0, -0.022, 0.1
  ];
  for (let i = 0; i < points.length; i += 3) points[i] *= side;
  return surface(points, [0, 1, 7, 0, 7, 8, 1, 2, 6, 1, 6, 7, 2, 3, 5, 2, 5, 6, 3, 4, 5]);
}

export function livingSky(scene) {
  const ship = dirigible();
  scene.add(ship.root);
  const gullMat = new THREE.MeshStandardMaterial({ color: 0xfff2da, roughness: 0.85, side: THREE.DoubleSide });
  const count = 24;
  const body = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), gullMat, count);
  const wings = [-1, 1].map((side) => new THREE.InstancedMesh(gullWing(side), gullMat, count));
  for (const mesh of [body, ...wings]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
  }
  const pose = new THREE.Object3D(),
    wing = new THREE.Object3D(),
    matrix = new THREE.Matrix4();
  return (t) => {
    const a = t * 0.024 - 2.04;
    ship.root.position.set(Math.cos(a) * 68, 14.2 + 0.9 * Math.sin(a * 2), Math.sin(a) * 60 - 5);
    ship.root.rotation.set(
      0.023 * Math.sin(t * 0.21),
      Math.atan2(-68 * Math.sin(a), 60 * Math.cos(a)),
      0.049 * Math.sin(a + 0.4)
    );
    ship.prop.rotation.z = t * 11;
    for (let i = 0; i < count; i++) {
      const flock = Math.floor(i / 6),
        member = i % 6;
      const a = t * (0.088 + flock * 0.011) + flock * 1.68 - member * 0.047;
      const lane = (member % 2 ? 1 : -1) * Math.ceil(member / 2) * 1.1;
      const rx = 20 + flock * 6.5 + lane,
        rz = 14 + flock * 5.0 + lane;
      const scale = 0.68 + 0.08 * (i % 3);
      pose.position.set(
        Math.cos(a) * rx,
        9.5 + flock * 1.4 + Math.sin(a * 2 + 0.7) * 1.1 + 0.16 * Math.sin(i),
        -6 + Math.sin(a) * rz
      );
      pose.rotation.set(
        0.065 * Math.cos(a * 2),
        Math.atan2(-rx * Math.sin(a), rz * Math.cos(a)),
        0.19 * Math.sin(a + 0.7)
      );
      pose.scale.setScalar(scale);
      pose.updateMatrix();
      wing.position.set(0, 0, 0.08);
      wing.rotation.set(0, 0, 0);
      wing.scale.set(0.105, 0.093, 0.34);
      wing.updateMatrix();
      body.setMatrixAt(i, matrix.multiplyMatrices(pose.matrix, wing.matrix));
      const flap = 0.1 + 0.47 * Math.sin(t * 3.1 + i) * Math.pow(0.5 + 0.5 * Math.sin(t * 0.72 + i * 0.5), 3);
      for (let j = 0; j < 2; j++) {
        wing.position.set((j ? 1 : -1) * 0.055, 0.032, 0);
        wing.scale.setScalar(1);
        wing.rotation.z = (j ? 1 : -1) * flap;
        wing.updateMatrix();
        wings[j].setMatrixAt(i, matrix.multiplyMatrices(pose.matrix, wing.matrix));
      }
    }
    for (const mesh of [body, ...wings]) mesh.instanceMatrix.needsUpdate = true;
  };
}
