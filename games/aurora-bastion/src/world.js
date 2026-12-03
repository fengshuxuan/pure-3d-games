import * as THREE from 'three';
import {
  createAuroraCurtainMaterial,
  createPolarSeaMaterial,
  createThermalCoreMaterial,
  createSnowMaterial,
  createRiftMaterial,
  createPathGlowMaterial
} from './shaders.js';

import { Assembly, alloy, armorMaps, frostMaps, gunmetal, titanium, carbon, brass,
  cylinder, box, ring, mineral, plate, enamel } from './fabrication.js';

export const MOODS = {
  aurora: {
    name: '极夜极光',
    bg: 0x040914,
    fog: 0x061022,
    fogDensity: 0.0085,
    hemiSky: 0x52c8ff,
    hemiGround: 0x101c33,
    hemiInt: 0.95,
    sunColor: 0x8ce8ff,
    sunInt: 1.35,
    sunPos: [-22, 34, -18],
    rimColor: 0xff9a44,
    rimInt: 1.05,
    auroraA: 0x2cffb4,
    auroraB: 0x35d6ff,
    auroraC: 0xb84dff,
    auroraInt: 1.05,
    seaDeep: 0x030d1e,
    seaShallow: 0x0c2b4a,
    snowTint: 0xdaf8ff,
    wind: 1.0
  },
  storm: {
    name: '血月磁暴',
    bg: 0x0e0512,
    fog: 0x16081a,
    fogDensity: 0.0095,
    hemiSky: 0xff6e98,
    hemiGround: 0x1f0c1d,
    hemiInt: 0.9,
    sunColor: 0xff8a65,
    sunInt: 1.45,
    sunPos: [20, 28, -22],
    rimColor: 0x4ef0ff,
    rimInt: 1.0,
    auroraA: 0xff406e,
    auroraB: 0xff9e3d,
    auroraC: 0xc238ff,
    auroraInt: 1.25,
    seaDeep: 0x120515,
    seaShallow: 0x331029,
    snowTint: 0xffd5e0,
    wind: 1.9
  },
  dawn: {
    name: '极昼冰阳',
    bg: 0x122238,
    fog: 0x1c3450,
    fogDensity: 0.0068,
    hemiSky: 0xbbeaff,
    hemiGround: 0x2c425e,
    hemiInt: 1.25,
    sunColor: 0xffd8a6,
    sunInt: 1.85,
    sunPos: [28, 20, 24],
    rimColor: 0x6ce8ff,
    rimInt: 0.95,
    auroraA: 0x6fffe0,
    auroraB: 0x9ce3ff,
    auroraC: 0xffb38a,
    auroraInt: 0.58,
    seaDeep: 0x0b223a,
    seaShallow: 0x1c4f73,
    snowTint: 0xfff5ea,
    wind: 0.65
  }
};

export const PATH_CONTROL_POINTS = [
  new THREE.Vector3(-1.0, 0.1, -15.2),
  new THREE.Vector3(-1.0, 0.1, -11.0),
  new THREE.Vector3(-9.4, 0.1, -9.8),
  new THREE.Vector3(-10.2, 0.1, -3.4),
  new THREE.Vector3(0.0, 0.1, -2.5),
  new THREE.Vector3(10.0, 0.1, -1.6),
  new THREE.Vector3(10.0, 0.1, 5.1),
  new THREE.Vector3(-6.4, 0.1, 6.0),
  new THREE.Vector3(-6.4, 0.1, 11.2),
  new THREE.Vector3(0.0, 0.1, 13.8)
];

export const PAD_COORDS = [
  [-5.9, -14.0],
  [4.0, -12.6],
  [-5.4, -6.4],
  [0.2, -6.8],
  [6.0, -6.5],
  [-14.2, -6.6],
  [-5.6, 1.7],
  [0.4, 1.7],
  [5.6, 1.7],
  [14.55, 1.8],
  [-11.2, 2.4],
  [-2.0, 9.0],
  [3.6, 9.6],
  [9.6, 9.4],
  [-11.2, 9.4],
  [5.8, 13.8]
];

const TAU = Math.PI * 2;

