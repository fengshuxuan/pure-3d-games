import * as THREE from 'three';

// A fixed-time path with a live attachment at its head. Samples move with the
// surrounding air, so boosting and barrel rolls leave continuous curved wakes.
export class RibbonTrail {
  constructor(scene, color, width, seconds, sampleCount = 28) {
    this.scene = scene;
    this.interval = seconds / (sampleCount - 2);
    this.points = Array.from({length: sampleCount}, () => new THREE.Vector3());
    this.curve = new THREE.CatmullRomCurve3(this.points);
    this.previous = new THREE.Vector3();
    this.sample = new THREE.Vector3();
    this.tangent = new THREE.Vector3();
    this.steps = sampleCount * 3;
    this.vertices = new Float32Array(this.steps * 6);
    const uv = [], indices = [];
    for (let i = 0; i < this.steps; i++) {
      const t = i / (this.steps - 1);
      uv.push(-1,t,1,t);
      const j = i*2;
      if (i+1 < this.steps) indices.push(j,j+1,j+2,j+1,j+3,j+2);
    }
    const geo = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(this.vertices,3).setUsage(THREE.DynamicDrawUsage);
    this.tangents = new THREE.BufferAttribute(new Float32Array(this.vertices.length),3)
      .setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position',this.positions);
    geo.setAttribute('pathTangent',this.tangents);
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {uColor: {value: new THREE.Color(color)}, uWidth: {value: width}},
      vertexShader: /* glsl */ `
        attribute vec3 pathTangent;
        uniform float uWidth;
        varying vec2 vTrail;
        void main() {
          vec4 mv = modelViewMatrix*vec4(position,1.0);
          vec3 dir = mat3(modelViewMatrix)*pathTangent;
          vec3 side = cross(dir,-mv.xyz);
          vec2 across = length(side.xy) > .0001 ? side.xy/max(.0001,length(side.xy)) : vec2(1,0);
          mv.xy += across*uv.x*uWidth*pow(max(0.0,1.0-uv.y),.7);
          vTrail = uv;
          gl_Position = projectionMatrix*mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec2 vTrail;
        void main() {
          float edge = 1.0-smoothstep(.08,1.0,abs(vTrail.x));
          float fade = pow(max(0.0,1.0-vTrail.y),1.6);
          gl_FragColor = vec4(uColor*(.78+.72*edge),.76*fade*edge);
        }
      `
    });
    this.mesh = new THREE.Mesh(geo,mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.ready = false;
  }

  update(head, dt, drift = 0) {
    if (!this.ready) {
      for (const p of this.points) p.copy(head);
      this.previous.copy(head);
      this.remainder = 0;
      this.ready = true;
    }
    for (const p of this.points) p.z += drift*dt;
    for (let at = this.interval-this.remainder; at <= dt; at += this.interval) {
      const p = this.points.pop();
      p.lerpVectors(this.previous,head,at/Math.max(dt,.00001));
      p.z += drift*(dt-at);
      this.points.splice(1,0,p);
    }
    this.remainder = (this.remainder+dt)%this.interval;
    this.points[0].copy(head);
    this.previous.copy(head);
    for (let i=0; i<this.steps; i++) {
      this.curve.getPoint(i/(this.steps-1),this.sample);
      this.positions.setXYZ(i*2,this.sample.x,this.sample.y,this.sample.z);
      this.positions.setXYZ(i*2+1,this.sample.x,this.sample.y,this.sample.z);
    }
    for (let i=0; i<this.steps; i++) {
      const a = Math.max(0,i-1)*6, b = Math.min(this.steps-1,i+1)*6;
      this.tangent.set(this.vertices[b]-this.vertices[a],this.vertices[b+1]-this.vertices[a+1],
        this.vertices[b+2]-this.vertices[a+2]);
      this.tangents.setXYZ(i*2,this.tangent.x,this.tangent.y,this.tangent.z);
      this.tangents.setXYZ(i*2+1,this.tangent.x,this.tangent.y,this.tangent.z);
    }
    this.positions.needsUpdate = this.tangents.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
