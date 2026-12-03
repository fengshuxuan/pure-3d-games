import * as THREE from 'three';
import { TAU, surface, mesh, beam, oval, batch, fitLink } from './geometry.js';

const paint = (color, metalness = .32, roughness = .27) =>
  new THREE.MeshStandardMaterial({color, metalness, roughness});
const pearl = new THREE.MeshPhysicalMaterial({color:0xe9f3ef, metalness:.25, roughness:.24, clearcoat:.85});
const alloy = paint(0x647884,.82,.26);
const rubber = paint(0x0b1520,.08,.63);
const visor = new THREE.MeshPhysicalMaterial({color:0x063847,metalness:.63,roughness:.13,clearcoat:1,
  emissive:0x006b82,emissiveIntensity:.22,side:THREE.DoubleSide});
const led = new THREE.MeshBasicMaterial({color:new THREE.Color(.035,1.12,1.24)});
const brake = new THREE.MeshBasicMaterial({color:new THREE.Color(1.45,.065,.017)});

function texture(width,height,draw) {
  const c=document.createElement('canvas');
  c.width=width; c.height=height;
  draw(c.getContext('2d'));
  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

let carbon;
function carbonFiber() {
  if (carbon) return carbon;
  const map=texture(64,64,ctx=>{
    ctx.fillStyle='#131d25'; ctx.fillRect(0,0,64,64);
    for(let y=-8;y<64;y+=4) for(let x=-8;x<64;x+=8) {
      ctx.fillStyle=(x/8+y/4)%2 ? '#2c3841' : '#202a32';
      ctx.fillRect(x+((y/4)%2)*4,y,7,2);
    }
  });
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.repeat.set(4,6);
  carbon=new THREE.MeshStandardMaterial({map,metalness:.36,roughness:.39});
  return carbon;
}

function racePlate(number, accent) {
  const map=texture(256,128,ctx=>{
    ctx.fillStyle='#102029'; ctx.fillRect(0,0,256,128);
    ctx.fillStyle=accent;
    for(const x of [-26,-4,218,240]) {
      ctx.beginPath(); ctx.moveTo(x+41,0); ctx.lineTo(x+54,0);
      ctx.lineTo(x+13,128); ctx.lineTo(x,128); ctx.fill();
    }
    ctx.fillStyle='#f2f6e9'; ctx.textAlign='center';
    ctx.font='italic 900 75px Arial, sans-serif'; ctx.fillText(number,128,89,182);
    ctx.fillStyle=accent; ctx.fillRect(68,102,121,5);
  });
  return new THREE.MeshStandardMaterial({map,roughness:.34,metalness:.19,side:THREE.DoubleSide});
}

// A station defines Z, half-beam, chine elevation, keel depth and deck crown.
function hull(parent, stations, topMat, bottomMat, offset = () => 0) {
  function section(u,v,top) {
    const t=v*(stations.length-1), i=Math.min(stations.length-2,Math.floor(t));
    const f=t-i, a=stations[i], b=stations[i+1];
    const blend=j=>THREE.MathUtils.lerp(a[j],b[j],f);
    const w=blend(1), s=2*u-1, z=blend(0);
    const rise=top ? blend(4)*Math.pow(Math.max(0,1-s*s),.68)
                   : -blend(3)*(1-Math.pow(Math.abs(s),1.25));
    return [s*w+offset(v),blend(2)+rise,z];
  }
  const n=stations.length-1;
  mesh(parent,surface(16,n,(u,v)=>section(u,v,true),true),topMat);
  mesh(parent,surface(16,n,(u,v)=>section(u,v,false)),bottomMat);
  for(const v of [0,1]) {
    mesh(parent,surface(16,1,(u,t)=>{
      const a=section(u,v,false), b=section(u,v,true);
      return [a[0],THREE.MathUtils.lerp(a[1],b[1],t),a[2]];
    },v===0),bottomMat);
  }
}

function stripeTube(parent, mat, points, radius) {
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  return mesh(parent,new THREE.TubeGeometry(curve,12,radius,6,false),mat);
}

function buildPump(parent,s,accent) {
  const joint=new THREE.Group();
  joint.position.set(s*.405,.265,1.34);
  parent.add(joint);
  const lathe=(profile,mat)=>{
    const part=mesh(joint,new THREE.LatheGeometry(profile.map(([r,z])=>new THREE.Vector2(r,z)),20),mat);
    part.rotation.x=Math.PI/2;
  };
  lathe([[.16,-.11],[.245,.01],[.225,.13],[.18,.41],[.167,.465],[.14,.465],[.14,.27]],alloy);
  lathe([[.213,.13],[.226,.15],[.221,.20],[.207,.22]],rubber);
  lathe([[.178,.374],[.181,.39],[.18,.411]],accent);
  mesh(joint,new THREE.CircleGeometry(.15,20),rubber,0,0,.30);
  mesh(joint,new THREE.TorusGeometry(.148,.012,6,24),led,0,0,.463);
  for(let i=0;i<6;i++){
    const a=i*TAU/6;
    beam(joint,alloy,[.05*Math.cos(a-.4),.05*Math.sin(a-.4),.326],
      [.137*Math.cos(a),.137*Math.sin(a),.36],.012);
  }
  batch(joint);
  return joint;
}

function buildRacer(body, primary, trim, plate, dynamic) {
  const hip=new THREE.Vector3(0,.80,.46);
  const upper=new THREE.Group();
  upper.position.copy(hip);
  const fixed=new THREE.Group();
  const torso=oval(upper,rubber,[0,.31,-.13],[.29,.43,.205]);
  torso.rotation.x=-.37;
  const vest=oval(upper,primary,[0,.38,-.13],[.30,.32,.208]);
  vest.rotation.x=-.42;
  for(const s of [-1,1]){
    const piping=oval(upper,trim,[s*.205,.39,.007],[.045,.26,.045]);
    piping.rotation.x=-.45;
    const thigh=oval(fixed,rubber,[s*.265,.71,.23],[.119,.15,.32]);
    thigh.rotation.x=.25;
    beam(fixed,rubber,[s*.31,.68,-.025],[s*.43,.38,.46],.109,.078,12);
    oval(fixed,primary,[s*.336,.665,-.015],[.087,.113,.104]);
    oval(fixed,rubber,[s*.447,.353,.40],[.095,.069,.198]);
  }
  const bib=mesh(upper,new THREE.PlaneGeometry(.31,.16),plate,0,.40,.092);
  bib.rotation.x=-.40;
  oval(upper,rubber,[0,.666,-.255],[.145,.12,.125]);
  oval(upper,pearl,[0,.83,-.30],[.245,.255,.255]);
  mesh(upper,surface(26,5,(u,v)=>{
    const a=(u-.5)*4.55,b=(v-.5)*.76+.09;
    return [.252*Math.sin(a)*Math.cos(b),.825+.237*Math.sin(b),-.30-.265*Math.cos(a)*Math.cos(b)];
  },true),visor);
  for(const s of [-1,1]){
    stripeTube(upper,trim,[[s*.092,1.04,-.42],[s*.092,1.073,-.31],[s*.092,1.022,-.16],[s*.092,.90,-.067]],.021);
    beam(upper,alloy,[s*.234,.832,-.30],[s*.25,.832,-.30],.039);
  }
  const arms=[];
  for(const s of [-1,1]){
    const shoulder=new THREE.Vector3(s*.274,.527,-.18);
    const grip=new THREE.Vector3(s*.47,.905,-.49);
    const sleeve=mesh(body,new THREE.CylinderGeometry(.081,.109,1,12),primary);
    const forearm=mesh(body,new THREE.CylinderGeometry(.052,.078,1,12),rubber);
    const joint=oval(body,trim,[0,0,0],[.084,.085,.082]);
    oval(fixed,rubber,grip.toArray(),[.076,.065,.093]);
    arms.push({s,shoulder,grip,sleeve,forearm,joint});
  }
  body.add(batch(fixed),batch(upper));
  const from=new THREE.Vector3(), elbow=new THREE.Vector3();
  function pose(bank,crouch) {
    upper.rotation.set(-.16*crouch,bank*.11,bank*.33);
    upper.position.y=hip.y-.085*crouch;
    for(const arm of arms){
      from.copy(arm.shoulder).applyQuaternion(upper.quaternion).add(upper.position);
      elbow.lerpVectors(from,arm.grip,.52);
      elbow.x+=arm.s*.121;
      elbow.y-=.085;
      elbow.z+=.113;
      fitLink(arm.sleeve,from,elbow);
      fitLink(arm.forearm,elbow,arm.grip);
      arm.joint.position.copy(elbow);
    }
  }
  pose(0,.22);
  if(!dynamic) batch(body);
  return pose;
}

export function makeCraft({primary=0x00b8d3,trim=0xff5127,number='X-09',player=false}={}) {
  const group=new THREE.Group(), deck=new THREE.Group();
  const skin=paint(primary), accent=paint(trim), dark=carbonFiber();
  const plate=racePlate(number,'#'+trim.toString(16).padStart(6,'0'));
  hull(deck,[[-2.32,.025,.53,.025,.02],[-2.07,.28,.43,.17,.17],[-1.64,.52,.35,.28,.23],
    [-1.12,.72,.30,.32,.25],[-.56,.81,.275,.34,.19],[.10,.81,.245,.34,.13],
    [.78,.73,.24,.29,.11],[1.36,.66,.25,.20,.10],[1.61,.56,.29,.14,.075]],pearl,dark);
  // Raised intake fairing, saddle and the recessed traction pads on either side.
  hull(deck,[[-2.18,.018,.515,.03,.05],[-1.72,.23,.55,.10,.11],[-1.21,.43,.555,.10,.20],
    [-.83,.415,.53,.10,.29],[-.46,.265,.51,.12,.23],[-.34,.16,.48,.1,.13]],skin,dark);
  hull(deck,[[-.52,.11,.50,.06,.13],[-.19,.23,.56,.09,.18],[.19,.266,.62,.12,.17],
    [.70,.31,.65,.17,.18],[1.09,.27,.61,.14,.15],[1.32,.17,.51,.08,.065]],rubber,accent);
  for(const s of [-1,1]){
    hull(deck,[[-1.48,.038,.39,.038,.06],[-1.02,.10,.32,.11,.14],[-.35,.145,.265,.14,.12],
      [.36,.17,.26,.13,.12],[.99,.162,.32,.13,.16],[1.51,.12,.47,.10,.115],[1.70,.065,.51,.07,.055]],
      skin,dark,v=>s*(.51+.43*Math.sin(v*1.7)));
    stripeTube(deck,led,[[s*.69,.37,-1.02],[s*.86,.32,-.42],[s*1.01,.32,.43],[s*1.06,.40,1.05],[s*1.035,.53,1.54]],.023);
    hull(deck,[[-.42,.075,.425,.03,.008],[.06,.15,.36,.03,.014],[.78,.15,.355,.03,.014],
      [1.15,.09,.39,.03,.01]],dark,dark,()=>s*.49);
    for(let j=0;j<6;j++) beam(deck,alloy,[s*.39,.384,.12+j*.125],[s*.58,.379,.16+j*.125],.009);
    hull(deck,[[.61,.03,.39,.02,.035],[.92,.14,.405,.04,.075],[1.40,.15,.53,.04,.056],
      [1.60,.10,.62,.025,.035]],accent,dark,v=>s*(.71+.21*v));
    stripeTube(deck,accent,[[s*.10,.555,-2.04],[s*.29,.618,-1.65],[s*.46,.61,-1.18],[s*.60,.51,-.80]],.036);
    for(let j=0;j<3;j++) {
      const vent=oval(deck,dark,[s*(.44+j*.029),.558-j*.009,-1.35+j*.13],[.075,.016,.034]);
      vent.rotation.z=-s*.35;
    }
    beam(deck,alloy,[s*.08,.67,-.75],[s*.34,.895,-.55],.034);
    beam(deck,rubber,[s*.32,.896,-.555],[s*.53,.905,-.46],.046);
    beam(deck,brake,[s*.54,.371,1.53],[s*.31,.383,1.59],.023);
  }
  const shield=(u,v)=>{
    const s=2*u-1;
    return [s*(.315+.074*v),.71+.275*v-.073*s*s,-1.20+.37*v+.19*s*s];
  };
  mesh(deck,surface(14,5,shield,true),visor);
  for(const u of [0,1]) stripeTube(deck,alloy,[shield(u,0),shield(u,.5),shield(u,1)],.021);
  stripeTube(deck,dark,[shield(0,1),shield(.25,1),shield(.5,1),shield(.75,1),shield(1,1)],.025);
  const stern=mesh(deck,new THREE.PlaneGeometry(.55,.235),plate,0,.465,1.43);
  stern.rotation.x=-.62;
  for(const s of [-1,1]){
    const numberPanel=mesh(deck,new THREE.PlaneGeometry(.56,.18),plate,s*.79,.402,.77);
    numberPanel.rotation.order='YXZ';
    numberPanel.rotation.y=s*Math.PI*.46;
    numberPanel.rotation.x=-.40;
  }
  group.add(batch(deck));
  const pumps=[-1,1].map(s=>buildPump(group,s,accent));
  const pose=buildRacer(group,accent,skin,plate,player);
  group.name=player?'苍穹-X9':number;
  return {group,pumps,pose};
}

