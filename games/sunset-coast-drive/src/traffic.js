import * as THREE from 'three';
import { LANE_CENTERS } from './track.js';
import { mesh, coachwork, roundedPanel, tube, batchParts } from './geometry.js';
import { canvasMap, contactShadow } from './textures.js';

const TRAFFIC_COLORS = [
  '#e6e8ec', // Alpine White
  '#2f3b4c', // Graphite Slate
  '#3e6685', // Mediterranean Steel Blue
  '#8c312b', // Bordeaux Red
  '#d4c4a8', // Warm Sand Silver
  '#2b4f45', // British Racing Green
  '#d4a84f', // Amalfi Lemon Ochre
  '#1f2229'  // Obsidian Black
];

const types = [
  {length:4.54,width:1.88,belt:.94,roof:1.43,axle:1.40,radius:.33, glass:[-.98,-.40,.67,1.43]},
  {length:4.80,width:2.02,belt:1.13,roof:1.76,axle:1.47,radius:.38, glass:[-1.10,-.58,1.23,1.69]},
  {length:4.12,width:1.83,belt:.81,roof:1.22,axle:1.26,radius:.32, glass:[-.83,-.43,.32,.82]},
  {length:5.12,width:2.07,belt:1.27,roof:2.13,axle:1.53,radius:.37, glass:[-2.20,-1.92,1.94,2.22]}
];
const paintKey = new THREE.MeshStandardMaterial();
const lampFront = new THREE.MeshStandardMaterial({color:'#dedfd6',emissive:'#ffedc5'});
const lampRear = new THREE.MeshStandardMaterial({color:'#9b2024',emissive:'#ff251b'});
const alloy = new THREE.MeshStandardMaterial({color:'#abb5bf',metalness:.86,roughness:.27});
const tire = new THREE.MeshStandardMaterial({color:'#222429',roughness:.88});
const windowMat = new THREE.MeshPhysicalMaterial({color:'#253743',metalness:.54,roughness:.13,clearcoat:1});
const ivory = new THREE.MeshStandardMaterial({color:'#eee3ca',roughness:.38});
const trim = new THREE.MeshStandardMaterial({color:'#252a2d',roughness:.53,metalness:.22});
const amberLens = new THREE.MeshStandardMaterial({color:'#b96526',roughness:.24,metalness:.18});
const mirrorGlass = new THREE.MeshStandardMaterial({color:'#a7bac4',roughness:.10,metalness:.93});
const prototypes = new Map(), paintMaterials = new Map();

function registration(label){
  return canvasMap(384,88,(c,w,h)=>{
    c.fillStyle='#deddd2';c.fillRect(0,0,w,h);
    c.fillStyle='#19487a';c.fillRect(0,0,28,h);c.fillRect(w-22,0,22,h);
    c.font='bold 20px sans-serif';c.fillStyle='#fff';c.fillText('I',9,66);
    c.fillStyle='#23292b';c.textAlign='center';c.font='bold 60px monospace';
    c.fillText(label,w/2+3,64,w-72);
  });
}

