import * as THREE from 'three';
import {sampleWaveHeight,createSurfMaterial} from './shaders.js';
import {makeCraft} from './craft.js';
import {surface,mesh,beam,batch,TAU} from './geometry.js';
import {seaStack,collarShape,mineralMaterial} from './islands.js';

const steel=new THREE.MeshStandardMaterial({color:0x3c515a,metalness:.69,roughness:.33});
const ivory=new THREE.MeshStandardMaterial({color:0xf1e7ca,metalness:.22,roughness:.36});
const orange=new THREE.MeshStandardMaterial({color:0xf5592b,metalness:.27,roughness:.32});
const cyan=new THREE.MeshStandardMaterial({color:0x03a9bf,metalness:.31,roughness:.28});
const beacon=new THREE.MeshBasicMaterial({color:new THREE.Color(.15,1.10,1.18)});
const warm=new THREE.MeshBasicMaterial({color:new THREE.Color(1.32,.63,.085)});
const deckHeight=z=>1.51-.29*z;
const uvVertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1);}`;

function rampTemplate(clock,surf) {
  const root=new THREE.Group(), frame=new THREE.Group();
  const deck=new THREE.ShaderMaterial({
    uniforms:{uTime:clock},vertexShader:uvVertex,
    fragmentShader:`
      uniform float uTime; varying vec2 vUv;
      void main(){
        float x=abs(vUv.x*2.0-1.0), y=vUv.y;
        float ribs=step(.84,fract(y*34.0));
        vec3 col=mix(vec3(.041,.094,.125),vec3(.11,.19,.20),ribs);
        float edge=smoothstep(.81,.83,x);
        col=mix(col,mix(vec3(.98,.31,.032),vec3(.14,.09,.055),step(.64,fract(y*10.0+x*.83))),edge);
        float arrow=abs(fract(y*4.0-x*.72)-.48);
        float strip=(1.0-smoothstep(.077,.107,arrow))*(1.0-smoothstep(.56,.60,x));
        float run=.60+.40*cos(6.28318*(y+uTime*.72));
        col=mix(col,vec3(.055,1.04,1.12)*run,strip);
        gl_FragColor=vec4(col,1);
      }`
  });
  mesh(root,surface(1,1,(u,v)=>[(u-.5)*4.5,deckHeight((v-.5)*8.4),(v-.5)*8.4],true),deck);
  for(const s of [-1,1]){
    const x=s*2.15;
    const pontoon=mesh(frame,new THREE.LatheGeometry([[.02,-4.62],[.27,-4.27],[.37,-3.78],
      [.37,3.65],[.29,4.08],[.035,4.45]].map(([r,z])=>new THREE.Vector2(r,z)),12),orange,x,.19,0);
    pontoon.rotation.x=Math.PI/2;
    beam(frame,steel,[x,.32,-4.14],[x,.32,4.14],.09);
    beam(frame,steel,[x,deckHeight(-4.14)-.07,-4.14],[x,deckHeight(4.14)-.07,4.14],.10);
    for(let j=0;j<5;j++){
      const z=-4.05+j*1.62, end=z+1.62;
      beam(frame,steel,[x,.36,z],[x,deckHeight(z)-.11,z],.051);
      beam(frame,ivory,[x,.36,end],[x,deckHeight(z)-.11,z],.052);
      if(j%2===0) beam(frame,beacon,[x,deckHeight(z)+.035,z],[x,deckHeight(z+.81)+.035,z+.81],.038);
    }
    beam(frame,ivory,[x,.24,-3.9],[x,.24,-3.63],.378);
    beam(frame,ivory,[x,.24,3.43],[x,.24,3.68],.378);
  }
  for(const z of [-3.85,-1.4,1.25,3.85]) beam(frame,steel,[-2.1,deckHeight(z)-.12,z],[2.1,deckHeight(z)-.12,z],.083);
  root.add(batch(frame)); mesh(root,collarShape(2.65,4.52,.25),surf);
  return root;
}

function gateTemplate(clock) {
  const root=new THREE.Group(), hardware=new THREE.Group();
  const flagMat=new THREE.ShaderMaterial({
    uniforms:{uTime:clock},side:THREE.DoubleSide,
    vertexShader:`uniform float uTime;varying vec2 vUv;
      void main(){vUv=uv;vec3 p=position;p.z+=uv.x*(.16*sin(uv.x*8.0-uTime*6.0)+.07*sin(uv.x*14.0-uTime*4.0));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1);}`,
    fragmentShader:`varying vec2 vUv;void main(){
      float checker=mod(floor(vUv.x*8.0)+floor(vUv.y*4.0),2.0);
      vec3 c=mix(vec3(.018,.075,.10),vec3(.88,.94,.82),checker);
      gl_FragColor=vec4(mix(c,vec3(1.0,.30,.025),step(.83,vUv.y)),1);}`
  });
  const profile=[[.26,-.7],[.64,-.16],[.63,.45],[.46,.71],[.39,1.66],[.28,1.95],[.24,2.08]];
  for(const s of [-1,1]){
    const x=s*3.6;
    mesh(hardware,new THREE.LatheGeometry(profile.map(v=>new THREE.Vector2(...v)),18),s<0?orange:cyan,x,0,0);
    for(const [y,r,h] of [[.20,.65,.10],[.86,.463,.24],[1.64,.407,.18],[2.03,.30,.09]])
      mesh(hardware,new THREE.CylinderGeometry(r*.98,r,h,18),ivory,x,y,0);
    beam(hardware,steel,[x,1.95,0],[x,3.25,0],.13,.074);
    mesh(hardware,new THREE.CylinderGeometry(.14,.18,.36,12),s<0?warm:beacon,x,2.57,0);
    mesh(hardware,new THREE.SphereGeometry(.14,12,8),warm,x,3.26,0);
    mesh(root,surface(12,2,(u,v)=>[x+s*(.08+u*1.18),3.13-u*.18-(1-v)*(.59-.55*u),.032]),flagMat);
  }
  root.add(batch(hardware));
  const energy=new THREE.MeshBasicMaterial({color:0x50eeeb,transparent:true,opacity:.65,depthWrite:false});
  mesh(root,new THREE.TorusGeometry(3.6,.041,6,64,Math.PI),energy,0,2.34,0);
  for(const s of [-1,1]){
    const accent=mesh(root,new THREE.TorusGeometry(3.6,.075,6,12,.24),beacon,0,2.34,0);
    accent.rotation.z=s<0?Math.PI-.52:.28;
  }
  return root;
}

function rivalSpray(clock,phase) {
  const pos=[],seeds=[];
  for(let i=0;i<88;i++){
    const a=i*2.39996;
    pos.push(Math.cos(a),.65+.35*Math.sin(i*1.72),i%2?1:-1); seeds.push((i*.61803+phase)%1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('seed',new THREE.Float32BufferAttribute(seeds,1));
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1,4),5);
  const mat=new THREE.ShaderMaterial({
    uniforms:{uTime:clock},transparent:true,depthWrite:false,
    vertexShader:`uniform float uTime;attribute float seed;varying float vFade;
      void main(){float f=fract(seed+uTime*1.85);vec3 p=vec3(position.z*.35+position.x*f*1.2,
        .19+position.y*4.5*f*(1.0-f),1.48+f*6.1);vFade=1.0-f;
        vec4 mv=modelViewMatrix*vec4(p,1);gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(49.0/max(1.0,-mv.z),1.1,5.0);}`,
    fragmentShader:`varying float vFade;void main(){float r=length(gl_PointCoord-.5);
      gl_FragColor=vec4(.73,.92,.94,(1.0-smoothstep(.28,.5,r))*vFade*.82);}`
  });
  return new THREE.Points(geo,mat);
}

export class CourseManager {
  constructor(scene) {
    this.scene=scene; this.ramps=[]; this.gates=[]; this.reefs=[]; this.rings=[]; this.rivals=[];
    this.clock={value:0}; this.scroll={value:0};
    const surf=createSurfMaterial(this.clock,this.scroll);
    this.rampModel=rampTemplate(this.clock,surf);
    this.gateModel=gateTemplate(this.clock);
    this.ringModel=new THREE.Mesh(new THREE.TorusGeometry(2.35,.10,10,64),warm);
    const rock=mineralMaterial();
    this.reefModels=Array.from({length:4},(_,i)=>{
      const g=new THREE.Group(), rocks=new THREE.Group();
      mesh(rocks,seaStack(i*.9),rock);
      const spur=mesh(rocks,seaStack(i+2.6),rock,-.50,0,.14);
      spur.scale.set(.45,.58,.53);
      g.add(batch(rocks)); mesh(g,collarShape(1.02,.92,.59,i),surf);
      return g;
    });
    this._spawnRivals(); this.reset();
  }

  _spawnRivals() {
    [0xffc126,0xf52391].forEach((color,i)=>{
      const {group:hull}=makeCraft({primary:color,trim:i?0x8e5aff:0xff842f,number:i?'M-27':'S-14'});
      const g=new THREE.Group();
      g.add(hull,rivalSpray(this.clock,i*.32)); this.scene.add(g);
      this.rivals.push({mesh:g,hull,baseX:i?8.2:-7.5,z:-34-i*28,speed:44+i*5,phase:i*3.1,wakeSlope:0});
    });
  }

  _spawnRamp(x=(Math.random()-.5)*20,z=-220) {
    const g=this.rampModel.clone();
    this.scene.add(g); g.position.set(x,0,z);
    this.ramps.push({mesh:g,x,halfW:2.5,halfL:4.3,triggered:false});
    const ring=this.ringModel.clone(); ring.position.set(x,4.9,z-16);
    this.scene.add(ring); this.rings.push({mesh:ring,x,y:4.9,radius:2.8,collected:false});
  }

  _spawnGate(x=(Math.random()-.5)*20,z=-225) {
    const g=this.gateModel.clone(); this.scene.add(g); g.position.set(x,0,z);
    this.gates.push({mesh:g,x,halfW:3.9,passed:false});
  }

  _spawnReef(x=(Math.random()-.5)*24,z=-230) {
    const conflict=this.ramps.some(r=>Math.abs(r.x-x)<5 && Math.abs(r.mesh.position.z-z)<22)
      || this.gates.some(g=>Math.abs(g.x-x)<5.5 && Math.abs(g.mesh.position.z-z)<18);
    if(conflict) return;
    const g=this.reefModels[Math.floor(Math.random()*this.reefModels.length)].clone();
    const r=1.65+Math.random()*1.1;
    g.scale.set(r,2.9+Math.random()*1.7,r); g.rotation.y=Math.random()*TAU;
    g.position.set(x,0,z); this.scene.add(g); this.reefs.push({mesh:g,x,radius:r*.92,hit:false});
  }

  ridingHeight(x,dz,scroll,time) {
    for(const r of this.ramps) {
      const z=r.mesh.position.z+dz;
      if(r.triggered || Math.abs(x-r.x)>r.halfW || Math.abs(z)>r.halfL) continue;
      return sampleWaveHeight(r.x,z,scroll,time)*.45+deckHeight(-z);
    }
    return -Infinity;
  }

  cameraLift(x,z,bike) {
    let lift=0;
    for(const r of this.ramps) {
      const d=r.mesh.position.z;
      if(d < -19 || d > z+8) continue;
      const xOnRay=THREE.MathUtils.lerp(bike.x,x,THREE.MathUtils.clamp(d/z,0,1));
      const side=1-THREE.MathUtils.smoothstep(Math.abs(xOnRay-r.x),2.8,5.4);
      const approach=THREE.MathUtils.smoothstep(d,-19,-2);
      const clear=1-THREE.MathUtils.smoothstep(d,z+3,z+8);
      lift=Math.max(lift,3.5*side*approach*clear);
    }
    return lift;
  }

  computeAutopilot(bike, time) {
    // Steer eagerly toward upcoming ramps & gates while cleanly avoiding reefs!
    let bestX = bike.x;
    let bestScore = -1e9;

    for (let cx = -12.5; cx <= 12.5; cx += 1.25) {
      let score = -Math.abs(cx - bike.x) * 0.25 - Math.abs(cx) * 0.08;

      for (const rf of this.reefs) {
        const z = rf.mesh.position.z;
        if (z > 4 || z < -95) continue;
        const dx = Math.abs(cx - rf.x);
        const safe = rf.radius + 2.1;
        if (dx < safe) {
          const urg = 1 - THREE.MathUtils.clamp(-z / 95, 0, 1);
          score -= (260 + urg * 520) * (1 - dx / safe);
        }
      }

      for (const rp of this.ramps) {
        const z = rp.mesh.position.z;
        if (z > 2 || z < -85 || rp.triggered) continue;
        const dx = Math.abs(cx - rp.x);
        if (dx < 2.2) score += 65 * (1 - dx / 2.2);
      }

      for (const gt of this.gates) {
        const z = gt.mesh.position.z;
        if (z > 2 || z < -85 || gt.passed) continue;
        const dx = Math.abs(cx - gt.x);
        if (dx < gt.halfW) score += 48 * (1 - dx / gt.halfW);
      }

      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
      }
    }

    const diff = bestX - bike.x;
    const steer = Math.abs(diff) < 0.25 ? 0 : THREE.MathUtils.clamp(diff * 0.55, -1, 1);
    // Automatically pull a stylish mid-air trick when jumping off a ramp!
    const wantStunt = bike.airborne && bike.vy > 2.0 && bike.stuntTimer <= 0 && bike.stuntsThisJump === 0;
    const wantTurbo = !bike.airborne && Math.abs(diff) < 2.2 && Math.sin(time * 0.9) > -0.1;
    return { steer, wantStunt, wantTurbo };
  }


  reset() {
    for(const list of [this.ramps,this.gates,this.reefs,this.rings]) {
      for(const item of list) this.scene.remove(item.mesh);
      list.length=0;
    }
    this.rampTimer=1.6; this.gateTimer=.7; this.reefTimer=1.1;
    this.rivals.forEach((r,i)=>{r.z=-34-i*28;r.mesh.position.set(r.baseX,.14,r.z);r.wakeSlope=0;});
    this._spawnGate(-1.5,-44); this._spawnRamp(4.2,-87); this._spawnReef(-8.5,-68);
  }

  update(dt, time, speed, scrollZ, bike, stageIdx, callbacks) {
    const dz = speed * dt;

    this.clock.value=time;
    this.scroll.value=scrollZ;
    this.rampTimer -= dt;
    if (this.rampTimer <= 0) {
      this._spawnRamp();
      this.rampTimer = 4.2 + Math.random() * 2.4;
    }

    this.gateTimer -= dt;
    if (this.gateTimer <= 0) {
      this._spawnGate();
      this.gateTimer = 2.6 + Math.random() * 1.4;
    }

    this.reefTimer -= dt;
    if (this.reefTimer <= 0) {
      this._spawnReef();
      const base = Math.max(0.75, 1.55 - stageIdx * 0.22);
      this.reefTimer = base + Math.random() * 0.9;
    }

    // Update Ramps
    for (let i = this.ramps.length - 1; i >= 0; i--) {
      const r = this.ramps[i];
      r.mesh.position.z += dz;
      r.mesh.position.y = sampleWaveHeight(r.x, r.mesh.position.z, scrollZ, time) * 0.45;

      if (!r.triggered && !bike.airborne && Math.abs(bike.x - r.x) < r.halfW &&
          r.mesh.position.z >= 2.55 && r.mesh.position.z - dz < 2.55) {
        r.triggered = true;
        if (bike.launchFromRamp(14.5 + bike.turboNorm * 2.5)) {
          callbacks.onRampLaunch();
        }
      }

      if (r.mesh.position.z > 28) {
        this.scene.remove(r.mesh);
        this.ramps.splice(i, 1);
      }
    }

    // Update Slalom Gates
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const g = this.gates[i];
      g.mesh.position.z += dz;
      g.mesh.position.y = sampleWaveHeight(g.x, g.mesh.position.z, scrollZ, time) * 0.55;

      if (!g.passed && g.mesh.position.z > -1.2 && g.mesh.position.z < 2.2) {
        if (Math.abs(bike.x - g.x) < g.halfW) {
          g.passed = true;
          callbacks.onGatePass(g.x);
        }
      }

      if (g.mesh.position.z > 24) {
        this.scene.remove(g.mesh);
        this.gates.splice(i, 1);
      }
    }

    // Update Sky Rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.mesh.position.z += dz;
      rg.mesh.rotation.z += dt * 2.4;

      if (!rg.collected && Math.abs(rg.mesh.position.z) < 2.4) {
        const dXY = Math.hypot(bike.x - rg.x, bike.y - rg.y);
        if (dXY < rg.radius) {
          rg.collected = true;
          rg.mesh.visible = false;
          callbacks.onRingCollect(rg.x, rg.y);
        }
      }

      if (rg.mesh.position.z > 24) {
        this.scene.remove(rg.mesh);
        this.rings.splice(i, 1);
      }
    }

    // Update Reef Hazards
    for (let i = this.reefs.length - 1; i >= 0; i--) {
      const rf = this.reefs[i];
      rf.mesh.position.z += dz;

      if (!rf.hit && !bike.airborne && Math.abs(rf.mesh.position.z) < rf.radius + 1.25 && Math.abs(bike.x - rf.x) < rf.radius + 0.72) {
        rf.hit = true;
        if (bike.invulnTimer <= 0) {
          callbacks.onReefHit();
        }
      }

      if (rf.mesh.position.z > 24) {
        this.scene.remove(rf.mesh);
        this.reefs.splice(i, 1);
      }
    }

    // Update AI Rival Jet Skis weaving dynamically ahead/around the player
    for (const rv of this.rivals) {
      const rel = speed - rv.speed;
      rv.z += rel * dt * 0.45;
      if (rv.z > 22) rv.z = -175 - Math.random() * 45;
      if (rv.z < -210) rv.z = -45;
      const rx = THREE.MathUtils.clamp(rv.baseX + Math.sin(time * 0.85 + rv.phase) * 4.5, -13, 13);
      const ry = sampleWaveHeight(rx, rv.z, scrollZ, time) + 0.14;
      rv.mesh.position.set(rx, ry, rv.z);
      rv.wakeSlope=-Math.cos(time*.85+rv.phase)*3.825/rv.speed;
      rv.hull.rotation.y=rv.wakeSlope;
      rv.hull.rotation.z = -Math.cos(time * 0.85 + rv.phase) * 0.25;
    }
  }
}
