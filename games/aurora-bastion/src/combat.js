import * as THREE from 'three';

import { Assembly, alloy, gunmetal, titanium, carbon, brass, copper, cylinder, box, ring,
  plate, mineral, enamel, glass } from './fabrication.js';
import { createBeamMaterial, createFireballMaterial, createOrbitalMaterial } from './shaders.js';

export const TOWER_DEFS = {
  prism: {
    id: 'prism',
    name: '光棱折射塔',
    shortDesc: '炽金聚焦 · 折射分叉',
    cost: 100,
    upgradeCosts: [120, 180],
    color: 0xffa638,
    accent: 0xffe48f,
    ranges: [7.6, 8.6, 9.8],
    dps: [44, 72, 112],
    splits: [1, 2, 3]
  },
  tesla: {
    id: 'tesla',
    name: '特斯拉电弧塔',
    shortDesc: '高压分形 · 链式跳弹',
    cost: 120,
    upgradeCosts: [140, 210],
    color: 0x3ef2ff,
    accent: 0xb8fbff,
    ranges: [6.8, 7.6, 8.6],
    damage: [34, 54, 82],
    cooldown: [0.68, 0.56, 0.45],
    chains: [3, 4, 5]
  },
  mortar: {
    id: 'mortar',
    name: '熔岩重炮塔',
    shortDesc: '抛物高爆 · 破片溅射',
    cost: 140,
    upgradeCosts: [160, 240],
    color: 0xff4c58,
    accent: 0xffaa55,
    ranges: [11.2, 12.6, 14.2],
    damage: [78, 128, 195],
    splash: [3.2, 3.8, 4.5],
    cooldown: [1.75, 1.48, 1.22]
  },
  cryo: {
    id: 'cryo',
    name: '极寒霜晶塔',
    shortDesc: '冰环脉冲 · 范围减速',
    cost: 90,
    upgradeCosts: [110, 165],
    color: 0x76e8ff,
    accent: 0xdffbff,
    ranges: [6.6, 7.6, 8.8],
    damage: [18, 30, 46],
    slow: [0.45, 0.54, 0.64],
    cooldown: [1.35, 1.15, 0.95]
  }
};

const ENEMY_DEFS = {
  swarm: {
    name: '掠影蜂群',
    hp: 64,
    speed: 0.044,
    reward: 16,
    score: 120,
    coreDmg: 1,
    radius: 0.52,
    color: 0xff5e94,
    emissive: 0xff2266
  },
  crawler: {
    name: '重甲履带车',
    hp: 165,
    speed: 0.028,
    reward: 26,
    score: 240,
    coreDmg: 2,
    radius: 0.72,
    color: 0xff9444,
    emissive: 0xd94816
  },
  wraith: {
    name: '磁暴幽灵',
    hp: 118,
    speed: 0.052,
    reward: 24,
    score: 210,
    coreDmg: 1,
    radius: 0.58,
    color: 0xbb66ff,
    emissive: 0x8c2bff
  },
  golem: {
    name: '裂地泰坦',
    hp: 380,
    speed: 0.021,
    reward: 48,
    score: 480,
    coreDmg: 3,
    radius: 0.92,
    color: 0xff4949,
    emissive: 0xcc1828
  },
  boss: {
    name: '「寒渊主宰」六足战争蛛甲',
    hp: 1850,
    speed: 0.0155,
    reward: 220,
    score: 2500,
    coreDmg: 8,
    radius: 1.65,
    color: 0xff2e52,
    emissive: 0xff1638,
    isBoss: true
  }
};

const glow = {
  prism: enamel(0xe59525,1.02), tesla: enamel(0x20aedd,1.14),
  mortar: enamel(0xff6025,1.22), cryo: enamel(0x38b8ec,1.06)
};
const amberGlass = glass(0xffad39,0x79320a), glacierGlass = glass(0x68c9ed,0x174765,0.78);
const ceramic = glass(0x2995a9,0x0c4856,0.86);
const horizontal = [Math.PI/2,0,0];
const towerModels = new Map(), enemyModels = new Map();

function joint(parent,name,x=0,y=0,z=0) {
  const part = new THREE.Group();
  part.name=name;
  part.position.set(x,y,z);
  parent.add(part);
  return part;
}