// On a tight bend the inner parallel curve develops a cusp when its offset
// exceeds the bend radius. Taper only that bank, carrying the taper into its approach.
function sampleBanks(curve) {
  const count = 320;
  const samples = curve.getSpacedPoints(count).map((p, i) => {
    const tangent = curve.getTangentAt(i / count);
    return { p, side: new THREE.Vector3(tangent.z, 0, -tangent.x).normalize(), left: 1, right: 1 };
  });
  for (let i = 1; i < count; i++) {
    const { p, side } = samples[i];
    const incoming = p.clone().sub(samples[i-1].p);
    const outgoing = samples[i+1].p.clone().sub(p);
    const spacing = (incoming.length() + outgoing.length()) / 2;
    const turn = outgoing.normalize().sub(incoming.normalize()).dot(side);
    const fraction = Math.min(1, 0.78 * spacing / Math.max(0.0001, Math.abs(turn) * 1.82));
    if (fraction === 1) continue;
    const bank = turn > 0 ? 'right' : 'left';
    for (let j = Math.max(0, i-10); j <= Math.min(count, i+10); j++) {
      samples[j][bank] = Math.min(samples[j][bank], fraction + Math.abs(j-i)*0.043);
    }
  }
  return samples;
}

function bankOffset(sample, offset) {
  return offset * (offset < 0 ? sample.left : sample.right);
}

function roadGeometry(samples, profile) {
  const pos = [], uv = [], indices = [];
  samples.forEach((sample, i) => {
    const { p, side } = sample;
    profile.forEach(([offset, y], j) => {
      const width = bankOffset(sample, offset);
      pos.push(p.x + side.x * width, y, p.z + side.z * width);
      uv.push(j / (profile.length - 1), i / (samples.length - 1));
      if (i && j) {
        const d = pos.length / 3 - 1, b = d - profile.length;
        indices.push(b - 1, d - 1, b, b, d - 1, d);
      }
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function deckGeometry(samples) {
  const hex = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    const x = 22.2 * Math.cos(a), y = -22.2 * Math.sin(a);
    if (!i) hex.moveTo(x, y);
    else hex.lineTo(x, y);
  }
  hex.closePath();
  const hole = new THREE.Path();
  for (const sign of [-1, 1]) {
    const bank = sign < 0 ? samples : samples.slice().reverse();
    bank.forEach((sample, i) => {
      const { p, side } = sample;
      const width = bankOffset(sample, sign * 1.74);
      const x = p.x + side.x * width, y = -p.z - side.z * width;
      if (sign < 0 && !i) hole.moveTo(x, y);
      else hole.lineTo(x, y);
    });
  }
  hole.closePath();
  hex.holes.push(hole);
  const geo = new THREE.ShapeGeometry(hex).rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 5, uv.getY(i) / 5);
  return geo;
}

function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const hash = (a, b) => THREE.MathUtils.euclideanModulo(Math.sin(a * 127.1 + b * 311.7) * 43758.5453, 1);
  let u = x - ix, v = z - iz;
  u = u*u*(3-2*u);
  v = v*v*(3-2*v);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(ix, iz), hash(ix+1, iz), u),
    THREE.MathUtils.lerp(hash(ix, iz+1), hash(ix+1, iz+1), u), v);
}

