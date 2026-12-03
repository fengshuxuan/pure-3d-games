import * as THREE from 'three';
import { Miniature, paint as p, TAU } from './miniature.js';
import { atmosphere, lightShaft } from './shaders.js';

const black = 0x283539,
  oxblood = 0xa54134,
  teal = 0x326f73;
const face = [Math.PI / 2, 0, 0],
  axle = [0, Math.PI / 2, 0];
const ruby = new THREE.MeshStandardMaterial({ color: 0xce2927, emissive: 0xfa3023, emissiveIntensity: 1.25 });
const envelopePaint = (i) => (i % 2 ? teal : oxblood);

function wheelset(z) {
  const wheel = new Miniature();
  wheel.rod([-0.44, 0, 0], [0.44, 0, 0], 0.049, black, 'metal');
  for (const s of [-1, 1]) {
    const x = s * 0.36;
    wheel.ring(x, 0, 0, 0.219, 0.037, p.steel, 'metal', axle, 24);
    wheel.ring(x + s * 0.025, 0, 0, 0.19, 0.023, oxblood, 'metal', axle, 24);
    wheel.oval(x, 0, 0, 0.074, 0.086, 0.086, p.brass, 'metal');
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      wheel.rod([x, 0, 0], [x, Math.sin(a) * 0.193, Math.cos(a) * 0.193], 0.025, oxblood, 'metal');
    }
  }
  const group = wheel.build();
  group.position.set(0, 0.3, z);
  return group;
}

export function locomotive(index) {
  const root = new THREE.Group(),
    m = new Miniature(),
    enamel = envelopePaint(index);
  m.box(0, 0.42, -0.02, 0.88, 0.15, 2.33, black, 'metal');
  m.box(0, 0.51, -0.02, 0.99, 0.055, 2.27, p.brass, 'metal');
  m.cylinder(0, 0.83, 0.27, 0.364, 0.38, 1.51, black, 'metal', 24, face);
  for (const z of [-0.35, -0.04, 0.39, 0.82, 0.99]) m.ring(0, 0.83, z, 0.373, 0.028, p.brass, 'metal');
  m.cylinder(0, 0.83, 1.04, 0.32, 0.36, 0.1, p.iron, 'metal', 20, face);
  m.ring(0, 0.83, 1.103, 0.269, 0.021, p.brass, 'metal');
  for (let i = 0; i < 14; i++) {
    const a = (TAU * i) / 14;
    m.oval(0.287 * Math.cos(a), 0.83 + 0.287 * Math.sin(a), 1.1, 0.024, 0.024, 0.016, p.steel, 'metal');
  }
  for (const side of [-1, 1]) {
    m.rod([side * 0.349, 0.955, -0.27], [side * 0.349, 0.955, 0.94], 0.024, p.brass, 'metal');
    for (const z of [-0.24, 0.15, 0.54, 0.9]) m.oval(side * 0.37, 0.84, z, 0.022, 0.027, 0.027, p.brass, 'metal');
    m.cylinder(side * 0.39, 0.38, 0.89, 0.12, 0.12, 0.4, p.copper, 'metal', 12, face);
  }
  // Flared chimney with a dark bore, polished lip and brass saddle.
  m.cylinder(0, 1.17, 0.71, 0.177, 0.21, 0.14, p.brass, 'metal');
  m.cylinder(0, 1.39, 0.71, 0.15, 0.108, 0.37, black, 'metal');
  m.cylinder(0, 1.59, 0.71, 0.226, 0.146, 0.16, p.brass, 'metal', 20);
  m.cylinder(0, 1.679, 0.71, 0.183, 0.183, 0.016, black, undefined, 20);
  m.oval(0, 1.19, 0.13, 0.195, 0.192, 0.194, p.brass, 'metal');
  m.cylinder(0, 1.22, -0.16, 0.037, 0.049, 0.29, p.brass, 'metal', 8);
  m.rod([-0.2, 1.13, 0.44], [-0.2, 1.4, 0.44], 0.026, p.brass, 'metal');
  m.rod([-0.2, 1.39, 0.44], [-0.07, 1.39, 0.44], 0.026, p.brass, 'metal');
  m.cylinder(-0.072, 1.31, 0.44, 0.052, 0.098, 0.125, p.brass, 'metal');
  m.box(0, 0.77, -0.76, 0.91, 0.52, 0.82, enamel);
  m.box(0, 1.18, -0.76, 0.84, 0.37, 0.74, p.glass, 'light');
  for (const x of [-0.45, 0.45])
    for (const z of [-1.16, -0.77, -0.36]) {
      m.box(x, 1.18, z, 0.07, 0.43, 0.063, p.wood);
      m.box(x, 0.97, z, 0.083, 0.065, 0.079, p.brass, 'metal');
    }
  m.box(0, 1.37, -0.76, 0.96, 0.09, 0.87, enamel);
  m.oval(0, 1.435, -0.76, 0.58, 0.111, 0.56, black, 'metal');
  for (const z of [-1.12, -0.41]) m.box(0, 1.17, z, 0.046, 0.39, 0.07, p.brass, 'metal');
  m.cylinder(0, 1.136, 1.01, 0.154, 0.157, 0.22, p.brass, 'metal', 16, face);
  m.oval(0, 1.136, 1.136, 0.114, 0.114, 0.047, p.glass, 'light');
  m.box(0, 0.45, 1.12, 0.89, 0.13, 0.13, enamel);
  // Pilot bars converge to a low V in front of the buffer beam.
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.09;
    m.rod([x, 0.4, 1.14], [x * 1.17, 0.12, 1.55 - Math.abs(x) * 0.55], 0.027, p.brass, 'metal');
  }
  for (const s of [-1, 1]) m.rod([0, 0.12, 1.56], [s * 0.465, 0.12, 1.32], 0.042, black, 'metal');
  m.box(0, 0.35, -1.22, 0.19, 0.13, 0.3, p.brass, 'metal');
  m.build(root);
  const wheels = [-0.73, -0.04, 0.65].map(wheelset);
  root.add(...wheels);
  const rods = [-1, 1].map((s) => {
    const bars = new Miniature();
    bars.box(0, 0, -0.04, 0.067, 0.073, 1.46, p.steel, 'metal');
    for (const z of [-0.73, -0.04, 0.65]) bars.oval(s * 0.036, 0, z, 0.039, 0.069, 0.066, p.brass, 'metal');
    const g = bars.build();
    g.position.x = s * 0.464;
    root.add(g);
    return g;
  });
  const beam = lightShaft(6.8, 1.13, 0.27);
  beam.position.set(0, 1.136, 1.17);
  root.add(beam);
  root.userData.beam = beam;
  root.userData.turnWheels = (angle) => {
    for (const w of wheels) w.rotation.x = angle;
    for (let i = 0; i < 2; i++) {
      const a = angle + (i * Math.PI) / 2;
      rods[i].position.y = 0.3 - Math.sin(a) * 0.115;
      rods[i].position.z = Math.cos(a) * 0.115;
    }
  };
  return root;
}