function towerModel(type,level) {
  const root=new THREE.Group(), light=glow[type];
  const head=joint(root,'turret',0,0.44,0);
  const rigid=new Assembly();
  rigid.add(cylinder(0.94,1.15,0.38,6),alloy,[0,-0.23,0],[0,0,0],gunmetal);
  rigid.add(cylinder(0.89,0.99,0.13,12),alloy,[0,-0.025,0],[0,0,0],titanium);
  if (type==='prism') {
    rigid.add(cylinder(0.42,0.73,0.79,9),alloy,[0,0.39,0],[0,0,0],carbon);
    rigid.add(cylinder(0.50,0.28,0.25,9),alloy,[0,0.89,0],[0,0,0],brass);
    const profile=[[0.46,0.04],[0.91,0.04],[0.96,0.54],[0.71,1.54],[0.43,1.94],[0.52,1.05]];
    for (let i=0;i<3;i++) {
      const a=i*Math.PI*2/3, dx=Math.cos(a), dz=Math.sin(a);
      rigid.add(plate(profile,0.28),alloy,[0,0,0],[0,-a,0],gunmetal);
      rigid.add(plate([[0.89,0.52],[0.98,0.50],[0.73,1.57],[0.44,1.96],[0.53,1.63]],0.12,0.018),
        alloy,[0,0,0],[0,-a,0],brass);
      for (let j=0;j<4;j++) {
        const r=0.82-j*0.045;
        rigid.add(box(0.25,0.052,0.47),alloy,[dx*r,0.58+j*0.16,dz*r],[0,-a,0],titanium);
      }
    }
    const spin=joint(head,'spin',0,1.93+(level-1)*0.20,0);
    const optics=new Assembly();
    optics.add(new THREE.OctahedronGeometry(0.48),amberGlass,[0,0,0],[0,0.31,0],brass,[0.81,1.69,0.81]);
    optics.add(new THREE.OctahedronGeometry(0.21),light,[0,0,0],[0,0,0],brass,[0.75,2.4,0.75]);
    for (let i=1;i<level;i++) {
      const y=0.34-i*0.70, r=0.72+i*0.07;
      optics.add(ring(r,0.037,6),alloy,[0,y,0],horizontal,brass);
      for (let j=0;j<3;j++) {
        const a=j*2*Math.PI/3+i;
        optics.add(cylinder(0.18,0.11,0.12),alloy,[r*Math.cos(a),y,r*Math.sin(a)],[0,a,0],brass);
        optics.add(new THREE.IcosahedronGeometry(0.145,1),amberGlass,
          [r*Math.cos(a),y+0.065,r*Math.sin(a)],[0,a,0],brass,[1,0.39,1]);
        for(const sign of [-1,1]) {
          optics.add(box(0.18,0.046,0.074),alloy,
            [(r+0.045)*Math.cos(a)-sign*0.058*Math.sin(a),y,(r+0.045)*Math.sin(a)+sign*0.058*Math.cos(a)],
            [0,-a+sign*0.63,0],brass);
        }
      }
    }
    optics.finish(spin);
    joint(spin,'muzzle',0,0.15,0);
  } else if (type==='tesla') {
    const height=2.14+(level-1)*0.18;
    rigid.add(cylinder(0.21,0.54,height,10),alloy,[0,height/2,0],[0,0,0],carbon);
    for(let i=0;i<3;i++) {
      const y=0.39+i*(0.50+level*0.035), r=0.69-i*0.085;
      rigid.add(cylinder(r,r*0.77,0.14,16),ceramic,[0,y,0]);
      rigid.add(ring(r,0.027,32),light,[0,y+0.04,0],horizontal);
      for(let j=0;j<3;j++) rigid.add(ring(r*0.65,0.041,24),alloy,[0,y+0.15+j*0.082,0],horizontal,copper);
    }
    rigid.add(cylinder(0.27,0.37,0.24,10),alloy,[0,height-0.18,0],[0,0,0],titanium);
    const spin=joint(head,'spin',0,height+0.15,0), cage=new Assembly();
    cage.add(new THREE.IcosahedronGeometry(0.245,1),ceramic);
    cage.add(new THREE.OctahedronGeometry(0.125),light);
    for(let i=0;i<3;i++) cage.add(ring(0.41,0.031,24),alloy,[0,0,0],[0,i*Math.PI/3,0],titanium);
    for(let k=0;k<2;k++) {
      const pts=[];
      for(let j=0;j<=10;j++) {
        const a=j*0.35+k*Math.PI;
        pts.push(new THREE.Vector3(Math.cos(a)*0.42,0.19*Math.sin(2*a)+0.06*Math.sin(9*a),Math.sin(a)*0.42));
      }
      cage.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),20,0.017,4,false),light);
    }
    cage.finish(spin);
    joint(spin,'muzzle');
  } else if(type==='mortar') {
    rigid.add(cylinder(0.78,0.93,0.46,10),alloy,[0,0.20,0],[0,0,0],carbon);
    rigid.add(box(1.38,0.55,1.32),alloy,[0,0.59,0],[0,0,0],gunmetal);
    for(const side of [-1,1]) {
      rigid.add(box(0.34,0.55,1.45),alloy,[side*0.69,0.52,0],[0,0,-side*0.22],titanium);
      for(let j=0;j<5;j++) rigid.add(box(0.25,0.06,0.085),light,[side*0.72,0.84,-0.47+j*0.215],[0,0,-side*0.22]);
    }
    const trunnion=joint(head,'trunnion',0,0.89,-0.24);
    trunnion.rotation.x=-0.58;
    const slide=joint(trunnion,'slide'), battery=new Assembly();
    const length=1.65+0.10*level;
    for(let i=0;i<level;i++) {
      const x=(i-(level-1)/2)*0.44;
      battery.add(cylinder(0.17,0.23,length,12),alloy,[x,0,length/2],horizontal,gunmetal);
      for(const f of [0.24,0.54,0.87]) battery.add(cylinder(0.227,0.227,0.11,12),alloy,[x,0,length*f],horizontal,titanium);
      battery.add(ring(0.165,0.032,12),light,[x,0,length+0.028]);
      battery.add(cylinder(0.14,0.14,0.028,12),alloy,[x,0,length+0.013],horizontal,carbon);
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3;
        battery.add(box(0.026,0.073,0.045),alloy,[x+0.116*Math.sin(a),0.116*Math.cos(a),length+0.038],[0,0,-a-0.29],titanium);
      }
    }
    if(level===3) for(const side of [-1,1]) battery.add(box(0.075,0.13,1.45),alloy,[side*0.66,0.03,0.93],[0,0,0],brass);
    battery.finish(slide);
    joint(slide,'muzzle',0,0,length+0.05);
  } else {
    rigid.add(cylinder(0.68,0.81,0.42,9),alloy,[0,0.2,0],[0,0,0],carbon);
    const h=2.12+level*0.16;
    for(let i=0;i<3;i++) {
      const a=i*2*Math.PI/3;
      rigid.add(plate([[0.40,0],[0.88,0],[1.0,0.25],[0.72,1.12],[0.55,1.28],[0.61,0.46]],0.24),
        alloy,[0,0,0],[0,-a,0],titanium);
      const r=0.45;
      rigid.add(mineral(0.24,h*(0.46+0.09*i)),glacierGlass,[r*Math.sin(a),0.43,r*Math.cos(a)],[0.25*Math.cos(a),0,-0.25*Math.sin(a)]);
    }
    rigid.add(mineral(0.44,h),glacierGlass,[0,0.37,0],[0,0.2,-0.08]);
    const pulse=joint(head,'pulse',0,0.49,0);
    const pulseParts=new Assembly();
    pulseParts.add(mineral(0.17,h*0.78),light);
    pulseParts.finish(pulse,false);
    const orbit=joint(head,'orbit',0,1.34,0), drones=new Assembly();
    for(let i=0;i<level+2;i++) {
      const a=i*2*Math.PI/(level+2), x=Math.cos(a)*0.98, z=Math.sin(a)*0.98, y=0.15*Math.sin(2*a);
      drones.add(cylinder(0.165,0.235,0.20),alloy,[x,y,z],[0,a,0],titanium);
      drones.add(cylinder(0.095,0.12,0.12),light,[x,y-0.13,z]);
    }
    drones.finish(orbit);
    joint(head,'muzzle',0,h,0);
  }
  for(let i=1;i<level;i++) rigid.add(ring(1.01,0.023,6),light,[0,-0.19+i*0.084,0],horizontal);
  rigid.finish(head);
  return root;
}

function buildTowerMesh(type,level=1) {
  const key=type+level;
  if (!towerModels.has(key)) towerModels.set(key,towerModel(type,level));
  const root=towerModels.get(key).clone();
  const part=name=>root.getObjectByName(name);
  const crystalSpin=part('spin');
  return {root,turretHead:part('turret'),crystalSpin,hoverY:crystalSpin?.position.y,
    orbitGroup:part('orbit'),barrelPivot:part('slide'),pulse:part('pulse'),muzzle:part('muzzle')};
}

const frostAuraMat=new THREE.MeshBasicMaterial({color:0x79d9ff,transparent:true,opacity:0.66,depthWrite:false});
const hpBack=new THREE.MeshBasicMaterial({color:0x101925,side:THREE.DoubleSide});
const hpGreen=new THREE.MeshBasicMaterial({color:0x42dba0,side:THREE.DoubleSide});
const hpRed=new THREE.MeshBasicMaterial({color:0xff3858,side:THREE.DoubleSide});