// Two continuous, eroded watersheds with a submerged toe and saddles between summits.
function fjordGeometry() {
  const strips = 30, steps = 400;
  const pos = [], indices = [];
  for (let j = 0; j <= strips; j++) {
    const r = 68 + 37 * j / strips;
    for (let i = 0; i < steps; i++) {
      const a = TAU * i / steps;
      const x = r*Math.cos(a), z = r*Math.sin(a);
      const spine = 79 + 3.2*Math.sin(5*a) + 2.8*Math.sin(11*a+0.4) + 1.4*Math.cos(21*a);
      const rear = 95 + 3.0*Math.sin(7*a-0.8);
      const crest = Math.max(0, 1 - Math.abs(r-spine)/10.5);
      const ridge = Math.max(0, 1 - Math.abs(r-rear)/9.3);
      let rock = 0;
      for (let oct = 0; oct < 4; oct++) {
        const f = 0.065 * (2 ** oct);
        rock += (1 - 2*Math.abs(noise(x*f, z*f)-0.5)) / (2 ** oct);
      }
      const saddle = 0.5 + 0.5*Math.sin(8*a+1.6*Math.sin(3*a));
      const height = Math.max(crest*(12 + saddle*9), ridge*(15 + 6*Math.cos(6*a)**2));
      pos.push(x, -4.8 + height * (0.81 + rock*0.19), z);
      if (j < strips) {
        const k = j * steps + i, next = j * steps + (i+1) % steps;
        indices.push(k, next, k + steps, next, next + steps, k + steps);
      }
    }
  }
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  indexed.setIndex(indices);
  const geo = indexed.toNonIndexed();
  indexed.dispose();
  geo.computeVertexNormals();
  const colors = [], p = geo.attributes.position, n = geo.attributes.normal;
  const shale = new THREE.Color(0x293d53), glacier = new THREE.Color(0x64879a);
  const snow = new THREE.Color(0xb7d4e5), tint = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const seam = noise(x*0.36, z*0.36 + y*0.045);
    const windward = n.getY(i) - 0.14*n.getX(i) + (seam-0.5)*0.27;
    const coverage = THREE.MathUtils.smoothstep(windward, 0.52, 0.81);
    tint.copy(shale).lerp(glacier, seam * 0.75).lerp(snow, coverage)
      .multiplyScalar(0.78 + 0.22*seam);
    colors.push(tint.r, tint.g, tint.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

function cliffGeometry() {
  const pos = [], cols = [], indices = [];
  const levels = [[22.2,0.32],[22.75,-0.34],[22.4,-0.88],[22.9,-1.2],
    [22.1,-1.65],[22.35,-2.65],[21.5,-4.65],[20.6,-5.7]];
  const faces = 96;
  levels.forEach(([radius, y], j) => {
    for (let i = 0; i < faces; i++) {
      const a = i*TAU/faces;
      const base = radius*Math.cos(Math.PI/6)/Math.cos(a%(TAU/6)-Math.PI/6);
      const grain = noise(i*0.57, j*0.81);
      const r = base + (j ? (grain-0.45)*0.95 : 0);
      pos.push(Math.cos(a)*r, y + (j ? (grain-0.5)*0.24 : 0), Math.sin(a)*r);
      const col = new THREE.Color([0xa3bdc6,0x59798b,0x273b4d,0x426078,
        0x203446,0x3c5466,0x213341,0x18283a][j]).multiplyScalar(0.66+0.44*grain);
      cols.push(col.r,col.g,col.b);
      if (j < levels.length-1) {
        const k = j*faces+i, next = j*faces+(i+1)%faces;
        indices.push(k,next,k+faces,next,next+faces,k+faces);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function pointGeometry(positions) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const normals = new Float32Array(positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

// Roll the distant scenery below the tabletop sightline as the camera tilts down.
// All scenery shares the sea's horizon; the playable 26-unit radius stays level.
function polarHorizon(geo) {
  const p=geo.attributes.position, horizon=p.clone();
  for(let i=0;i<p.count;i++) {
    horizon.setY(i,p.getY(i)-Math.max(0,Math.hypot(p.getX(i),p.getZ(i))-26));
  }
  geo.morphAttributes.position=[horizon];
  return geo;
}

export function createPolarWorld(scene, applyEnvironment) {
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // Lights
  const hemiLight = new THREE.HemisphereLight(0x52c8ff, 0x101c33, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0x8ce8ff, 1.35);
  sunLight.position.set(-22, 34, -18);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 6;
  sunLight.shadow.camera.far = 96;
  const sBounds = 26;
  sunLight.shadow.camera.left = -sBounds;
  sunLight.shadow.camera.right = sBounds;
  sunLight.shadow.camera.top = sBounds;
  sunLight.shadow.camera.bottom = -sBounds;
  sunLight.shadow.bias = -0.0006;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0xff9a44, 1.05);
  rimLight.position.set(18, 16, 26);
  scene.add(rimLight);

  // Core warm beacon light
  const coreLight = new THREE.PointLight(0xff9838, 3.6, 28, 1.4);
  coreLight.position.set(0, 4.2, 13.8);
  scene.add(coreLight);

  // Rift gate ominous red light
  const riftLight = new THREE.PointLight(0xff3355, 3.0, 22, 1.4);
  riftLight.position.set(-1.0, 3.4, -15.2);
  scene.add(riftLight);

  const pathCurve = new THREE.CatmullRomCurve3(PATH_CONTROL_POINTS, false, 'centripetal');
  const samples = sampleBanks(pathCurve);
  const seaMat = createPolarSeaMaterial();
  const seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(340, 340, 64, 64), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.y = -3.8;
  worldGroup.add(seaMesh);

  const snowMat = new THREE.MeshStandardMaterial({
    ...frostMaps, color: 0x9db4c4, metalness: 0.19, roughness: 0.86,
    normalScale: new THREE.Vector2(0.38, 0.38)
  });
  const plateau = new THREE.Mesh(deckGeometry(samples), snowMat);
  plateau.position.y = 0.32;
  plateau.receiveShadow = true;
  worldGroup.add(plateau);
  const escarpment = new THREE.Mesh(cliffGeometry(), new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.66, metalness: 0.23
  }));
  worldGroup.add(escarpment);

  const dummy = new THREE.Object3D();
  const hexPositions = [];
  const tileRadius = 1.36;
  // Include the whole tile footprint and half a sample interval in the clearance.
  const clearance = Math.max(2.35, 1.82 + tileRadius + pathCurve.getLength()/640);
  for (let row = -8; row <= 8; row++) {
    for (let col = -8; col <= 8; col++) {
      const x = (col + (row & 1)*0.5) * 2.48, z = row * 2.15;
      if (Math.max(Math.abs(z), 0.8660254*Math.abs(x)+0.5*Math.abs(z)) > 17.65) continue;
      if (samples.some(({p}) => (p.x-x)**2 + (p.z-z)**2 <= clearance**2)) continue;
      hexPositions.push([x, z]);
    }
  }
  const tileGeo = cylinder(tileRadius-0.045, tileRadius, 0.10);
  const tileMat = snowMat.clone();
  tileMat.color.setHex(0xc0cfd5);
  const decoHexMesh = new THREE.InstancedMesh(tileGeo, tileMat, hexPositions.length);
  decoHexMesh.receiveShadow = true;
  hexPositions.forEach(([x, z], i) => {
    dummy.position.set(x,0.358,z);
    dummy.updateMatrix();
    decoHexMesh.setMatrixAt(i,dummy.matrix);
    decoHexMesh.setColorAt(i,new THREE.Color().setScalar(0.82+0.18*noise(x,z)));
  });
  worldGroup.add(decoHexMesh);

  const steel = new THREE.MeshStandardMaterial({ ...armorMaps, color: 0x4d6371, roughness: 0.62, metalness: 0.74 });
  const basalt = new THREE.MeshStandardMaterial({ color: 0x283646, roughness: 0.78, metalness: 0.31 });
  const trenchMesh = new THREE.Mesh(roadGeometry(samples,[[-1.79,-0.05],[1.79,-0.05]]),basalt);
  trenchMesh.receiveShadow = true;
  const pathGlowMat = createPathGlowMaterial();
  const pathGlowMesh = new THREE.Mesh(roadGeometry(samples,[[-1.42,0.015],[1.42,0.015]]),pathGlowMat);
  pathGlowMesh.renderOrder = -1;
  worldGroup.add(trenchMesh,pathGlowMesh);
  for (const sign of [-1,1]) {
    const rail = [[1.38,0.025],[1.45,0.20],[1.53,0.24],[1.60,0.37],[1.72,0.40],[1.81,0.32]]
      .map(([x,y]) => [sign*x,y]).sort((a,b) => a[0]-b[0]);
    const mesh = new THREE.Mesh(roadGeometry(samples,rail),steel);
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
  }
  const fixtures = new Assembly();
  const pathLamp = enamel(0x54dcd9, 0.95);
  for (let i=4; i<samples.length-3; i+=9) {
    const {p,side} = samples[i];
    const yaw = Math.atan2(-side.z,side.x);
    for (const sign of [-1,1]) {
      const width = bankOffset(samples[i], sign*1.67);
      const x = p.x+side.x*width, z = p.z+side.z*width;
      fixtures.add(box(0.32,0.15,0.47),alloy,[x,0.435,z],[0,yaw,0],carbon);
      fixtures.add(box(0.18,0.025,0.24),pathLamp,[x,0.518,z],[0,yaw,0]);
    }
  }

  const pads = [];
  const baseGeo = cylinder(1.38,1.56,0.28);
  const innerGeo = cylinder(1.18,1.31,0.12);
  const runeGeo = new THREE.RingGeometry(1.03,1.085,6);
  PAD_COORDS.forEach(([x,z],index) => {
    const group = new THREE.Group();
    group.position.set(x, 0.33, z);
    const base = new THREE.Mesh(baseGeo, steel);
    base.position.y = 0.15;
    const inner = new THREE.Mesh(innerGeo,basalt);
    inner.position.y = 0.31;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x37c7c0, transparent: true, opacity: 0.64, depthWrite: false });
    const ring = new THREE.Mesh(runeGeo,ringMat);
    ring.rotation.x = -Math.PI/2;
    ring.position.y = 0.382;
    for (const part of [base,inner,ring]) part.userData.padIndex = index;
    base.receiveShadow = inner.receiveShadow = true;
    group.add(base,inner,ring);
    worldGroup.add(group);
    for (let j=0; j<6; j++) {
      const a = j*Math.PI/3, dx = Math.sin(a), dz = Math.cos(a);
      fixtures.add(box(0.078,0.027,0.12),pathLamp,[x+dx*0.94,0.715,z+dz*0.94],[0,a,0]);
      if (j%2) continue;
      fixtures.add(box(0.36,0.14,0.32),alloy,[x+dx*1.30,0.64,z+dz*1.30],[0,a,0],titanium);
      fixtures.add(box(0.16,0.025,0.19),alloy,[x+dx*1.30,0.718,z+dz*1.30],[0,a,0],brass);
    }
    pads.push({index,x,z,position:new THREE.Vector3(x,0.71,z),group,ring,ringMat,
      hitMeshes:[base,inner,ring],tower:null});
  });
  fixtures.finish(worldGroup,false);

  const riftGroup = new THREE.Group();
  riftGroup.position.set(-1,0.12,-15.4);
  worldGroup.add(riftGroup);
  const gate = new Assembly(), warning = enamel(0xe82c52,1.08);
  const pier = [[1.63,0],[2.67,0],[2.56,1.2],[2.22,4.0],[1.13,5.08],[0.69,4.83],[1.65,3.55]];
  for (const sign of [-1,1]) {
    const yaw = sign < 0 ? Math.PI : 0;
    gate.add(plate(pier,1.1,0.08),alloy,[0,0,0],[0,yaw,0],carbon);
    for (let j=0; j<6; j++) {
      const x = sign*(2.14-j*0.043);
      gate.add(box(0.78,0.105,1.36),alloy,[x,0.75+j*0.46,0],[0,0,sign*0.18],titanium);
    }
    gate.add(box(0.12,2.50,0.12),warning,[sign*1.94,1.96,0.62],[0,0,sign*0.08]);
    gate.add(plate([[1.03,4.55],[1.72,3.85],[1.86,3.93],[1.16,4.76]],0.08),
      alloy,[0,0,sign*0.62],[0,yaw,0],brass);
    gate.add(cylinder(0.23,0.38,1.35),alloy,[sign*2.85,0.72,0.55],[0,0,0],gunmetal);
    gate.add(cylinder(0.11,0.18,0.65),warning,[sign*2.85,1.57,0.55]);
  }
  gate.add(ring(1.95,0.18,32),alloy,[0,2.65,0],[0,0,0],titanium);
  gate.add(ring(1.80,0.043,48),warning,[0,2.65,0.13]);
  gate.finish(riftGroup);
  const riftMat = createRiftMaterial();
  const vortex = new THREE.Mesh(new THREE.CircleGeometry(1.82,64),riftMat);
  vortex.position.set(0,2.65,0);
  riftGroup.add(vortex);

  const coreGroup = new THREE.Group();
  coreGroup.position.set(0,0.32,14.2);
  worldGroup.add(coreGroup);
  const reactor = new Assembly(), coolant = enamel(0xf08732,1.05);
  reactor.add(cylinder(2.61,2.95,0.50),alloy,[0,0.24,0],[0,0,0],gunmetal);
  reactor.add(cylinder(2.32,2.64,0.24),alloy,[0,0.59,0],[0,0,0],titanium);
  reactor.add(cylinder(1.52,2.14,0.75,12),alloy,[0,1.02,0],[0,0,0],carbon);
  reactor.add(cylinder(1.54,1.34,0.14,12),coolant,[0,1.46,0]);
  reactor.add(cylinder(1.63,1.44,0.19,12),alloy,[0,1.58,0],[0,0,0],brass);
  for (let i=0; i<6; i++) {
    const a=i*TAU/6;
    reactor.add(plate([[1.37,0.48],[2.49,0.48],[2.76,1.18],[1.91,3.18],[1.61,3.27],[1.72,1.55]],0.44),
      alloy,[0,0,0],[0,-a,0],gunmetal);
    const x = Math.cos(a), z = Math.sin(a);
    reactor.add(cylinder(0.067,0.094,1.95,8),coolant,[x*1.72-z*0.25,1.91,z*1.72+x*0.25]);
    for (let j=0; j<3; j++) {
      const r=2.39-j*0.14;
      reactor.add(box(0.24,0.085,0.51),alloy,[x*r,1.69+j*0.31,z*r],[0,-a,0],titanium);
    }
  }
  reactor.finish(coreGroup);
  const coreCrystalMat = createThermalCoreMaterial();
  const coreCrystal = new THREE.Mesh(new THREE.IcosahedronGeometry(0.89,1),coreCrystalMat);
  coreCrystal.scale.set(0.91,1.18,0.91);
  coreGroup.add(coreCrystal);
  function gyro(radius, finish) {
    const group = new THREE.Group(), parts = new Assembly();
    parts.add(ring(radius,0.103,48),alloy,[0,0,0],[0,0,0],finish);
    parts.add(ring(radius-0.09,0.021,48),coolant);
    for (let i=0; i<8; i++) {
      const a=i*TAU/8;
      parts.add(box(0.22,0.32,0.22),alloy,[radius*Math.cos(a),radius*Math.sin(a),0],[0,0,a],titanium);
    }
    parts.finish(group);
    group.position.y = 3.12;
    coreGroup.add(group);
    return group;
  }
  const coreGyroA = gyro(1.73,brass), coreGyroB = gyro(1.35,titanium);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uTime: {value:0} }, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    side:THREE.DoubleSide, forceSinglePass:true,
    vertexShader:`varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`uniform float uTime; varying vec2 vUv;
      void main(){
        float streak=0.5+0.5*cos(vUv.x*62.83185+0.4*sin(uTime+vUv.y*8.0));
        gl_FragColor=vec4(0.92,0.28,0.035,(0.024+streak*0.065)*(1.0-smoothstep(0.0,1.0,vUv.y)));
      }`
  });
  const coreBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.68,0.30,14,24,1,true),beamMat);
  coreBeam.position.y=10.14;
  coreGroup.add(coreBeam);
  const motes = new Float32Array(40*3);
  const moteGeo = pointGeometry(motes);
  const updraft = new THREE.Points(moteGeo,new THREE.PointsMaterial({
    color:0xff9f40, size:0.067, transparent:true, opacity:0.76, depthWrite:false, blending:THREE.AdditiveBlending
  }));
  updraft.frustumCulled=false;
  coreGroup.add(updraft);

  const peaks = new THREE.Mesh(polarHorizon(fjordGeometry()),new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:0.88, metalness:0.12
  }));
  worldGroup.add(peaks);

  const mineralFinish = new THREE.MeshPhysicalMaterial({
    color:0x75b9cc, metalness:0.18, roughness:0.22, clearcoat:0.9, flatShading:true
  });
  const outcrops = new Assembly();
  for (const [x,z] of [[-16.8,-1.5],[-15.2,6.2],[16.5,-4.5],[15.4,8.2],[-10.5,-15.4],[11.2,-13.2],[-12.2,14.2],[11.8,14.5]]) {
    for(let k=0;k<3;k++) {
      const h=0.75+2.10*noise(x+k,z);
      outcrops.add(mineral(0.24+0.12*k,h),mineralFinish,[x+(k-1)*0.46,0.32,z+0.32*Math.sin(k)],[0.12*k,x,(k-1)*0.29]);
    }
  }
  outcrops.finish(worldGroup);
  const floeGeo = mineral(2.5,2.3);
  const floes = new THREE.InstancedMesh(floeGeo,mineralFinish,35);
  for(let i=0;i<floes.count;i++){
    const a=i*2.39996, r=28+noise(i,5)*28;
    dummy.position.set(Math.cos(a)*r,-4.32,Math.sin(a)*r);
    dummy.rotation.set(0.09*Math.sin(i),i*1.7,0.12*Math.cos(i));
    dummy.scale.set(0.55+1.15*noise(i,3),0.60+0.65*noise(i,1),0.5+0.8*noise(i,2));
    dummy.updateMatrix();
    floes.setMatrixAt(i,dummy.matrix);
  }
  worldGroup.add(floes);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uZenith: {value:new THREE.Color()}, uHaze: {value:new THREE.Color()},
      uRim: {value:new THREE.Color()}, uBend: {value:0}
    },
    vertexShader: `uniform float uBend; varying vec3 vSky;
      void main() {
        vSky=position/210.0;
        vec3 p=position;
        p.y-=uBend*max(length(p.xz)-26.0,0.0);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
      }`,
    fragmentShader: `uniform vec3 uZenith, uHaze, uRim; varying vec3 vSky;
      void main() {
        float horizon=exp(-abs(vSky.y-0.045)*8.5);
        float sunset=exp(-abs(vSky.y-0.025)*22.0)*smoothstep(0.54,0.98,vSky.z);
        gl_FragColor=vec4(uZenith*(0.66+0.34*horizon)+uHaze*(0.03+0.14*horizon)
                         +uRim*sunset*0.13,1.0);
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(210,48,24),skyMat);
  sky.renderOrder=-10;
  sky.frustumCulled=false;
  worldGroup.add(sky);

  const auroraMaterials=[];
  for(const [radius,y,h,seed] of [[111,30,26,0.6],[122,43,35,2.8],[137,58,48,5.4]]) {
    const mat=createAuroraCurtainMaterial(0x20ff98,0x1bd8de,0xc558e8,seed);
    auroraMaterials.push(mat);
    const curtain=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,h,168,4,true),mat);
    curtain.position.y=y;
    curtain.frustumCulled=false;
    curtain.renderOrder=-2;
    worldGroup.add(curtain);
  }

  // 9. Starfield
  const starCount = 650;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.01 + Math.random() * 0.99);
    const r = 163;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = polarHorizon(pointGeometry(starPos));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      color: 0xdff6ff,
      size: 0.23,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    })
  );
  stars.renderOrder = -3;
  worldGroup.add(stars);

  const viewAxis=new THREE.Vector3();
  let lastBend=-1;
  function frameHorizon(camera) {
    camera.getWorldDirection(viewAxis);
    const bend=THREE.MathUtils.clamp((-viewAxis.y-0.14)*1.88,0,1);
    if(Math.abs(bend-lastBend)<0.0005) return;
    lastBend=bend;
    peaks.morphTargetInfluences[0]=stars.morphTargetInfluences[0]=bend;
    seaMat.uniforms.uBend.value=bend;
    skyMat.uniforms.uBend.value=bend;
    for(const mat of auroraMaterials) mat.uniforms.uBend.value=bend;
    const matrices=floes.instanceMatrix.array;
    for(let i=0;i<floes.count;i++) {
      const offset=i*16;
      const radius=Math.hypot(matrices[offset+12],matrices[offset+14]);
      matrices[offset+13]=-4.32-bend*Math.max(0,radius-26);
    }
    floes.instanceMatrix.needsUpdate=true;
  }

  // 10. Falling Polar Snow Particles
  const snowCount = 900;
  const snowPos = new Float32Array(snowCount * 3);
  const snowScale = new Float32Array(snowCount);
  const snowPhase = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 62;
    snowPos[i * 3 + 1] = Math.random() * 34 - 2;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 62;
    snowScale[i] = 0.65 + Math.random() * 1.15;
    snowPhase[i] = Math.random();
  }
  const snowGeo = pointGeometry(snowPos);
  snowGeo.setAttribute('aScale', new THREE.BufferAttribute(snowScale, 1));
  snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(snowPhase, 1));
  const snowMatShader = createSnowMaterial();
  const snowPoints = new THREE.Points(snowGeo, snowMatShader);
  worldGroup.add(snowPoints);

  // Range Preview Ring & Pad Hover Highlight
  const rangeRingMat = new THREE.MeshBasicMaterial({
    color: 0x54f0ff,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 48), rangeRingMat);
  rangeRing.rotation.x = -Math.PI / 2;
  rangeRing.position.y = 0.22;
  rangeRing.visible = false;
  worldGroup.add(rangeRing);

  const rangeDisk = new THREE.Mesh(
    new THREE.CircleGeometry(1.0, 48),
    new THREE.MeshBasicMaterial({
      color: 0x54f0ff,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  rangeDisk.rotation.x = -Math.PI / 2;
  rangeDisk.position.y = 0.2;
  rangeDisk.visible = false;
  worldGroup.add(rangeDisk);

  function setMood(moodKey) {
    const m = MOODS[moodKey] || MOODS.aurora;
    applyEnvironment?.(MOODS[moodKey] ? moodKey : 'aurora');
    scene.background = new THREE.Color(m.bg);
    skyMat.uniforms.uZenith.value.setHex(m.bg);
    skyMat.uniforms.uHaze.value.setHex(m.hemiSky);
    skyMat.uniforms.uRim.value.setHex(m.rimColor);
    scene.fog = new THREE.FogExp2(m.fog, m.fogDensity);
    hemiLight.color.setHex(m.hemiSky);
    hemiLight.groundColor.setHex(m.hemiGround);
    hemiLight.intensity = m.hemiInt;
    sunLight.color.setHex(m.sunColor);
    sunLight.intensity = m.sunInt;
    sunLight.position.set(...m.sunPos);
    rimLight.color.setHex(m.rimColor);
    rimLight.intensity = m.rimInt;

    auroraMaterials.forEach((mat) => {
      mat.uniforms.uColorA.value.setHex(m.auroraA);
      mat.uniforms.uColorB.value.setHex(m.auroraB);
      mat.uniforms.uColorC.value.setHex(m.auroraC);
      mat.uniforms.uIntensity.value = m.auroraInt;
    });
    seaMat.uniforms.uDeepColor.value.setHex(m.seaDeep);
    seaMat.uniforms.uShallowColor.value.setHex(m.seaShallow);
    seaMat.uniforms.uAuroraColor.value.setHex(m.auroraA);
    snowMatShader.uniforms.uTint.value.setHex(m.snowTint);
    snowMatShader.uniforms.uWind.value = m.wind;
  }

  function showRangePreview(x, z, radius, colorHex = 0x54f0ff) {
    rangeRing.visible = true;
    rangeDisk.visible = true;
    rangeRing.position.set(x, 0.52, z);
    rangeDisk.position.set(x, 0.51, z);
    rangeRing.scale.set(radius, radius, 1);
    rangeDisk.scale.set(radius, radius, 1);
    rangeRingMat.color.setHex(colorHex);
    rangeDisk.material.color.setHex(colorHex);
  }

  function hideRangePreview() {
    rangeRing.visible = false;
    rangeDisk.visible = false;
  }

  function update(elapsed, dt, coreHealthRatio = 1.0, hoveredPadIndex = -1, selectedPadIndex = -1) {
    auroraMaterials.forEach((m) => { m.uniforms.uTime.value = elapsed; });
    seaMat.uniforms.uTime.value = elapsed;
    snowMatShader.uniforms.uTime.value = elapsed;
    pathGlowMat.uniforms.uTime.value = elapsed;
    coreCrystalMat.uniforms.uTime.value = elapsed;
    coreCrystalMat.uniforms.uHealth.value = coreHealthRatio;

    riftMat.uniforms.uTime.value = elapsed;
    beamMat.uniforms.uTime.value = elapsed;
    floes.rotation.y = Math.sin(elapsed*0.035)*0.024;
    floes.position.y = Math.sin(elapsed*0.51)*0.09;
    for (let i=0; i<motes.length/3; i++) {
      const h = (i*0.618034+elapsed*(0.16+0.013*(i%5)))%1;
      const a = i*2.39996+h*3.1;
      motes[i*3] = Math.cos(a)*(0.42+h*0.65);
      motes[i*3+1] = 2.64+h*4.8;
      motes[i*3+2] = Math.sin(a)*(0.42+h*0.65);
    }
    moteGeo.attributes.position.needsUpdate = true;

    // Animate Thermal Core Reactor
    coreCrystal.rotation.y = elapsed * 0.9;
    coreCrystal.position.y = 3.12 + Math.sin(elapsed * 2.2) * 0.09;
    coreGyroA.rotation.x = elapsed * 0.85;
    coreGyroA.rotation.y = elapsed * 0.55;
    coreGyroB.rotation.y = -elapsed * 1.15;
    coreGyroB.rotation.z = elapsed * 0.75;
    coreLight.color.setHex(coreHealthRatio < 0.35 ? 0xff3b52 : 0xff9838);
    coreLight.intensity = 3.1 + Math.sin(elapsed * 4.5) * 0.5;

    // Animate Pad Rings
    pads.forEach((pad) => {
      const isHover = pad.index === hoveredPadIndex;
      const isSel = pad.index === selectedPadIndex;
      if (pad.tower) {
        pad.ringMat.color.setHex(isSel ? 0xffd166 : 0x3b86b8);
        pad.ringMat.opacity = isSel ? 0.92 : 0.36;
      } else {
        pad.ringMat.color.setHex(isHover ? 0xffe07a : 0x4df7d5);
        pad.ringMat.opacity = isHover ? 0.95 : 0.48 + 0.18 * Math.sin(elapsed * 2.6 + pad.index);
      }
      pad.ring.rotation.z = elapsed * (isHover || isSel ? 1.4 : 0.35);
    });
  }

  setMood('aurora');

  return {
    worldGroup,
    pathCurve,
    pads,
    corePosition: new THREE.Vector3(0, 1.8, 14.2),
    riftPosition: new THREE.Vector3(-1.0, 2.2, -15.2),
    setMood,
    frameHorizon,
    showRangePreview,
    hideRangePreview,
    update
  };
}