function archedRoof(batch, y, width, height, length, color) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, false, -Math.PI / 2, Math.PI);
  // After rotating about X, local +Z points up and the cylinder axis follows the coach.
  batch.piece(g, [0, y, 0], [width, length, height], color, 'metal', [-Math.PI / 2, 0, 0]);
  batch.box(0, y - 0.018, 0, width * 2, 0.046, length, color, 'metal');
}
export function carriage(index, tail) {
  const m = new Miniature(),
    enamel = envelopePaint(index);
  m.box(0, 0.305, 0, 0.85, 0.17, 2.0, black, 'metal');
  for (const x of [-0.37, 0.37])
    for (const z of [-0.63, 0.63]) {
      m.oval(x, 0.217, z, 0.08, 0.178, 0.178, black, 'metal');
      m.oval(x * 1.12, 0.217, z, 0.033, 0.078, 0.078, p.brass, 'metal');
    }
  m.box(0, 0.56, 0, 0.87, 0.42, 1.8, enamel);
  m.box(0, 0.91, 0, 0.89, 0.39, 1.82, p.cream);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 0.325;
      m.box(s * 0.45, 0.91, z, 0.038, 0.29, 0.27, p.beam);
      m.box(s * 0.472, 0.91, z, 0.017, 0.223, 0.214, p.glass, 'light');
      m.box(s * 0.486, 0.966, z, 0.016, 0.025, 0.214, p.wood);
      m.box(s * 0.488, 0.9, z, 0.013, 0.218, 0.02, p.wood);
    }
    for (const y of [0.43, 0.716, 1.105]) m.box(s * 0.455, y, 0, 0.033, 0.038, 1.84, p.brass, 'metal');
    m.box(0, 0.34, s * 1.015, 0.16, 0.11, 0.37, p.brass, 'metal');
    m.box(0, 0.71, s * 0.97, 0.44, 0.65, 0.15, p.beam);
    for (const dz of [0.943, 1.002]) m.box(0, 0.73, s * dz, 0.48, 0.62, 0.033, black);
    m.box(s * 0.44, 0.35, -0.8, 0.17, 0.068, 0.29, p.wood);
  }
  archedRoof(m, 1.105, 0.526, 0.141, 1.98, p.tile);
  m.box(0, 1.254, 0, 0.44, 0.15, 1.47, p.glass, 'light');
  for (const x of [-0.227, 0.227])
    for (const z of [-0.66, -0.38, 0, 0.38, 0.66]) m.box(x, 1.257, z, 0.033, 0.16, 0.05, p.wood);
  archedRoof(m, 1.323, 0.303, 0.081, 1.59, black);
  if (tail) {
    m.box(0.285, 0.7, -0.948, 0.19, 0.27, 0.11, p.brass, 'metal');
    m.oval(0.285, 0.71, -1.02, 0.071, 0.089, 0.047, 0xffffff, ruby);
  }
  return m.build();
}