function buildPrototype(type) {
  const {length,width,belt,roof,axle,radius,glass:[base,front,rear,end]}=types[type];
  const half=length/2, w=width/2;
  const g=new THREE.Group();
  // Side elevation includes true concave wheel openings before extrusion across the track.
  const sh=new THREE.Shape();
  sh.moveTo(-half+.08,.28);
  for(const z of [-axle,axle]){
    sh.lineTo(z-radius-.055,.28);
    sh.absarc(z,radius,radius+.055,Math.PI,0,true);
  }
  sh.lineTo(half-.11,.28);
  sh.quadraticCurveTo(half,.35,half,belt-.19);
  sh.quadraticCurveTo(half,belt-.08,half-.16,belt-.055);
  sh.lineTo(end,belt+.015);
  sh.quadraticCurveTo(0,belt+.055,base,belt);
  sh.quadraticCurveTo(-half+.29,belt-.035,-half+.07,belt-(type === 3 ? 0.07 : 0.19));
  sh.quadraticCurveTo(-half-.02,belt-.24,-half+.01,.44);
  sh.closePath();
  const depth=width-.12;
  const body=new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:true,bevelSize:.053,
    bevelThickness:.061,bevelSegments:3,curveSegments:12});
  body.translate(0,0,-depth/2).rotateY(-Math.PI/2);
  // Tuck the lower rocker inboard and taper the corners beyond the wheels.
  const p=body.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i), y=p.getY(i);
    const endT=THREE.MathUtils.smoothstep(Math.abs(z),axle+.20,half);
    const sill=1-THREE.MathUtils.smoothstep(y,.27,belt*.92);
    p.setX(i,p.getX(i)*(1-endT*(type===3 ? .062 : .14)-.035*sill));
  }
  body.computeVertexNormals();
  mesh(g,body,paintKey).castShadow=true;
  const cap=type===3?ivory:paintKey;
  if(type!==2) {
    mesh(g,coachwork([[base,w*.93,belt-.026,belt+.06],[front,w*.861,belt-.02,roof-.045],
      [(front+rear)/2,w*.865,belt-.02,roof],[rear,w*.858,belt-.02,roof-.043],
      [end,w*.94,belt-.02,belt+.07]]),windowMat);
    mesh(g,coachwork([[front-.07,w*.764,roof-.094,roof-.026],[front+.08,w*.812,roof-.049,roof+.023],
      [rear-.08,w*.814,roof-.052,roof+.02],[rear+.07,w*.77,roof-.096,roof-.028]]),cap);
    for(const s of [-1,1]){
      const pillar=(x,y,z,xx,yy,zz,r)=>mesh(g,tube([[s*x,y,z],[s*(x+xx)/2,(y+yy)/2,(z+zz)/2],[s*xx,yy,zz]],r,6),cap);
      pillar(w*.92,belt,base,w*.77,roof-.055,front,.045);
      pillar(w*.925,belt+.02,end,w*.77,roof-.063,rear,.066);
      for(const z of type===3?[-.82,.33,1.13]:[(front+rear)/2]){
        mesh(g,tube([[s*w*.86,belt+.02,z],[s*w*.885,(belt+roof)/2,z+.02],
          [s*w*.82,roof-.06,z+.05]],type===3 ? .031 : .044,7),type===3?ivory:trim);
      }
      mesh(g,tube([[s*w*.91,belt+.035,base],[s*w*.92,belt+.048,front],
        [s*w*.90,belt+.049,rear],[s*w*.91,belt+.047,end]],.016,12),alloy);
      if(type===1) mesh(g,tube([[s*w*.65,roof-.04,front],[s*w*.68,roof+.08,front+.23],
        [s*w*.68,roof+.08,rear-.16],[s*w*.65,roof-.04,rear]],.028,14),alloy);
    }
  } else {
    const cockpit=mesh(g,new THREE.SphereGeometry(1,24,12),tire,0,belt+.054,-.02);
    cockpit.scale.set(w*.78,.044,.66);
    const screen=mesh(g,roundedPanel(width*.82,roof-belt+.08,.026,.057),windowMat,0,(roof+belt)/2,(base+front)/2);
    screen.rotation.x=.72;
    mesh(g,tube([[-w*.83,roof-.06,front],[-.35,roof+.012,front],[.35,roof+.012,front],[w*.83,roof-.06,front]],.026),alloy);
    for(const s of [-1,1]){
      mesh(g,tube([[s*w*.86,belt,base],[s*w*.84,(belt+roof)/2,(base+front)/2],[s*w*.83,roof-.06,front]],.028),alloy);
      const seat=mesh(g,roundedPanel(.51,.43,.16,.12),tire,s*.40,belt+.11,.39);
      seat.rotation.x=.16;
      mesh(g,tube([[s*.57,belt,.59],[s*.54,belt+.32,.56],[s*.33,belt+.36,.56],
        [s*.25,belt+.03,.61]],.028,12),alloy);
    }
  }
  const lens = roundedPanel(type === 3 ? 0.26 : 0.385, type === 3 ? 0.185 : 0.105, 0.06, 0.053);
  const plate=new THREE.MeshStandardMaterial({map:registration(['NA 472 GT','SA 095 VC','AM 216 RS','NA 064 CV'][type]),roughness:.60});
  if(type===3){
    mesh(g,coachwork([[front-.04,w*.71,roof-.012,roof+.066],[front+.27,w*.76,roof+.018,roof+.15],
      [rear-.25,w*.76,roof+.018,roof+.15],[rear+.03,w*.71,roof-.012,roof+.066]]),ivory);
    mesh(g,tube([[0,belt+.095,base-.027],[0,(belt+roof)/2,(base+front)/2-.052],
      [0,roof-.07,front-.047]],.021,8),ivory);
  }
  for(const s of [-1,1]){
    for (const z of [-axle,axle]){
      const liner=mesh(g,new THREE.CylinderGeometry(radius+.045,radius+.045,.10,24),tire,s*(w-.17),radius,z);
      liner.rotation.z=Math.PI/2;
    }
    mesh(g,tube([[s*w*.89,belt+.041,base+.23],[s*w,belt+.089,base+.24],
      [s*(w+.092),belt+.13,base+.24]],.025,5),trim);
    const mirror=mesh(g,roundedPanel(.178,.102,.127,.039),paintKey,s*(w+.097),belt+.142,base+.24);
    mirror.rotation.y=s*.15;
    mesh(g,roundedPanel(.146,.077,.009,.026),mirrorGlass,s*(w+.100),belt+.142,base+.308).rotation.y=s*.15;
    for(const dir of [-1,1]){
      const housing=mesh(g,lens,tire,s*w*.68,belt-.17,dir*(half+.036));
      housing.scale.set(1.09,1.22,1);
      mesh(g,lens,dir<0?lampFront:lampRear,s*w*.68,belt-.17,dir*(half+.049));
      const ledY=belt-.17+(type===3 ? .058 : .028);
      mesh(g,tube([[s*w*.53,ledY,dir*(half+.091)],[s*w*.69,ledY,dir*(half+.094)],
        [s*w*.80,ledY+.013,dir*(half+.087)]],.011,6),dir<0?lampFront:lampRear);
      mesh(g,roundedPanel(.033,.065,.016,.009),amberLens,s*w*.80,belt-.18,dir*(half+.087));
    }
    for(const z of type===2?[.06]:[-.39,.70])
      mesh(g,roundedPanel(.024,.033,.15,.011),alloy,s*(w+.006),belt-.092,z);
    if(type===3)
      mesh(g,tube([[s*w,belt-.13,-half+.21],[s*(w+.018),belt-.15,-.72],[s*(w+.018),belt-.15,1.46],[s*w,belt-.13,half-.16]],.023),ivory);
    mesh(g,tube([[s*w,.39,-axle+.39],[s*(w+.008),.38,0],[s*w,.41,axle-.39]],.017),alloy);
  }
  for(const s of [-1,1]){
    const stations=[[half-.32,w*.96,.30,.57],[half-.06,w*.93,.29,.58],[half+.047,w*.83,.34,.54]]
      .map(([z,...rest])=>[s*z,...rest]);
    if(s<0) stations.reverse();
    mesh(g,coachwork(stations),type===1?trim:paintKey);
    mesh(g,roundedPanel(width*.82,.075,.085,.029),type===3?alloy:trim,0,.377,s*(half+.044));
    mesh(g,new THREE.PlaneGeometry(.46,.106),plate,0,.494,s*(half+.095)).rotation.y=s<0?Math.PI:0;
  }
  mesh(g,roundedPanel(width*.63,.143,.044,.045),tire,0,belt-.21,-half-.048);
  for(let i=0;i<3;i++) mesh(g,roundedPanel(width*.59,.011,.01,.004),alloy,0,belt-.25+i*.037,-half-.078);
  batchParts(g);
  return g;
}

