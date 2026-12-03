import * as THREE from 'three';
import { batchParts, box, ellipsoid, hull, part, sprayWake } from './geometry.js';

const LANES = [-6.3, -2.1, 2.1, 6.3];
const TARGETS = [...LANES, -4.2, 0, 4.2, -7.08, 7.08];
const clamp = THREE.MathUtils.clamp;
const steerTo = (goal, x, vx) => clamp((goal - x) * 1.15 - vx * .105, -1, 1);
const droneX = (o,time) => clamp(o.baseX + Math.sin(time*o.swayFreq+o.swayPhase)*o.swayAmp,-7.4,7.4);
const EMPTY = [];
const STEP = .085;
const PHASE_STEPS = 3;
const BEAM_WIDTH = 16;

function hologram(clock, color) {
  return new THREE.ShaderMaterial({
    uniforms:{uTime:clock,uTint:{value:new THREE.Color(color)}},
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 vUv; varying float vFace;
      void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);
        vFace=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz)));
        gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform float uTime;uniform vec3 uTint;varying vec2 vUv;varying float vFace;
      void main(){float scan=pow(.5+.5*cos(vUv.y*46.-uTime*6.2),9.);
        float alpha=pow(1.-vUv.y,1.6)*(.08+.25*scan)*(.4+.6*vFace);
        gl_FragColor=vec4(uTint*1.6,alpha);}`
  });
}

export class TrafficManager {
  constructor(scene) {
    this.scene=scene; this.obstacles=[]; this.pickups=[]; this.sparks=[];
    this.spawnTimer=.8; this.pickupTimer=1.4;
    this.aiTarget=0; this.nextPlanTime=0; this.aiBrake=false; this.aiClear=false;
    this.clock={value:0}; this._initSharedMaterials();
    this.batches={};
    for(const type of ['sedan','truck','drone']){
      const group=this._vehicleModel(type);
      this.batches[type]=group.children.map(part=>{
        // Even at minimum closing speed fewer than 100 vehicles fit in the spawn window.
        const batch=new THREE.InstancedMesh(part.geometry,part.material,128);
        batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        batch.count=0; batch.frustumCulled=false; scene.add(batch);
        return batch;
      });
    }
    this.wakes={
      sedan:sprayWake(25,1.02,2.45,0x8f9fbf,this.clock),
      truck:sprayWake(32,1.30,3.3,0xaf9e92,this.clock),
      drone:sprayWake(18,.66,1.75,0xb090aa,this.clock)
    };
    this.pickupModels=[this._pickupModel(false),this._pickupModel(true)];
  }

  _initSharedMaterials() {
    const alloy=(color,roughness)=>new THREE.MeshStandardMaterial({color,roughness,metalness:.54});
    const led=(color,intensity)=>new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(intensity)});
    this.armor=alloy(0x657887,.31); this.trim=alloy(0x8693a3,.25);
    this.cargo=alloy(0x596b75,.39); this.glass=alloy(0x214157,.15);
    this.red=led(0xff3455,3.4); this.amber=led(0xffad52,2.4); this.cyan=led(0x53eaff,2.8);
    this.coreGlass=new THREE.MeshStandardMaterial({color:0x52eeff,metalness:.6,roughness:.15,
      emissive:0x087caa,emissiveIntensity:1.6,flatShading:true});
    this.beams=[hologram(this.clock,0x32dfff),hologram(this.clock,0xffae44)];
    this.reflectionColors={sedan:new THREE.Color(0xff3159).multiplyScalar(2.8),
      truck:new THREE.Color(0xff903e).multiplyScalar(3.1),drone:new THREE.Color(0xff3f94).multiplyScalar(3.0),
      core:new THREE.Color(0x32e4ff).multiplyScalar(3.1),gate:new THREE.Color(0xffbf47).multiplyScalar(3.4)};
  }

  _vehicleModel(type) {
    const g=new THREE.Group(), truck=type==='truck';
    if(type==='drone'){
      part(g,hull([[-1.06,.14,1.4,1.65],[-.4,.81,1.27,1.92],[.45,.89,1.24,1.82],[.98,.37,1.40,1.69]]),this.armor);
      for(const side of [-1,1]){
        for(const z of [-.54,.54]){
          const duct=part(g,new THREE.TorusGeometry(.32,.075,7,18),this.trim,side*.90,1.48,z);
          duct.rotation.x=Math.PI/2;
          ellipsoid(g,this.cyan,side*.90,1.46,z,.22,.043,.22);
        }
        for(let i=0;i<3;i++)box(g,this.red,side*(.12+i*.145),1.55,.96-i*.065,.10,.11,.06);
        box(g,this.amber,side*.53,1.79,-.2,.18,.065,.10);
      }
    }else{
      const w=truck?1.32:1.04, rear=truck?4.48:2.25;
      const body=truck?[[-4.76,.83,.39,1.38],[-4.12,1.24,.25,1.86],[-2.60,w,.24,1.64],
        [3.92,w,.23,1.29],[rear,1.17,.34,1.15]]:
        [[-2.32,.72,.34,.65],[-1.74,w,.25,.87],[-.61,w,.22,1.04],
         [1.22,w,.23,1.03],[rear,.91,.36,.87]];
      part(g,hull(body),this.armor);
      const cab=truck?[[-4.62,.82,1.30,1.42],[-3.92,1.13,1.45,2.35],[-2.74,1.10,1.49,2.43]]:
        [[-1.22,.74,.83,.91],[-.59,.78,.89,1.43],[.45,.79,.91,1.50],[1.36,.86,.91,1.02]];
      part(g,hull(cab),this.glass);
      if(truck){
        part(g,hull([[-2.60,1.20,.94,2.65],[-2.24,1.37,.85,3.08],[4.08,1.37,.88,3.08],
          [4.47,1.23,1.,2.86]]),this.cargo);
        for(let j=0;j<5;j++){
          for(const side of [-1,1])box(g,this.trim,side*1.38,1.91,-1.92+j*1.44,.067,1.85,.12);
        }
        box(g,this.armor,0,1.93,4.49,2.20,1.46,.07);
        for(const s of [-1,1]){
          box(g,this.cargo,s*.54,1.91,4.55,.98,1.32,.064);
          box(g,this.trim,s*.52,1.87,4.61,.064,1.23,.047).rotation.z=s*.65;
          box(g,this.amber,s*1.18,1.79,4.49,.045,1.35,.09);
          for(let j=0;j<3;j++)box(g,this.amber,s*(.46+j*.18),1.35,4.60,.076,.26,.028).rotation.z=-.62;
        }
        box(g,this.trim,0,1.96,4.60,.075,1.65,.055);
        for(const side of [-1,1])box(g,this.amber,side*.97,2.72,4.49,.32,.095,.08);
      }else{
        part(g,hull([[-.62,.63,1.39,1.43],[.33,.70,1.44,1.53],[.56,.60,1.40,1.49]]),this.armor);
        box(g,this.trim,0,1.06,1.81,1.88,.09,.24);
        box(g,this.glass,0,.67,2.265,1.62,.21,.052);
        box(g,this.amber,0,.52,2.285,.34,.09,.031);
      }
      for(const side of [-1,1]){
        for(let j=0;j<4;j++){
          box(g,this.red,side*(w*.4+j*.16),.73+j*.025,rear+.015-j*.032,.12,.13,.10);
        }
        for(const z of truck?[-3.6,.2,3.4]:[-1.34,1.38]){
          ellipsoid(g,this.trim,side*(w-.04),.34,z,.16,.18,.48);
          box(g,truck?this.amber:this.cyan,side*w,.238,z,.16,.055,.66);
        }
        box(g,truck?this.amber:this.cyan,side*w,.49,0,.066,.055,truck?6.9:3.4);
        box(g,this.amber,side*(truck?.87:.59),truck?2.39:1.47,truck?-2.84:.29,.11,.05,.12);
      }
    }
    return batchParts(g);
  }

  _pickupModel(gate) {
    const g=new THREE.Group(), tint=gate?this.amber:this.cyan;
    const crystal=part(g,new THREE.OctahedronGeometry(gate?.31:.44),this.coreGlass,0,1.08,0);
    crystal.scale.y=1.42; crystal.name='crystal';
    const ring=part(g,new THREE.TorusGeometry(gate?1.62:.69,gate?.066:.035,8,48,
      gate?Math.PI:Math.PI*2),tint,0,gate?.12:1.08,0);
    ring.name='halo';
    if(gate){
      for(const side of [-1,1]){
        box(g,this.trim,side*1.62,.21,0,.32,.42,.48);
        box(g,tint,side*1.62,.36,.23,.26,.07,.04);
      }
      part(g,new THREE.TorusGeometry(1.75,.022,6,48,Math.PI),tint,0,.12,0);
    }else{
      const orbit=part(g,new THREE.TorusGeometry(.60,.018,6,36),this.amber,0,1.08,0);
      orbit.rotation.y=.98; orbit.rotation.x=.40;
    }
    const height=gate?4.1:3.2;
    part(g,new THREE.CylinderGeometry(.09,gate?.62:.40,height,18,1,true),
      this.beams[gate?1:0],0,height*.5,0);
    return g;
  }

  _spawnWave(sector, depth=-225) {
    const lanes=[...LANES];
    const count=Math.random()<(sector>=2?.68:.42)?2:1;
    for(let i=0;i<count;i++){
      const lane=lanes.splice(Math.floor(Math.random()*lanes.length),1)[0];
      const z=depth-Math.random()*24;
      if(this.obstacles.some(o=>Math.abs(o.baseX-lane)<1.5 && Math.abs(o.mesh.position.z-z)<26)) continue;
      const r=Math.random(), type=r<.52?'sedan':r<.80?'truck':'drone';
      const truck=type==='truck',drone=type==='drone';
      const baseSpeed=drone?10+Math.random()*10:truck?15+Math.random()*9:22+Math.random()*14;
      const mesh=new THREE.Object3D(); mesh.position.set(lane,0,z);
      const wake=this.wakes[type].clone(); this.scene.add(wake);
      this.obstacles.push({type,mesh,wake,baseX:lane,baseSpeed,halfW:truck?1.42:drone?1.15:1.12,
        halfL:truck?4.85:drone?1.1:2.35,swayAmp:1.35+Math.random()*.9,
        swayFreq:1.6+Math.random()*1.1,swayPhase:Math.random()*Math.PI*2,
        hit:false,nearMissed:false,reflectionColor:this.reflectionColors[type],
        lampHeight:truck?1.8:drone?1.55:.76,lampZ:truck?4.48:drone?.6:2.25});
    }
  }

  _spawnPickup(depth=-215) {
    const x=LANES[Math.floor(Math.random()*4)];
    if(this.obstacles.some(o=>Math.abs(o.baseX-x)<1.8 && Math.abs(o.mesh.position.z-depth)<12))return;
    const isGate=Math.random()<.24;
    const mesh=this.pickupModels[isGate?1:0].clone();
    mesh.position.set(x,0,depth); this.scene.add(mesh);
    mesh.userData.spinMesh=mesh.getObjectByName('crystal');
    mesh.userData.haloMesh=isGate?null:mesh.getObjectByName('halo');
    this.pickups.push({mesh,x,isGate,radius:isGate?1.8:1.25,lampHeight:1.05,lampZ:0,
      reflectionColor:this.reflectionColors[isGate?'gate':'core']});
  }

  _getSparkTexture() {
    if (this._sparkTex) return this._sparkTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.22)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    this._sparkTex = new THREE.CanvasTexture(c);
    return this._sparkTex;
  }

  spawnBurst(x, y, z, colorHex, count = 22) {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      velocities.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          1.2 + Math.random() * 6.5,
          (Math.random() - 0.5) * 8
        )
      );
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      map: this._getSparkTexture(),
      size: 0.42,
      transparent: true,
      opacity: 0.95,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.sparks.push({ pts, velocities, life: 0.52, maxLife: 0.52 });
  }

  computeAutopilotSteer(bikeX, vx = 0, speed = 56, time = this.clock.value) {
    if (time >= this.nextPlanTime) {
      this._planRoute(bikeX, vx, speed, time);
      this.nextPlanTime = time + .09;
    }
    const steer = steerTo(this.aiTarget, bikeX, vx);
    return { steer, brake: this.aiBrake, boost: this.aiClear && Math.abs(this.aiTarget-bikeX)<.5 };
  }

  _planRoute(bikeX, vx, speed, time) {
    // Sample moving footprints once. Every candidate path sees the same truck lengths,
    // closing speeds and future drone sway, including objects already alongside the bike.
    const samples = [];
    let closest = Infinity, lastStep = 0;
    for (const o of this.obstacles) {
      const z = o.mesh.position.z, extent = o.halfL + 1.65;
      if (z < -115 || z > extent || o.hit) continue;
      const closing = Math.max(18, speed-o.baseSpeed);
      const enter = Math.max(0, (-z-extent)/closing - .09);
      const leave = (-z+extent)/closing + .11;
      closest = Math.min(closest, enter);
      const end = Math.ceil(leave/STEP);
      for (let i=Math.max(1, Math.floor(enter/STEP)); i<=end; i++) {
        const ox = o.type==='drone' ? droneX(o,time+i*STEP) : o.baseX;
        (samples[i] ??= []).push({x:ox, width:o.halfW+.52, extra:o.type==='drone'?.55:.34});
      }
      lastStep = Math.max(lastStep,end);
    }
    const rewards = this.pickups.map(p => ({
      step:Math.round(-p.mesh.position.z/(speed*STEP)), x:p.x, radius:p.radius
    }));
    // A short beam search can stay put for one car, then change lanes for the
    // next. Deduplication keeps different positions and lateral velocities alive.
    const stages = Math.max(3,Math.ceil(lastStep/PHASE_STEPS));
    let paths = [{x:bikeX, vx, cost:0, risk:0, first:this.aiTarget}];
    const response = 1-Math.exp(-10.5*STEP);
    for (let stage=0; stage<stages; stage++) {
      const next = new Map();
      const discount = 1/(1+stage*.30);
      for (const path of paths) for (const goal of TARGETS) {
        let x=path.x, v=path.vx, cost=path.cost, risk=path.risk;
        for (let sub=1; sub<=PHASE_STEPS; sub++) {
          const step=stage*PHASE_STEPS+sub;
          v+=(steerTo(goal,x,v)*16.5-v)*response;
          x=clamp(x+v*STEP,-7.85,7.85);
          cost+=discount*(Math.abs(v)*.014 + Math.max(0,Math.abs(x)-6.45)*.21);
          for (const ob of samples[step] ?? EMPTY) {
            const clearance=Math.abs(x-ob.x)-ob.width;
            const deficit=Math.max(0,ob.extra-clearance);
            const penalty=deficit*deficit*115 + Math.max(0,-clearance)*230;
            cost+=discount*penalty;
            if(stage<3) risk=Math.max(risk,penalty);
          }
          for(const p of rewards) if(step===p.step) {
            cost-=.9*Math.max(0,1-Math.abs(x-p.x)/p.radius);
          }
        }
        const first=stage===0?goal:path.first;
        if(stage===0) cost+=Math.abs(first-this.aiTarget)*.045;
        cost+=Math.min(Math.abs(Math.abs(x)-2.1),Math.abs(Math.abs(x)-6.3))*.09*discount;
        const key=Math.round(x*1.5)*32+Math.round(v*.30);
        if(!next.has(key) || cost<next.get(key).cost) next.set(key,{x,v,cost,risk,first});
      }
      paths=[...next.values()].sort((a,b)=>a.cost-b.cost).slice(0,BEAM_WIDTH);
    }
    this.aiTarget=paths[0].first;
    this.aiBrake=paths[0].risk>2 || (closest<.85 && Math.abs(this.aiTarget-bikeX)>2.0);
    this.aiClear=!this.aiBrake && closest>1.35;
  }

  reset() {
    for(const o of this.obstacles)this.scene.remove(o.wake);
    for(const p of this.pickups)this.scene.remove(p.mesh);
    for(const s of this.sparks)this._removeBurst(s);
    this.obstacles.length=0;this.pickups.length=0;this.sparks.length=0;
    for(const batches of Object.values(this.batches))for(const b of batches)b.count=0;
    this.spawnTimer=.6;this.pickupTimer=1.2;this.aiTarget=0;this.nextPlanTime=-Infinity;
    this._spawnWave(1,-58);this._spawnWave(1,-135);this._spawnPickup(-98);
  }

  _removeBurst(s) {
    this.scene.remove(s.pts); s.pts.geometry.dispose(); s.pts.material.dispose();
  }

  _drawTraffic() {
    const counts={sedan:0,truck:0,drone:0};
    for(const o of this.obstacles){
      const i=counts[o.type]++;
      o.mesh.updateMatrix();
      for(const batch of this.batches[o.type])batch.setMatrixAt(i,o.mesh.matrix);
      o.wake.visible=o.mesh.position.z > -55;
      o.wake.position.set(o.mesh.position.x,.02,o.mesh.position.z+o.halfL*.85);
    }
    for(const [type,batches] of Object.entries(this.batches))for(const b of batches){
      b.count=counts[type]; b.instanceMatrix.needsUpdate=b.count>0;
    }
  }

  update(dt, time, playerSpeed, bike, sector, callbacks) {
    this.clock.value = time;
    // Spawn cadence tightens gently with sector & speed
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnWave(sector);
      const baseInterval = Math.max(0.42, 1.18 - sector * 0.14 - (playerSpeed - 50) * 0.004);
      this.spawnTimer = baseInterval * (0.78 + Math.random() * 0.44);
    }

    this.pickupTimer -= dt;
    if (this.pickupTimer <= 0) {
      this._spawnPickup();
      this.pickupTimer = 1.85 + Math.random() * 1.4;
    }

    const bikeHalfW = 0.52;
    const bikeHalfL = 1.45;

    // Update obstacles & check collisions / near-misses
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      const relSpeed = Math.max(18, playerSpeed - o.baseSpeed);
      o.mesh.position.z += relSpeed * dt;

      if (o.type === 'drone') {
        o.mesh.position.x = droneX(o, time);
        o.mesh.rotation.y += dt * 2.2;
      }

      const ox = o.mesh.position.x;
      const oz = o.mesh.position.z;
      const dx = Math.abs(bike.x - ox);
      const dz = Math.abs(bike.z - oz);

      // Direct collision check
      if (!o.hit && dx < (o.halfW + bikeHalfW) * 0.88 && dz < (o.halfL + bikeHalfL) * 0.88) {
        o.hit = true;
        if (bike.invulnTimer <= 0) {
          this.spawnBurst(bike.x, 0.8, 0, 0xff2266, 28);
          callbacks.onHit(o);
        }
      }
      // Juicy Near-Miss check right as vehicle passes bike
      else if (!o.hit && !o.nearMissed && oz > 0.2 && oz < 4.5) {
        const clearance = dx - (o.halfW + bikeHalfW);
        if (clearance >= -0.05 && clearance < 1.55) {
          o.nearMissed = true;
          this.spawnBurst((bike.x + ox) * 0.5, 0.85, 0.3, 0xff4fa0, 12);
          callbacks.onNearMiss(o);
        }
      }

      if (oz > 24) {
        this.scene.remove(o.wake);
        this.obstacles.splice(i, 1);
      }
    }

    this._drawTraffic();

    // Update pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.mesh.position.z += playerSpeed * dt;

      if (p.mesh.userData.spinMesh) {
        p.mesh.userData.spinMesh.rotation.y += dt * 3.2;
        p.mesh.userData.spinMesh.position.y = 1.05 + Math.sin(time * 4.5 + i) * 0.14;
      }
      if (p.mesh.userData.haloMesh) {
        p.mesh.userData.haloMesh.rotation.x = Math.sin(time * 2.5 + i) * 0.7;
        p.mesh.userData.haloMesh.rotation.y -= dt * 2.4;
      }

      const dx = Math.abs(bike.x - p.x);
      const dz = Math.abs(bike.z - p.mesh.position.z);
      if (dx < p.radius && dz < 2.2) {
        this.spawnBurst(p.x, 1.0, 0, p.isGate ? 0xffcc44 : 0x00f0ff, 18);
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
        callbacks.onPickup(p);
        continue;
      }

      if (p.mesh.position.z > 18) {
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }

    // Update spark bursts
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this._removeBurst(s);
        this.sparks.splice(i, 1);
        continue;
      }
      const pos = s.pts.geometry.attributes.position;
      for (let j = 0; j < s.velocities.length; j++) {
        s.velocities[j].y -= 18 * dt;
        pos.array[j * 3]     += s.velocities[j].x * dt;
        pos.array[j * 3 + 1]  = Math.max(0.05, pos.array[j * 3 + 1] + s.velocities[j].y * dt);
        pos.array[j * 3 + 2] += (s.velocities[j].z + playerSpeed * 0.3) * dt;
      }
      pos.needsUpdate = true;
      s.pts.material.opacity = s.life / s.maxLife;
    }
  }
}