// One billboard draw for all steam and embers. The wind, aging and rotation run on the GPU.
export class Exhaust {
  constructor(scene) {
    this.time = 0;
    this.cursor = 0;
    this.capacity = 224;
    const quad = new THREE.PlaneGeometry(1, 1),
      g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.attributes.position = quad.attributes.position;
    g.attributes.uv = quad.attributes.uv;
    this.origin = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3), 3).setUsage(
      THREE.DynamicDrawUsage
    );
    this.puff = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 4), 4).setUsage(
      THREE.DynamicDrawUsage
    );
    for (let i = 0; i < this.capacity; i++) this.puff.setXYZW(i, -100, 1, 0, 0);
    g.setAttribute('origin', this.origin);
    g.setAttribute('puff', this.puff);
    g.instanceCount = this.capacity;
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uTint: { value: new THREE.Color(0xffdfaf) } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        attribute vec3 origin;
        attribute vec4 puff;
        varying vec2 vUv;
        varying float vAge,vSeed,vSpark;
        void main(){
          float elapsed=max(0.,uTime-puff.x);
          vAge=clamp(elapsed/max(puff.y, 0.01),0.,1.); vSeed=puff.z; vSpark=puff.w;
          if (vAge >= 0.998 || puff.x < -50.0) {
            vUv = vec2(0.0);
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float a=puff.z*6.283+vAge*(1.+puff.z);
          vec3 p=origin;
          p.x+=elapsed*(.34+puff.z*.27)+(.12+.22*vAge)*(sin(a+vAge*6.)-sin(a));
          p.z+=.19*elapsed+vAge*.27*cos(a*1.7);
          p.y+=elapsed*(1.14+.62*puff.z+vSpark*.77);
          vec4 mv=viewMatrix*vec4(p,1.);
          float size=mix((.32+.37*puff.z)+vAge*(1.35+.67*puff.z),.094*(1.-vAge*.7),vSpark);
          mv.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*size;
          vUv=uv; gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint;
        varying vec2 vUv;
        varying float vAge,vSeed,vSpark;
        void main(){
          vec2 p=vUv*2.-1.;
          float lenP = length(p);
          float a = lenP > 1e-4 ? atan(p.y, p.x) : 0.0;
          float radius=lenP+(.075*sin(a*3.+vSeed*8.)+.037*cos(a*5.-vAge*3.))*lenP;
          float density=(1.-smoothstep(.31,.97,radius))*(1.-vAge)*(1.-vAge*.65);
          if (density < 0.002) discard;
          vec3 steam=mix(uTint,vec3(.97,.96,.88),clamp(.44+p.y*.29+.18*vAge,0.,1.));
          vec3 color=mix(steam,vec3(1.6,.68,.16),vSpark);
          gl_FragColor=vec4(clamp(color, vec3(0.0), vec3(3.0)), clamp(density*mix(.49,.93,vSpark)*smoothstep(0.,.07,vAge), 0.0, 1.0));
        }`
    });
    const mesh = new THREE.Mesh(g, this.material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
  }
  emit(world, spark = false) {
    const i = this.cursor++ % this.capacity,
      seed = Math.random();
    this.origin.setXYZ(i, world.x, world.y, world.z);
    this.puff.setXYZW(i, this.time, spark ? 0.65 + seed * 0.55 : 1.93 + seed * 0.71, seed, spark ? 1 : 0);
    this.origin.needsUpdate = true;
    this.puff.needsUpdate = true;
  }
  update(dt) {
    this.time += dt;
    this.material.uniforms.uTime.value = this.time;
  }
  setMood(key) {
    this.sparks = key === 'sunset' || key === 'night';
    this.material.uniforms.uTint.value.copy(atmosphere.uCloudTop.value).lerp(new THREE.Color(0xffe5b7), 0.42);
  }
}