const wheelModels=new Map();
function wheelModel(radius){
  if(wheelModels.has(radius)) return wheelModels.get(radius);
  const g=new THREE.Group();
  const section=[[.61,-.28],[.83,-.32],[.96,-.27],[1,-.19],[1,.19],
    [.95,.28],[.83,.32],[.64,.29],[.60,.23],[.61,-.28]];
  const tireGeo=new THREE.LatheGeometry(section.map(([r,y])=>new THREE.Vector2(r*radius,y*radius)),32);
  tireGeo.rotateZ(-Math.PI/2);
  mesh(g,tireGeo,tire);
  const hub=mesh(g,new THREE.CylinderGeometry(radius*.60,radius*.60,.084,24),trim);
  hub.rotation.z=Math.PI/2;
  for(let k=0;k<7;k++){
    const a=k*Math.PI*2/7;
    const spoke=mesh(g,new THREE.BoxGeometry(.152,.028,radius*.63),alloy,0,Math.sin(a)*radius*.32,Math.cos(a)*radius*.32);
    spoke.rotation.x=-a;
  }
  const lip=mesh(g,new THREE.TorusGeometry(radius*.64,.013,6,24),alloy,.075);
  lip.rotation.y=Math.PI/2;
  const cap=mesh(g,new THREE.CylinderGeometry(radius*.17,radius*.19,.027,12),alloy,.082);
  cap.rotation.z=Math.PI/2;
  batchParts(g);
  wheelModels.set(radius,g);
  return g;
}

function buildTrafficMesh(type,color){
  if(!prototypes.has(type)) prototypes.set(type,buildPrototype(type));
  if(!paintMaterials.has(color)) paintMaterials.set(color,new THREE.MeshPhysicalMaterial({
    color,metalness:.46,roughness:.28,clearcoat:.84,clearcoatRoughness:.16}));
  const group=prototypes.get(type).clone();
  const lights=[];
  group.traverse(part=>{
    if(part.isMesh) part.receiveShadow=true;
    if(part.material===paintKey) part.material=paintMaterials.get(color);
    if(part.material===lampFront || part.material===lampRear){
      const front=part.material===lampFront;
      part.material=part.material.clone();
      lights.push({material:part.material,front});
    }
  });
  const {width,length,radius,axle}=types[type];
  group.add(contactShadow(width*1.35,length*1.15));
  const wheels=[];
  for(const s of [-1,1]) for(const z of [-axle,axle]){
    const wheel=wheelModel(radius).clone();
    wheel.position.set(s*(width/2-.043),radius,z);
    wheel.rotation.y=s<0?Math.PI:0;
    group.add(wheel);wheels.push(wheel);
  }
  return {group,length,width,wheels,lights,radius};
}