function enemyModel(type) {
  const d=ENEMY_DEFS[type], root=new THREE.Group(), body=new Assembly();
  const accent=enamel(d.emissive,0.96);
  const hv={swarm:1.28,crawler:1.38,wraith:1.75,golem:2.55,boss:3.35}[type];
  if(type==='swarm') {
    body.add(mineral(0.35,1.08),alloy,[0,0.66,-0.46],horizontal,titanium);
    for(const s of [-1,1]) {
      body.add(plate([[-0.08,-0.31],[0.44,-0.54],[0.38,0.02],[0.01,0.29]],0.10),alloy,
        [s*0.23,0.63,0],[Math.PI/2,s<0?Math.PI:0,s*0.19],gunmetal);
      body.add(cylinder(0.105,0.07,0.20),accent,[s*0.36,0.63,-0.38],horizontal);
    }
    body.add(box(0.22,0.07,0.14),accent,[0,0.75,0.21]);
  } else if(type==='crawler') {
    body.add(cylinder(0.54,0.77,0.43),alloy,[0,0.49,0],[0,Math.PI/6,0],gunmetal,[1,1,1.28]);
    body.add(cylinder(0.30,0.46,0.22),alloy,[0,0.79,0],[0,0.28,0],titanium);
    body.add(box(0.34,0.10,0.14),accent,[0,0.83,0.35]);
    for(const s of [-1,1]) {
      body.add(box(0.25,0.32,1.26),alloy,[s*0.57,0.24,0],[0,0,0],carbon);
      for(let j=0;j<4;j++) body.add(box(0.31,0.14,0.19),alloy,[s*0.57,0.41,j*0.27-0.42],[0,0,s*0.22],titanium);
    }
  } else if(type==='wraith') {
    body.add(new THREE.OctahedronGeometry(0.32),accent,[0,0.91,0],[0,0,0],carbon,[0.65,1.34,0.65]);
    const fins=new Assembly();
    for(let i=0;i<3;i++) {
      const a=i*2*Math.PI/3;
      fins.add(plate([[0.27,-0.60],[0.62,-0.28],[0.69,0.26],[0.26,0.67],[0.43,0.15],[0.43,-0.18]],0.15),
        alloy,[0,0,0],[0,-a,0],titanium);
      fins.add(cylinder(0.08,0.04,0.22),accent,[0.52*Math.cos(a),-0.32,0.52*Math.sin(a)]);
    }
    fins.finish(joint(root,'spinner',0,0.92,0));
  } else if(type==='golem') {
    body.add(cylinder(0.77,0.47,0.84),alloy,[0,1.35,0],[0,Math.PI/6,0],gunmetal);
    body.add(cylinder(0.34,0.42,0.37),alloy,[0,1.98,0],[0,Math.PI/6,0],carbon);
    body.add(box(0.46,0.08,0.09),accent,[0,2.0,0.33]);
    for(const s of [-1,1]) {
      body.add(box(0.48,0.46,0.80),alloy,[s*0.68,1.68,0],[0,0,-s*0.28],titanium);
      body.add(cylinder(0.19,0.24,0.56),alloy,[s*0.81,1.16,0],[0,0,s*0.16],gunmetal);
      const leg=new Assembly();
      leg.add(box(0.36,0.70,0.39),alloy,[0,-0.34,0],[0.10,0,0],gunmetal);
      leg.add(box(0.4,0.16,0.62),alloy,[0,-0.71,0.07],[0,0,0],titanium);
      leg.add(cylinder(0.13,0.13,0.39,8),accent,[0,-0.36,0],[0,0,Math.PI/2]);
      leg.finish(joint(root,'leg'+(s<0?0:1),s*0.35,0.83,0));
    }
  } else {
    body.add(cylinder(1.34,1.66,0.86),alloy,[0,1.52,0],[0,Math.PI/6,0],carbon,[1,1,1.13]);
    for(let j=0;j<3;j++) {
      const z=0.93-j*0.89;
      for(const s of [-1,1]) {
        body.add(box(0.98,0.29,0.87),alloy,[s*0.73,2.0,z],[0.12,s*0.13,-s*0.31],j===1?titanium:gunmetal);
        body.add(box(0.36,0.075,0.55),accent,[s*0.37,2.21,z],[0.15,0,-s*0.29]);
        for(let k=0;k<3;k++) body.add(box(0.44,0.08,0.065),alloy,[s*0.37,2.26,z+(k-1)*0.16],[0.15,0,-s*0.29],carbon);
      }
    }
    body.add(cylinder(0.59,0.83,0.46),alloy,[0,1.55,1.42],[0,Math.PI/6,0],titanium);
    body.add(box(0.66,0.09,0.13),accent,[0,1.64,1.96]);
    for(const s of [-1,1]) body.add(mineral(0.18,1.16),alloy,[s*0.57,1.46,1.56],[1.13,s*0.30,0],brass);
    const reactor=new Assembly();
    reactor.add(new THREE.OctahedronGeometry(0.42),accent,[0,0,0],[0,0,0],carbon,[0.8,1,1.1]);
    reactor.add(ring(0.48,0.07,6),alloy,[0,0,0],horizontal,titanium);
    reactor.finish(joint(root,'spinner',0,2.16,-0.31));
    for(let i=0;i<6;i++) {
      const side=i<3?-1:1, z=(i%3-1)*0.94;
      const hip=joint(root,'leg'+i,side*1.12,1.47,z);
      const thigh=new Assembly();
      thigh.add(box(1.15,0.26,0.32),alloy,[side*0.52,0.19,0],[0,0,side*0.32],gunmetal);
      thigh.add(box(0.79,0.058,0.125),accent,[side*0.52,0.34,0],[0,0,side*0.32]);
      thigh.finish(hip);
      const knee=joint(hip,'knee'+i,side*1.04,0.36,0), shin=new Assembly();
      shin.add(cylinder(0.20,0.20,0.42,10),alloy,[0,0,0],horizontal,titanium);
      shin.add(cylinder(0.105,0.105,0.44,8),accent,[0,0,0],horizontal);
      shin.add(cylinder(0.165,0.095,1.57),alloy,[side*0.17,-0.77,0],[0,0,side*0.22],gunmetal);
      shin.add(cylinder(0.051,0.062,1.19,8),accent,[side*0.27,-0.75,0.11],[0,0,side*0.22]);
      shin.add(mineral(0.16,0.40),alloy,[side*0.33,-1.43,0],[Math.PI,0,side*0.2],titanium);
      shin.finish(knee);
    }
  }
  body.finish(root);
  const aura=new THREE.Mesh(ring(d.radius*1.14,0.029,6),frostAuraMat);
  aura.rotation.x=Math.PI/2;
  aura.position.y=0.32;
  aura.name='frost';
  aura.visible=false;
  root.add(aura);
  const width=d.isBoss?2.4:0.98;
  const hp=joint(root,'health',0,hv,0);
  hp.add(new THREE.Mesh(new THREE.PlaneGeometry(width+0.07,0.105),hpBack));
  const fill=new THREE.Mesh(new THREE.PlaneGeometry(width,0.061),d.isBoss?hpRed:hpGreen);
  fill.position.z=0.009;
  hp.add(fill);
  hp.visible=false;
  return {root,accent};
}