/**
 * Realistic bidirectional coastal highway traffic manager with
 * smooth spline tracking, safe gap spacing, and Near-Miss Overtake detection.
 */
export function createTrafficSystem(scene, track) {
  const vehicles = [];
  const laneSpecs = [
    { lat: LANE_CENTERS.forwardOuter, dir: 1, baseSpeed: 22 },
    { lat: LANE_CENTERS.forwardInner, dir: 1, baseSpeed: 28 },
    { lat: LANE_CENTERS.oncomingInner, dir: -1, baseSpeed: 24 },
    { lat: LANE_CENTERS.oncomingOuter, dir: -1, baseSpeed: 19 }
  ];

  const COUNT = 26;
  const basisMat = new THREE.Matrix4();
  const negForward = new THREE.Vector3();
  const vehicleRight = new THREE.Vector3();

  for (let i = 0; i < COUNT; i++) {
    const laneIdx = i % laneSpecs.length;
    const lane = laneSpecs[laneIdx];
    const typeIdx = (i + Math.floor(i / 4)) % 4;
    const color = TRAFFIC_COLORS[i % TRAFFIC_COLORS.length];
    const { group, length, width, wheels, lights, radius } = buildTrafficMesh(typeIdx, color);
    scene.add(group);

    // Distribute cleanly around the 2.95km loop (leave starting 110m clear right ahead of player!)
    const s = ((110 + (i / COUNT) * (track.totalLength - 160)) % track.totalLength);
    vehicles.push({
      mesh: group, wheels, lights, radius,
      s,
      lat: lane.lat,
      dir: lane.dir,
      speed: lane.baseSpeed + (i % 3) * 2.5,
      length,
      width,
      overtakenCooldown: 0
    });
  }

  function wrapDeltaS(a, b) {
    let ds = a - b;
    const half = track.totalLength * 0.5;
    if (ds > half) ds -= track.totalLength;
    if (ds < -half) ds += track.totalLength;
    return ds;
  }

  function update(dt, playerState, onNearMiss, onBump) {
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      v.s = (v.s + v.dir * v.speed * dt + track.totalLength) % track.totalLength;
      if (v.overtakenCooldown > 0) v.overtakenCooldown -= dt;

      const ds = wrapDeltaS(v.s, playerState.s);
      v.mesh.visible = Math.abs(ds) < 420;
      if (!v.mesh.visible) continue;
      const st = track.sampleAtS(v.s);
      const darkness = Math.max(st.tunnelFactor,playerState.headlightsAuto ? .88 : 0);
      for (const light of v.lights) light.material.emissiveIntensity =
        (light.front ? .23 : .54) + darkness * (light.front ? 2.4 : 1.65);
      for (const wheel of v.wheels) wheel.rotation.x -= dt*v.speed/v.radius;
      v.mesh.position.copy(st.pos).addScaledVector(st.right, v.lat);

      // Local -Z is forward along vehicle heading (dir === 1 => +tangent, dir === -1 => -tangent)
      vehicleRight.copy(st.right).multiplyScalar(v.dir);
      negForward.copy(st.tangent).multiplyScalar(-v.dir);
      basisMat.makeBasis(vehicleRight, st.up, negForward);
      v.mesh.quaternion.setFromRotationMatrix(basisMat);

      // Check proximity with player car
      const dLat = v.lat - playerState.lat;
      const halfLen = (v.length + 4.4) * 0.5;
      const halfWid = (v.width + 1.94) * 0.5;

      // Forgiving collision check (gentle glance off instead of frustrating dead-stop!)
      if (Math.abs(ds) < halfLen * 0.88 && Math.abs(dLat) < halfWid * 0.84) {
        if (onBump) onBump(v, ds, dLat);
      } else if (
        v.overtakenCooldown <= 0 &&
        playerState.speedKmh > 105 &&
        Math.abs(ds) < 3.6 &&
        Math.abs(dLat) < halfWid + 1.95
      ) {
        v.overtakenCooldown = 4.0;
        const isOncoming = v.dir < 0;
        if (onNearMiss) onNearMiss(v, isOncoming);
      }
    }
  }

  return {
    vehicles,
    update,
    wrapDeltaS
  };
}