function buildEnemyMesh(type) {
  if(!enemyModels.has(type)) enemyModels.set(type,enemyModel(type));
  const model=enemyModels.get(type);
  const root=model.root.clone(), coreMat=model.accent.clone();
  root.traverse(part=>{ if(part.material===model.accent) part.material=coreMat; });
  const part=name=>root.getObjectByName(name);
  const legs=[];
  if(type==='golem') legs.push(part('leg0'),part('leg1'));
  if(type==='boss') {
    for(let i=0;i<6;i++) legs.push({pivot:part('leg'+i),knee:part('knee'+i),side:i<3?-1:1,phase:i*1.05});
  }
  const health=part('health');
  return {root,coreMat,legs,spinner:part('spinner'),frost:part('frost'),health,fill:health.children[1]};
}

export function createCombatSystem(scene, world, audio, callbacks) {
  const combatGroup = new THREE.Group();
  scene.add(combatGroup);

  const towers = [];
  const enemies = [];
  const projectiles = [];
  const transientEffects = []; // Shockwaves, flashes, lightning, orbital columns

  const sharedGeometry = new Set();
  function shared(geometry) {
    sharedGeometry.add(geometry);
    return geometry;
  }
  const beamGeo=shared(cylinder(1,1,1,10).translate(0,0.5,0).rotateX(Math.PI/2));
  const sparkGeo=shared(new THREE.OctahedronGeometry(1));
  const shellGeo=shared(new THREE.IcosahedronGeometry(0.23,1));
  const blastGeo=shared(new THREE.IcosahedronGeometry(1,2));
  const linkGeo=shared(cylinder(1,1,1,5));
  const waveGeo=shared(new THREE.RingGeometry(0.962,1,64));
  const frostGeo=shared(new THREE.RingGeometry(0.947,1,6));
  const laserPool=[];
  const sheathMat=createBeamMaterial();
  const hotMetal=new THREE.MeshBasicMaterial({color:new THREE.Color(3.0,1.58,0.54)});
  function aimLaser(i,from,to,width) {
    if(!laserPool[i]) {
      const beam=new THREE.Group();
      beam.add(new THREE.Mesh(beamGeo,sheathMat),new THREE.Mesh(beamGeo,hotMetal),
        new THREE.Mesh(sparkGeo,hotMetal));
      combatGroup.add(beam);
      laserPool[i]=beam;
    }
    const beam=laserPool[i], distance=Math.max(0.001,from.distanceTo(to));
    beam.visible=true;
    beam.position.copy(from);
    beam.lookAt(to);
    beam.children[0].scale.set(0.093*width,0.093*width,distance);
    beam.children[1].scale.set(0.025*width,0.025*width,distance);
    beam.children[2].position.z=distance;
    beam.children[2].scale.set(0.13*width,0.21*width,0.15*width);
  }

  // Bounded trail buffer in world space; age, expansion and ash drift run on the GPU.
  const trailCount=192, trailPositions=new Float32Array(trailCount*3);
  const trailTimes=new Float32Array(trailCount).fill(-10);
  const smokeGeo=new THREE.BufferGeometry();
  smokeGeo.setAttribute('position',new THREE.BufferAttribute(trailPositions,3).setUsage(THREE.DynamicDrawUsage));
  smokeGeo.setAttribute('aBorn',new THREE.BufferAttribute(trailTimes,1).setUsage(THREE.DynamicDrawUsage));
  const pointNormals=new Float32Array(trailCount*3);
  for(let i=1;i<pointNormals.length;i+=3) pointNormals[i]=1;
  smokeGeo.setAttribute('normal',new THREE.BufferAttribute(pointNormals,3));
  const smokeMat=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0}},transparent:true,depthWrite:false,
    vertexShader:`attribute float aBorn; uniform float uTime; varying float vAge;
      void main(){
        vAge=clamp((uTime-aBorn)*1.8,0.0,1.0);
        vec3 p=position+vec3(vAge*0.19,vAge*0.68,0.0);
        vec4 mv=modelViewMatrix*vec4(p,1.0);
        gl_PointSize=clamp((32.0+vAge*140.0)/max(-mv.z,1.0),1.0,22.0);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`varying float vAge;
      void main(){
        float r=length(gl_PointCoord*2.0-1.0);
        float a=(1.0-smoothstep(0.18,1.0,r))*(1.0-vAge);
        if(a<0.01) discard;
        vec3 col=mix(vec3(1.9,0.41,0.045),vec3(0.075,0.071,0.083),smoothstep(0.02,0.54,vAge));
        gl_FragColor=vec4(col,a*0.80);
      }`
  });
  const smoke=new THREE.Points(smokeGeo,smokeMat);
  smoke.frustumCulled=false;
  combatGroup.add(smoke);
  let trailCursor=0;
  function trailAt(pos) {
    pos.toArray(trailPositions,trailCursor*3);
    trailTimes[trailCursor]=smokeMat.uniforms.uTime.value;
    trailCursor=(trailCursor+1)%trailCount;
    smokeGeo.attributes.aBorn.needsUpdate=smokeGeo.attributes.position.needsUpdate=true;
  }

  function releaseEffect(mesh) {
    mesh.removeFromParent();
    mesh.traverse(part=>{
      if(!part.geometry) return;
      if(!sharedGeometry.has(part.geometry)) part.geometry.dispose();
      if(part.isInstancedMesh) part.dispose();
      part.material.dispose();
    });
  }

  // 600-instance Physical Shatter Crystal Debris Pool
  const SHARD_MAX = 600;
  const shardGeo = new THREE.OctahedronGeometry(0.18, 0);
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x334455,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.4
  });
  const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, SHARD_MAX);
  shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shardMesh.frustumCulled = false;
  combatGroup.add(shardMesh);

  const shards = Array.from({ length: SHARD_MAX }, () => ({
    active: false,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    rot: new THREE.Euler(),
    rVel: new THREE.Vector3(),
    scale: 1,
    life: 0,
    maxLife: 1
  }));
  let shardCursor = 0;
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // Initialize hidden shard transforms
  dummy.position.set(0, -50, 0);
  dummy.scale.set(0.001, 0.001, 0.001);
  dummy.updateMatrix();
  for (let i = 0; i < SHARD_MAX; i++) {
    shardMesh.setMatrixAt(i, dummy.matrix);
    shardMesh.setColorAt(i, tmpColor.setHex(0x66f0ff));
  }
  shardMesh.instanceMatrix.needsUpdate = true;
  if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;

  function spawnShards(origin, count, colorHex, power = 1.0) {
    tmpColor.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = shardCursor;
      shardCursor = (shardCursor + 1) % SHARD_MAX;
      const s = shards[idx];
      s.active = true;
      s.pos.copy(origin).add(new THREE.Vector3(
        (Math.random() - 0.5) * 0.5,
        Math.random() * 0.4 + 0.15,
        (Math.random() - 0.5) * 0.5
      ));
      const ang = Math.random() * Math.PI * 2;
      const spd = (2.6 + Math.random() * 5.8) * power;
      s.vel.set(Math.cos(ang) * spd, (3.2 + Math.random() * 6.2) * power, Math.sin(ang) * spd);
      s.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      s.rVel.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      s.scale = (0.65 + Math.random() * 0.95) * (0.85 + power * 0.2);
      s.maxLife = 0.75 + Math.random() * 0.75;
      s.life = s.maxLife;
      shardMesh.setColorAt(idx, tmpColor);
    }
    if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;
  }

  function addShockwave(pos,maxRadius,colorHex,duration=0.48,y=0.55,hex=false) {
    const mat=new THREE.MeshBasicMaterial({color:colorHex,transparent:true,opacity:0.88,
      blending:THREE.AdditiveBlending,side:THREE.DoubleSide,depthWrite:false});
    const mesh=new THREE.Mesh(hex?frostGeo:waveGeo,mat);
    mesh.rotation.x=-Math.PI/2;
    mesh.position.set(pos.x,Math.max(0.54,y),pos.z);
    combatGroup.add(mesh);
    transientEffects.push({kind:'ring',mesh,maxRadius,age:0,duration});
  }

  function addExplosionFlash(pos,radius,colorHex,duration=0.42,delay=0) {
    const mesh=new THREE.Mesh(blastGeo,createFireballMaterial(colorHex));
    mesh.position.copy(pos);
    mesh.visible=delay===0;
    combatGroup.add(mesh);
    transientEffects.push({kind:'sphere',mesh,maxRadius:radius,age:-delay,duration});
  }

  const arcStart=new THREE.Vector3(), arcEnd=new THREE.Vector3(), axisY=new THREE.Vector3(0,1,0);
  function addLightningBolt(start,end,colorHex) {
    const count=9,group=new THREE.Group();
    const points=[];
    for(let i=0;i<=count;i++) {
      const p=new THREE.Vector3().lerpVectors(start,end,i/count);
      if(i && i<count) {
        p.x+=(Math.random()-0.5)*0.63;
        p.y+=(Math.random()-0.42)*0.59;
        p.z+=(Math.random()-0.5)*0.63;
      }
      points.push(p);
    }
    for(let layer=0;layer<2;layer++) {
      const mat=new THREE.MeshBasicMaterial({color:layer?new THREE.Color(1.6,2.4,2.8):new THREE.Color(colorHex),
        transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
      const bolts=new THREE.InstancedMesh(linkGeo,mat,count);
      const width=layer?0.022:0.064;
      for(let i=0;i<count;i++) {
        arcStart.copy(points[i]);
        arcEnd.copy(points[i+1]);
        if(!layer){
          arcStart.x+=0.09*Math.sin(i*Math.PI/count*4);
          arcEnd.x+=0.09*Math.sin((i+1)*Math.PI/count*4);
        }
        dummy.position.addVectors(arcStart,arcEnd).multiplyScalar(0.5);
        arcEnd.sub(arcStart);
        const length=Math.max(0.0001,arcEnd.length());
        dummy.quaternion.setFromUnitVectors(axisY,arcEnd.multiplyScalar(1/length));
        dummy.scale.set(width,length+width*0.6,width);
        dummy.updateMatrix();
        bolts.setMatrixAt(i,dummy.matrix);
      }
      group.add(bolts);
    }
    combatGroup.add(group);
    transientEffects.push({kind:'lightning',mesh:group,age:0,duration:0.18});
    addShockwave(end,0.61,0x55daff,0.21,end.y);
  }

  // Tower Management
  function placeTower(pad, type) {
    if (pad.tower) return null;
    const built = buildTowerMesh(type, 1);
    built.root.position.copy(pad.position);
    combatGroup.add(built.root);

    const tower = {
      id: `${type}_${pad.index}_${Date.now()}`,
      type,
      level: 1,
      pad,
      totalSpent: TOWER_DEFS[type].cost,
      cooldown: 0.1,
      recoil: 0,
      target: null,
      lockHeat: 0,
      mesh: built
    };
    pad.tower = tower;
    towers.push(tower);
    addShockwave(pad.position, 2.6, TOWER_DEFS[type].color, 0.42, 0.36);
    spawnShards(pad.position.clone().add(new THREE.Vector3(0, 0.9, 0)), 14, TOWER_DEFS[type].color, 0.7);
    audio.playBuild(false);
    return tower;
  }

  function upgradeTower(tower) {
    if (!tower || tower.level >= 3) return false;
    const def = TOWER_DEFS[tower.type];
    const cost = def.upgradeCosts[tower.level - 1];
    tower.level += 1;
    tower.totalSpent += cost;

    combatGroup.remove(tower.mesh.root);
    const rebuilt = buildTowerMesh(tower.type, tower.level);
    rebuilt.root.position.copy(tower.pad.position);
    combatGroup.add(rebuilt.root);
    tower.mesh = rebuilt;

    addShockwave(tower.pad.position, 3.3, def.accent, 0.52, 0.42);
    spawnShards(tower.pad.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 22, def.accent, 0.85);
    audio.playBuild(true);
    return true;
  }

  function sellTower(tower) {
    if (!tower) return 0;
    const refund = Math.round(tower.totalSpent * 0.75);
    combatGroup.remove(tower.mesh.root);
    tower.pad.tower = null;
    const idx = towers.indexOf(tower);
    if (idx >= 0) towers.splice(idx, 1);
    spawnShards(tower.pad.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 14, 0xffd166, 0.65);
    return refund;
  }

  // Wave & Enemy Management
  const waveQueue = [];
  let waveNumber = 0;
  let waveSpawnTimer = 0;
  let interWaveTimer = 1.6;
  let waveActive = false;

  function buildWaveList(num) {
    const list = [];
    const scale = 1 + (num - 1) * 0.24;
    const swarmCount = 5 + Math.min(num * 2, 14);
    for (let i = 0; i < swarmCount; i++) list.push({ type: 'swarm', delay: 0.48, scale });
    if (num >= 1) {
      const crawlers = 2 + Math.floor(num * 0.9);
      for (let i = 0; i < crawlers; i++) list.push({ type: 'crawler', delay: 0.82, scale });
    }
    if (num >= 2) {
      const wraiths = 2 + Math.floor(num * 0.85);
      for (let i = 0; i < wraiths; i++) list.push({ type: 'wraith', delay: 0.62, scale });
    }
    if (num >= 3) {
      const golems = 1 + Math.floor((num - 1) / 2);
      for (let i = 0; i < golems; i++) list.push({ type: 'golem', delay: 1.05, scale });
    }
    if (num % 3 === 0) {
      // Every 3rd wave deploys the 6-legged Cryo-Colossus BOSS!
      list.push({ type: 'boss', delay: 1.2, scale: 1 + (num - 3) * 0.26 });
      for (let i = 0; i < 6; i++) list.push({ type: 'swarm', delay: 0.35, scale });
    }
    return list;
  }

  function startNextWave(manualEarly = false) {
    waveNumber += 1;
    waveActive = true;
    interWaveTimer = 0;
    const entries = buildWaveList(waveNumber);
    waveQueue.push(...entries);
    waveSpawnTimer = 0.05;
    const hasBoss = waveNumber % 3 === 0;
    if (hasBoss) audio.playBossHorn();
    callbacks.onWaveStart?.(waveNumber, hasBoss, manualEarly);
  }

  function spawnEnemy(type, hpScale = 1.0) {
    const def = ENEMY_DEFS[type];
    const visual = buildEnemyMesh(type);
    const startPt = world.pathCurve.getPointAt(0);
    visual.root.position.copy(startPt);
    combatGroup.add(visual.root);

    const maxHp = Math.round(def.hp * hpScale);
    const enemy = {
      type,
      name: def.name,
      isBoss: !!def.isBoss,
      u: 0,
      hp: maxHp,
      maxHp,
      speed: def.speed,
      reward: def.reward,
      score: def.score,
      coreDmg: def.coreDmg,
      radius: def.radius,
      color: def.color,
      slowFactor: 1.0,
      slowTimer: 0,
      hitFlash: 0,
      dead: false,
      pos: startPt.clone(),
      visual
    };
    enemies.push(enemy);
    addShockwave(startPt, def.isBoss ? 3.8 : 1.5, def.color, 0.36, 0.16);
    return enemy;
  }

  function damageEnemy(enemy, amount, hitColor = 0xffb84d) {
    if (!enemy || enemy.dead) return;
    enemy.hp -= amount;
    enemy.hitFlash = 0.1;
    if (enemy.hp <= 0) {
      enemy.dead = true;
      combatGroup.remove(enemy.visual.root);
      enemy.visual.coreMat.dispose();
      spawnShards(enemy.pos, enemy.isBoss ? 56 : 16, enemy.color, enemy.isBoss ? 1.55 : 1.0);
      addExplosionFlash(enemy.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), enemy.isBoss ? 4.4 : 1.5, hitColor, enemy.isBoss ? 0.65 : 0.3);
      if (enemy.isBoss) {
        for (let j=0;j<4;j++) {
          const a=j*2.39996;
          const burst=enemy.pos.clone().add(new THREE.Vector3(Math.cos(a)*1.3,1.35+j*0.16,Math.sin(a)*1.3));
          addExplosionFlash(burst,2.1,0xfb3645,0.52,0.08+j*0.095);
        }
        addShockwave(enemy.pos, 7.2, 0xff4c68, 0.72, 0.28);
        audio.playExplosion(true);
        callbacks.onCameraShake?.(0.65);
      } else {
        audio.playCrystalShatter();
      }
      callbacks.onEnemyKilled?.(enemy);
    }
  }

  // Orbital Strike Ultimate!
  function triggerOrbitalStrike(targetPoint = null) {
    let strikePos = targetPoint ? targetPoint.clone() : null;
    if (!strikePos) {
      // Pick densest enemy cluster (prioritize boss!)
      let best = null;
      let bestScore = -1;
      for (const e of enemies) {
        if (e.dead) continue;
        let cluster = e.isBoss ? 8 : 1;
        for (const o of enemies) {
          if (!o.dead && o !== e && o.pos.distanceTo(e.pos) < 6.0) cluster += 1;
        }
        if (cluster > bestScore) {
          bestScore = cluster;
          best = e;
        }
      }
      strikePos = best ? best.pos.clone() : new THREE.Vector3(0.4, 0.1, 1.7);
    }

    audio.playOrbitalStrike();

    const telegraph = new THREE.Mesh(new THREE.PlaneGeometry(10.6,10.6),createOrbitalMaterial(false));
    telegraph.rotation.x=-Math.PI/2;
    telegraph.position.set(strikePos.x,0.58,strikePos.z);
    const beamCore=new THREE.Mesh(new THREE.CylinderGeometry(0.64,0.92,58,20,1,true),
      new THREE.MeshBasicMaterial({color:new THREE.Color(3.2,1.68,0.64),transparent:true,
        opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));
    const beamOuter=new THREE.Mesh(new THREE.CylinderGeometry(1.8,2.23,58,32,1,true),createOrbitalMaterial(true));
    beamOuter.material.uniforms.uOpacity.value=0;
    beamCore.position.set(strikePos.x,29,strikePos.z);
    beamOuter.position.copy(beamCore.position);
    combatGroup.add(telegraph,beamCore,beamOuter);

    transientEffects.push({
      kind: 'orbital',
      strikePos: strikePos.clone(),
      telegraph,
      beamCore,
      beamOuter,
      impacted: false,
      age: 0,
      duration: 1.55
    });

    return strikePos;
  }

  function findBestTarget(origin, range) {
    let best = null;
    let bestProgress = -1;
    for (const e of enemies) {
      if (e.dead) continue;
      if (e.pos.distanceTo(origin) <= range) {
        const weight = e.u + (e.isBoss ? 0.15 : 0);
        if (weight > bestProgress) {
          bestProgress = weight;
          best = e;
        }
      }
    }
    return best;
  }

  // Fixed camera marks keep the action view on a sector while units traverse it.
  const sectors=[[-3,-10],[-8,-5],[1,-2],[8,2],[0,6],[-4,10]].map(([x,z])=>new THREE.Vector3(x,1.5,z));
  function getActiveHotspot() {
    let best=sectors[2], high=0;
    for(const sector of sectors) {
      let score=0;
      for(const enemy of enemies) {
        if(!enemy.dead) score+=Math.max(0,1-enemy.pos.distanceToSquared(sector)/55)*(enemy.isBoss?5:1);
      }
      if(score>high) { high=score; best=sector; }
    }
    return best.clone();
  }

  function resetAll() {
    while (towers.length > 0) {
      const t = towers.pop();
      combatGroup.remove(t.mesh.root);
      t.pad.tower = null;
    }
    while (enemies.length > 0) {
      const e = enemies.pop();
      combatGroup.remove(e.visual.root);
      e.visual.coreMat.dispose();
    }
    while (projectiles.length > 0) {
      const p = projectiles.pop();
      releaseEffect(p.mesh);
    }
    for(const fx of transientEffects) {
      if(fx.mesh) releaseEffect(fx.mesh);
      else for(const part of [fx.telegraph,fx.beamCore,fx.beamOuter]) releaseEffect(part);
    }
    transientEffects.length=0;
    for(const beam of laserPool) beam.visible=false;
    trailTimes.fill(-10);
    smokeGeo.attributes.aBorn.needsUpdate=true;
    for(const shard of shards) if(shard.active) shard.life=0;
    waveQueue.length = 0;
    waveNumber = 0;
    waveActive = false;
    interWaveTimer = 1.6;
  }

  const parentRotation = new THREE.Quaternion();
  const muzzlePos = new THREE.Vector3();

  function update(dt, elapsed, camera) {
    smokeMat.uniforms.uTime.value += dt;
    // 1. Wave Spawner
    if (waveQueue.length > 0) {
      waveSpawnTimer -= dt;
      if (waveSpawnTimer <= 0) {
        const next = waveQueue.shift();
        spawnEnemy(next.type, next.scale);
        waveSpawnTimer = next.delay;
      }
    } else if (waveActive && enemies.length === 0) {
      waveActive = false;
      interWaveTimer = 3.2;
      callbacks.onWaveCleared?.(waveNumber);
    } else if (!waveActive) {
      interWaveTimer -= dt;
      if (interWaveTimer <= 0) {
        startNextWave(false);
      }
    }

    // 2. Update Enemies along smooth CatmullRomCurve3
    let activeBoss = null;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.dead) {
        enemies.splice(i, 1);
        continue;
      }
      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowFactor = 1.0;
      }
      e.u += e.speed * e.slowFactor * dt;

      if (e.u >= 1.0) {
        e.dead = true;
        combatGroup.remove(e.visual.root);
        e.visual.coreMat.dispose();
        enemies.splice(i, 1);
        addShockwave(world.corePosition, 4.4, 0xff3b52, 0.55, 0.5);
        audio.playCoreHit();
        callbacks.onCoreHit?.(e.coreDmg);
        continue;
      }

      const pt = world.pathCurve.getPointAt(e.u);
      const tan = world.pathCurve.getTangentAt(e.u).normalize();
      e.pos.copy(pt);
      e.visual.root.position.copy(pt);
      e.visual.root.rotation.y = Math.atan2(tan.x, tan.z);

      // Animate unit parts
      if (e.type === 'swarm') {
        e.visual.root.position.y += Math.sin(elapsed * 8.0 + i) * 0.14;
      } else if (e.type === 'wraith' && e.visual.spinner) {
        e.visual.spinner.rotation.y = elapsed * 3.8;
        e.visual.spinner.rotation.z = elapsed * 2.2;
      } else if (e.type === 'golem') {
        e.visual.legs.forEach((leg, li) => {
          leg.rotation.x = Math.sin(elapsed * 5.2 + li * Math.PI) * 0.45;
        });
      } else if (e.isBoss) {
        activeBoss = e;
        if (e.visual.spinner) e.visual.spinner.rotation.y = elapsed * 2.2;
        e.visual.legs.forEach((l) => {
          l.knee.rotation.z = l.side*(0.09+0.20*Math.sin(elapsed*6.0+l.phase+0.7));
          l.pivot.rotation.y = Math.sin(elapsed * 6.0 + l.phase) * 0.34;
          l.pivot.rotation.z = Math.max(0, Math.cos(elapsed * 6.0 + l.phase)) * 0.24 * l.side;
        });
      }

      const v=e.visual;
      const frozen=e.slowTimer>0;
      e.hitFlash=Math.max(0,e.hitFlash-dt);
      v.coreMat.emissive.setHex(frozen?0x3fc6ea:ENEMY_DEFS[e.type].emissive);
      v.coreMat.emissiveIntensity=e.hitFlash>0?1.32:0.98;
      v.frost.visible=frozen;
      if(frozen) v.frost.rotation.z=elapsed*0.8;
      const ratio=Math.max(0,e.hp/e.maxHp);
      v.health.visible=ratio<0.995 || e.isBoss;
      if(v.health.visible && camera) {
        v.health.quaternion.copy(parentRotation.copy(v.root.quaternion).invert()).multiply(camera.quaternion);
        v.fill.scale.x=Math.max(0.01,ratio);
      }
    }
    callbacks.onBossUpdate?.(activeBoss);

    // 3. Towers Acquire Targets & Fire!
    let laserIdx = 0;
    for (const t of towers) {
      const def = TOWER_DEFS[t.type];
      const lv = t.level - 1;
      const range = def.ranges[lv];
      const origin = t.pad.position;
      if(t.mesh.pulse) t.mesh.pulse.scale.setScalar(1+0.095*Math.sin(elapsed*3.1+t.pad.index));

      // Idle procedural motion
      if (t.mesh.crystalSpin) {
        t.mesh.crystalSpin.rotation.y += dt * (1.8 + t.level * 0.5);
        t.mesh.crystalSpin.position.y = t.mesh.hoverY + Math.sin(elapsed * 3.5 + t.pad.index) * 0.08;
      }
      if (t.mesh.orbitGroup) {
        t.mesh.orbitGroup.rotation.y += dt * (2.1 + t.level * 0.45);
      }

      t.cooldown = Math.max(0, t.cooldown - dt);
      const target = findBestTarget(origin, range);

      if (target) {
        const aimAngle = Math.atan2(target.pos.x - origin.x, target.pos.z - origin.z);
        if (t.type === 'mortar') {
          t.mesh.turretHead.rotation.y = aimAngle;
        }
      }

      if(t.mesh.barrelPivot) {
        t.recoil=Math.max(0,t.recoil-dt*2.9);
        t.mesh.barrelPivot.position.z=-0.34*t.recoil*t.recoil;
      }
      if(target) t.mesh.muzzle.getWorldPosition(muzzlePos);
      if (t.type === 'prism' && target) {
        // Continuous burning laser + Lv2/Lv3 refraction splits!
        const dps = def.dps[lv];
        const splitCount = def.splits[lv];
        const aimPt = target.pos.clone().add(new THREE.Vector3(0, target.isBoss ? 1.8 : 0.75, 0));

        const width=(1+0.15*lv)*(1+0.12*Math.sin(elapsed*26+t.pad.index));
        aimLaser(laserIdx++,muzzlePos,aimPt,width);
        damageEnemy(target, dps * dt, def.color);
        if (Math.random() < dt * 8) audio.playPrismPulse();

        // Refract secondary laser rays from main target to nearby enemies!
        if (splitCount > 1) {
          let bounces = 0;
          for (const other of enemies) {
            if (bounces >= splitCount - 1) break;
            if (other !== target && !other.dead && other.pos.distanceTo(target.pos) < 5.4) {
              const secPt = other.pos.clone().add(new THREE.Vector3(0, other.isBoss ? 1.6 : 0.7, 0));
              aimLaser(laserIdx++,aimPt,secPt,0.70);
              damageEnemy(other, dps * 0.55 * dt, 0xff7e2e);
              bounces++;
            }
          }
        }
      } else if (t.type === 'tesla' && target && t.cooldown <= 0) {
        t.cooldown = def.cooldown[lv];
        const hitSet = [target];
        let curr = target;
        const maxChains = def.chains[lv];
        for (let c = 1; c < maxChains; c++) {
          let nextBest = null;
          let minD = 5.8;
          for (const cand of enemies) {
            if (cand.dead || hitSet.includes(cand)) continue;
            const d = cand.pos.distanceTo(curr.pos);
            if (d < minD) {
              minD = d;
              nextBest = cand;
            }
          }
          if (!nextBest) break;
          hitSet.push(nextBest);
          curr = nextBest;
        }

        let prevPos = muzzlePos.clone();
        hitSet.forEach((h, idx) => {
          const hitPt = h.pos.clone().add(new THREE.Vector3(0, h.isBoss ? 1.7 : 0.72, 0));
          addLightningBolt(prevPos, hitPt, idx === 0 ? 0x8ef9ff : 0x3ac8ff);
          damageEnemy(h, def.damage[lv] * (1 - idx * 0.12), 0x4ef0ff);
          prevPos = hitPt;
        });
        audio.playTeslaZap();
      } else if (t.type === 'mortar' && target && t.cooldown <= 0) {
        t.cooldown = def.cooldown[lv];
        t.recoil=1;
        t.mesh.barrelPivot.position.z=-0.34;
        // Launch parabolic magma artillery shell
        const shell = new THREE.Mesh(
          shellGeo,
          new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4,0.45,0.045) })
        );
        shell.position.copy(muzzlePos);
        combatGroup.add(shell);

        const targetPos = target.pos.clone();
        const flightTime = Math.max(0.42, Math.min(0.82, muzzlePos.distanceTo(targetPos) / 14.5));
        projectiles.push({
          mesh: shell,
          start: muzzlePos.clone(),
          end: targetPos,
          trailTimer: 0,
          arcHeight: 4.5 + muzzlePos.distanceTo(targetPos) * 0.25,
          age: 0,
          duration: flightTime,
          damage: def.damage[lv],
          splash: def.splash[lv]
        });
        audio.playMortarLaunch();
      } else if (t.type === 'cryo' && target && t.cooldown <= 0) {
        t.cooldown = def.cooldown[lv];
        addShockwave(origin, range, 0x76e8ff, 0.55, 0.58, true);
        for (const e of enemies) {
          if (!e.dead && e.pos.distanceTo(origin) <= range) {
            e.slowFactor = 1 - def.slow[lv];
            e.slowTimer = 2.2;
            damageEnemy(e, def.damage[lv], 0x76e8ff);
          }
        }
        audio.playCryoPulse();
      }
    }

    // Hide unused laser beams in pool
    for (let i = laserIdx; i < laserPool.length; i++) {
      laserPool[i].visible = false;
    }

    // 4. Update Mortar Parabolic Projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.age += dt;
      const t = Math.min(1, p.age / p.duration);
      p.mesh.position.lerpVectors(p.start, p.end, t);
      p.mesh.position.y += Math.sin(t * Math.PI) * p.arcHeight;
      p.trailTimer-=dt;
      if(p.trailTimer<=0) {
        trailAt(p.mesh.position);
        p.trailTimer=0.035;
      }
      p.mesh.rotation.x += dt * 10;
      p.mesh.rotation.y += dt * 8;

      if (t >= 1) {
        combatGroup.remove(p.mesh);
        projectiles.splice(i, 1);

        // Detonate AOE Magma Blast!
        addExplosionFlash(p.end.clone().add(new THREE.Vector3(0, 0.6, 0)), p.splash * 0.72, 0xff6e2e, 0.42);
        addShockwave(p.end, p.splash, 0xff8c38, 0.48, 0.22);
        spawnShards(p.end, 16, 0xff8a38, 1.15);
        audio.playExplosion(false);
        callbacks.onCameraShake?.(0.18);

        for (const e of enemies) {
          if (!e.dead && e.pos.distanceTo(p.end) <= p.splash + e.radius) {
            damageEnemy(e, p.damage, 0xff7038);
          }
        }
      }
    }

    // 5. Update Transient VFX (Rings, Spheres, Lightning, Orbital Strike)
    for (let i = transientEffects.length - 1; i >= 0; i--) {
      const fx = transientEffects[i];
      fx.age += dt;
      if(fx.age<0) continue;
      const p = Math.min(1, fx.age / fx.duration);

      if (fx.kind === 'ring') {
        const s = 0.25 + p * fx.maxRadius;
        fx.mesh.scale.set(s, s, 1);
        fx.mesh.material.opacity = (1 - p) * 0.85;
      } else if (fx.kind === 'sphere') {
        fx.mesh.visible=true;
        const s = 0.22 + Math.sin(p * Math.PI * 0.78) * fx.maxRadius*0.82;
        fx.mesh.scale.setScalar(s);
        fx.mesh.material.uniforms.uAge.value=p;
      } else if (fx.kind === 'lightning') {
        for(const [i,arc] of fx.mesh.children.entries()) arc.material.opacity=(1-p)*(i?0.98:0.55);
      } else if (fx.kind === 'orbital') {
        fx.telegraph.material.uniforms.uTime.value=fx.age;
        fx.beamOuter.material.uniforms.uTime.value=fx.age;
        fx.telegraph.rotation.z += dt * 1.2;
        if (fx.age < 0.32) {
          const s = 1.15 - (fx.age / 0.32) * 0.25;
          fx.telegraph.scale.set(s, s, 1);
        } else {
          if (!fx.impacted) {
            fx.impacted = true;
            callbacks.onOrbitalImpact?.(fx.strikePos);
            callbacks.onCameraShake?.(0.85);
            addShockwave(fx.strikePos, 11.5, 0xffd166, 0.78, 0.32);
            addShockwave(fx.strikePos, 9.2, 0x54f0ff, 0.62, 0.42);
            spawnShards(fx.strikePos, 78, 0xffcb5c, 1.85);

            // Massive orbital blast damage across 7.8 radius!
            for (const e of enemies) {
              if (!e.dead && e.pos.distanceTo(fx.strikePos) <= 7.8 + e.radius) {
                damageEnemy(e, e.isBoss ? 780 : 9999, 0xffd166);
              }
            }
          }
          const beamP = (fx.age - 0.32) / (fx.duration - 0.32);
          const fade = Math.max(0, 1 - beamP);
          fx.beamCore.material.opacity = fade * 0.96;
          fx.beamOuter.material.uniforms.uOpacity.value=fade;
          const shrink = 0.25 + fade * 0.95;
          fx.beamCore.scale.set(shrink, 1, shrink);
          fx.beamOuter.scale.set(shrink * 1.15, 1, shrink * 1.15);
          fx.telegraph.material.uniforms.uOpacity.value=fade*0.7;
        }
      }

      if (p >= 1) {
        if (fx.kind === 'orbital') {
          for(const part of [fx.telegraph,fx.beamCore,fx.beamOuter]) releaseEffect(part);
        } else {
          releaseEffect(fx.mesh);
        }
        transientEffects.splice(i, 1);
      }
    }

    // 6. Update 600-instance Physical Shatter Crystal Pool
    let anyShard = false;
    for (let i = 0; i < SHARD_MAX; i++) {
      const s = shards[i];
      if (!s.active) continue;
      anyShard = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
        dummy.updateMatrix();
        shardMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      s.vel.y -= 16.5 * dt;
      s.pos.addScaledVector(s.vel, dt);
      if (s.pos.y < 0.08) {
        s.pos.y = 0.08;
        s.vel.y *= -0.45;
        s.vel.x *= 0.76;
        s.vel.z *= 0.76;
      }
      s.rot.x += s.rVel.x * dt;
      s.rot.y += s.rVel.y * dt;
      s.rot.z += s.rVel.z * dt;
      const sc = s.scale * Math.min(1, (s.life / s.maxLife) * 1.8);
      dummy.position.copy(s.pos);
      dummy.rotation.copy(s.rot);
      dummy.scale.setScalar(Math.max(0.01, sc));
      dummy.updateMatrix();
      shardMesh.setMatrixAt(i, dummy.matrix);
    }
    if (anyShard) shardMesh.instanceMatrix.needsUpdate = true;
  }

  return {
    towers,
    enemies,
    get waveNumber() { return waveNumber; },
    get waveActive() { return waveActive; },
    get interWaveTimer() { return interWaveTimer; },
    placeTower,
    upgradeTower,
    sellTower,
    startNextWave,
    triggerOrbitalStrike,
    getActiveHotspot,
    resetAll,
    update
  };
}
