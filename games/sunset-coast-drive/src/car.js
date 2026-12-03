import * as THREE from 'three';
import { createCockpitCluster, cabinFinish, canvasMap, contactShadow, enamelPlate } from './textures.js';
import { mesh, coachwork, roundedPanel, tube, surface, batchParts } from './geometry.js';

export const PAINT_PRESETS = {
  rosso: { name: '法拉利红', color: '#c41c22', metalness: 0.58, roughness: 0.16, clearcoat: 1.0 },
  pearl: { name: '珠光银白', color: '#dde3ec', metalness: 0.68, roughness: 0.14, clearcoat: 1.0 },
  navy: { name: '午夜海蓝', color: '#143366', metalness: 0.72, roughness: 0.15, clearcoat: 1.0 },
  gold: { name: '托斯卡纳金', color: '#d18e26', metalness: 0.74, roughness: 0.16, clearcoat: 1.0 }
};

// Rubber ribbons use the road plane under the rear axle, independent of body roll.
function createSkidRibbons(scene, track) {
  const capacity = 520;
  const vertices = new Float32Array(capacity * 12);
  const indices = [];
  for (let i=0;i<capacity;i++){
    const a=4*i;
    indices.push(a,a+2,a+1,a+1,a+2,a+3);
  }
  const geo=new THREE.BufferGeometry();
  const attr=new THREE.BufferAttribute(vertices,3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',attr);
  geo.setIndex(indices);
  geo.setDrawRange(0,0);
  const marks=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:'#171619',
    transparent:true,opacity:.46,depthWrite:false,side:THREE.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  marks.frustumCulled=false;
  scene.add(marks);
  const prev=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  const next=prev.map(()=>new THREE.Vector3());
  const offset=new THREE.Vector3();
  let active=false, cursor=0, used=0;
  function clear(){
    active=false;cursor=0;used=0;geo.setDrawRange(0,0);
  }
  function update(root,state,slipping){
    if (!slipping || state.speedMs<13) { active=false; return; }
    const road=track.sampleAtS(state.s-1.32);
    for(let i=0;i<4;i++){
      const tireCenter = i < 2 ? -0.96 : 0.96;
      const treadEdge = i % 2 ? 0.103 : -0.103;
      const p = next[i].set(tireCenter + treadEdge, 0, 1.32).applyMatrix4(root.matrixWorld);
      const height=offset.subVectors(p,road.pos).dot(road.up);
      p.addScaledVector(road.up,.024-height);
    }
    const stride=prev[0].distanceTo(next[0]);
    if(active && stride<.36) return;
    if(active && stride<8){
      for(const i of [0,2]){
        const v=cursor*12;
        prev[i].toArray(vertices,v);prev[i+1].toArray(vertices,v+3);
        next[i].toArray(vertices,v+6);next[i+1].toArray(vertices,v+9);
        attr.addUpdateRange(v,12);
        cursor=(cursor+1)%capacity;
      }
      used=Math.min(capacity,used+2);
      geo.setDrawRange(0,used*6);
      attr.needsUpdate=true;
    }
    for(let i=0;i<4;i++) prev[i].copy(next[i]);
    active=true;
  }
  return {update,clear};
}

// Local -Z is forward. Suspension moves the coachwork, cabin and camera together.
export function createPlayerSupercar(scene, track, state) {
  const root = new THREE.Group();
  scene.add(root);

  // Body pivot carries suspension pitch (nose dive/squat) & cornering roll
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: PAINT_PRESETS.rosso.color,
    metalness: PAINT_PRESETS.rosso.metalness,
    roughness: PAINT_PRESETS.rosso.roughness,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.45
  });

  const standard = (color, roughness, metalness = 0) =>
    new THREE.MeshStandardMaterial({color, roughness, metalness});
  const carbonMat = new THREE.MeshStandardMaterial({map:cabinFinish('carbon'), roughness:0.38, metalness:0.42});
  const leather = new THREE.MeshStandardMaterial({map:cabinFinish('dash'),roughness:0.85});
  const grip = new THREE.MeshStandardMaterial({map:cabinFinish('grip'),roughness:0.72});
  const chrome = standard('#cbd3d9',0.22,0.93);
  const satin = standard('#a8acb1',0.36,0.8);
  const black = standard('#181b20',0.67);
  const tireMat = standard('#242427',0.86);
  const glass = new THREE.MeshPhysicalMaterial({color:'#899ba9',roughness:0.09,metalness:0.32,
    transparent:true,opacity:0.38,depthWrite:false,side:THREE.DoubleSide});
  const mirror = standard('#a5bed0',0.075,0.96);
  const tailMat = new THREE.MeshStandardMaterial({color:'#810d20',emissive:'#ff1727',
    emissiveIntensity:1,roughness:0.24});
  const headMat = new THREE.MeshBasicMaterial({color:new THREE.Color(1.7,1.62,1.35)});
  const shell = new THREE.Group();
  bodyPivot.add(shell);
  root.add(contactShadow(2.84,5.55));
  const egg = new THREE.SphereGeometry(1,28,16);
  function oval(parent,mat,x,y,z,w,h,d) {
    const m = mesh(parent,egg,mat,x,y,z);
    m.scale.set(w,h,d);
    return m;
  }
  function line(parent,mat,points,r,steps) {
    return mesh(parent,tube(points,r,steps),mat);
  }

  // A continuous shoulder sweeps from the blade nose around the wheel openings into the tail.
  const stations = [[-2.31,.63,.36,.53],[-2.15,.88,.29,.65],[-1.88,.97,.27,.76],
    [-1.36,1.015,.25,.86],[-.83,.98,.25,.82],[-.30,.92,.24,.805],
    [.35,.94,.24,.805],[.84,1.02,.25,.89],[1.32,1.065,.27,.97],
    [1.85,1.03,.31,.94],[2.14,.99,.33,.87],[2.26,.89,.41,.81]];
  const sections = [];
  for (let i=0; i<stations.length-1;i++) {
    const a=stations[i], b=stations[i+1];
    const count=Math.ceil((b[0]-a[0])/.048);
    for(let j=0;j<count;j++) sections.push(a.map((v,k)=>THREE.MathUtils.lerp(v,b[k],j/count)));
  }
  sections.push(stations.at(-1));
  mesh(shell,coachwork(sections,[[-1.36,.397,.35],[1.32,.414,.365]]),paintMat).castShadow=true;
  const mirrorGlass = roundedPanel(.22,.087,.013,.04);
  const fascia = roundedPanel(1.78,.265,.072,.10);
  mesh(shell,fascia,carbonMat,0,.68,2.24);
  mesh(shell,roundedPanel(1.62,.16,.07,.07),black,0,.46,-2.24);
  mesh(shell,coachwork([[-2.35,.72,.28,.31],[-2.17,.97,.255,.32],[-1.96,.97,.25,.31]]),carbonMat);
  mesh(shell,coachwork([[1.72,.87,.23,.37],[2.12,.98,.245,.44],[2.31,.83,.29,.47]]),carbonMat);
  line(shell,paintMat,[[-.98,.85,2.09],[-.64,.92,2.19],[0,.935,2.21],[.64,.92,2.19],[.98,.85,2.09]],.032);
  const manifolds = standard('#b92825',.36,.45);
  const jets = [];
  const jetBox = new THREE.BoxGeometry(2, 2, 1).translate(0, 0, .5);
  const jetMat = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{
      uBoost:{value:0}, uPower:{value:0}, uTime:{value:0},
      uSheath:{value:new THREE.Color('#38d2ff')}, uCore:{value:new THREE.Color('#eefcff')}
    },
    vertexShader: /* glsl */ `
      varying vec3 vEntry;
      varying vec3 vRay;
      void main() {
        vec3 viewPos = (modelViewMatrix * vec4(position, 1.0)).xyz;
        // Express the camera ray in the non-uniformly scaled nozzle's local space.
        vec3 x = modelViewMatrix[0].xyz, y = modelViewMatrix[1].xyz, z = modelViewMatrix[2].xyz;
        vRay = vec3(dot(viewPos,x)/max(dot(x,x),0.000001),
                    dot(viewPos,y)/max(dot(y,y),0.000001),
                    dot(viewPos,z)/max(dot(z,z),0.000001));
        vEntry = position;
        gl_Position = projectionMatrix * vec4(viewPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uBoost, uPower, uTime;
      uniform vec3 uSheath, uCore;
      varying vec3 vEntry;
      varying vec3 vRay;
      void main() {
        vec3 ray = vRay * inversesqrt(max(dot(vRay,vRay),0.000001));
        vec3 high = step(vec3(0.0),ray);
        vec3 edge = mix(vec3(-1.0,-1.0,0.0),vec3(1.0),high);
        vec3 travel = abs(edge-vEntry)/max(abs(ray),vec3(0.000001));
        travel = mix(vec3(10000.0),travel,step(vec3(0.000001),abs(ray)));
        float path = min(travel.x,min(travel.y,travel.z));
        vec3 color = vec3(0.0);
        for (int i=0; i<10; i++) {
          vec3 p = vEntry + ray * path * ((float(i)+0.5)/10.0);
          float z = clamp(p.z,0.0,1.0);
          float shock = abs(fract(3.4*z + .022*sin(uTime*79.0)) * 2.0 - 1.0);
          float radius = (1.0-.71*z) * (.91+.09*shock);
          float r = length(p.xy)/max(radius,.0001);
          float sheath = (1.0-smoothstep(.35,1.0,r))*(1.0-smoothstep(.32,1.0,z));
          float core = (1.0-smoothstep(.02,.21+.48*shock,r))*(1.0-z);
          color += mix(vec3(1.0,.19,.018),uSheath,uBoost)*sheath +
                   mix(vec3(1.0,.56,.14),uCore,uBoost)*core;
        }
        gl_FragColor = vec4(color*(.14*min(path,2.4))*uPower,1.0);
      }
    `
  });
  for(const s of [-1,1]) {
    const bulge=oval(shell,paintMat,s*.735,.768,-1.43,.205,.135,.77);
    bulge.rotation.x=-.12;
    line(shell,carbonMat,[[s*.97,.31,-.92],[s*.96,.27,-.32],[s*1.00,.31,.60],[s*.99,.51,.86]],.048);
    const scoop=oval(shell,carbonMat,s*.944,.57,.53,.065,.132,.38);
    scoop.rotation.x=-.28;
    line(shell,paintMat,[[s*.95,.52,.06],[s*.995,.66,.48],[s*1.027,.79,.80]],.028);
    for(const axle of [-1.36,1.32]){
      const liner=mesh(shell,new THREE.CylinderGeometry(.393,.393,.12,40),black,s*.825,.35,axle);
      liner.rotation.z=Math.PI/2;
    }
    const hl=oval(shell,black,s*.719,.673,-2.03,.18,.052,.25);
    hl.rotation.z=-s*.12;
    line(shell,headMat,[[s*.56,.678,-2.19],[s*.73,.704,-2.09],[s*.855,.728,-1.89]],.016);
    for(const dz of [0,.064]){
      line(shell,tailMat,[[s*.28,.69+dz,2.285],[s*.56,.692+dz,2.29],[s*.79,.714+dz,2.285],[s*.85,.744+dz,2.27]],.014);
    }
    for(let i=0;i<5;i++){
      const z=1.13+i*.132;
      line(shell,manifolds,[[s*.06,1.018,z],[s*.19,1.095,z],[s*.32,1.075,z+.04],[s*.41,.99,z+.08]],.038,10);
    }
    line(shell,chrome,[[s*.24,1.109,1.13],[s*.24,1.108,1.44],[s*.23,1.08,1.72]],.018);
    for(const dx of [-.079,.079]){
      const x=s*.60+dx;
      const tip=mesh(shell,new THREE.CylinderGeometry(.069,.06,.17,24,1,true),chrome,x,.42,2.29);
      tip.rotation.x=Math.PI/2;
      mesh(shell,new THREE.TorusGeometry(.062,.009,8,24),chrome,x,.42,2.376);
      mesh(shell,new THREE.CircleGeometry(.058,24),black,x,.42,2.338);
      const jet = mesh(bodyPivot,jetBox,jetMat,x,.42,2.366);
      jet.scale.set(.042,.042,.16);
      jet.visible = false;
      jets.push(jet);
    }
    // A-pillars, header and mirror stem share endpoints.
    line(shell,carbonMat,[[s*.84,.84,-1.12],[s*.775,1.13,-.77],[s*.666,1.472,-.36]],.039);
    line(shell,paintMat,[[s*.66,1.46,-.36],[s*.67,1.47,.36],[s*.70,1.36,.70],[s*.80,.985,1.60]],.046);
    line(shell,carbonMat,[[s*.79,.91,-.76],[s*.94,.947,-.81],[s*1.047,.995,-.82]],.023);
    oval(shell,paintMat,s*1.065,1.016,-.83,.151,.072,.142);
    const mg=mesh(shell,mirrorGlass,mirror,s*1.072,1.018,-.72);
    mg.rotation.y=-s*.20;
  }
  for(const x of [-.74,-.39,0,.39,.74]){
    const fin=mesh(shell,roundedPanel(.021,.17,.34,.009),carbonMat,x,.323,2.14);
    fin.rotation.x=.22;
  }
  mesh(shell,new THREE.PlaneGeometry(.38,.095),new THREE.MeshStandardMaterial({
    map:enamelPlate('AMALFI GT',false),roughness:.43}),0,.553,2.298);
  for(let i=0;i<6;i++) mesh(shell,roundedPanel(1.67,.008,.018,.003),black,0,.593+i*.027,2.279);

  const roof=mesh(shell,coachwork([[-.385,.645,1.444,1.505],[-.22,.68,1.465,1.545],
    [.26,.68,1.467,1.56],[.53,.61,1.418,1.514],[.78,.53,1.32,1.415]]),paintMat);
  roof.castShadow=true;
  const glassSheet=(rows,mat)=>{
    const p=[],uv=[],idx=[];
    rows.forEach(([z,y,w],i)=>{
      for(let j=0;j<=12;j++){
        const x=j/6-1;
        p.push(w*x,y+.023*(1-x*x),z-.034*(1-x*x)); uv.push(j/12,i/(rows.length-1));
        if(i && j){const a=i*13+j;idx.push(a-14,a-13,a,a-14,a,a-1);}
      }
    });
    return mesh(shell,surface(p,uv,idx),mat);
  };
  const windshield=glassSheet([[-1.12,.84,.83],[-.78,1.14,.757],[-.36,1.453,.666]],glass.clone());
  const strip=glass.clone();
  strip.color.set('#244556'); strip.opacity=.37;
  glassSheet([[-.46,1.367,.693],[-.36,1.452,.666]],strip).position.z=.006;
  line(shell,leather,[[-.67,1.469,-.36],[-.34,1.495,-.388],[0,1.504,-.395],[.34,1.495,-.388],[.67,1.469,-.36]],.036);
  glassSheet([[.65,1.405,.57],[1.17,1.223,.57],[1.87,1.055,.56]],glass);
  for(let i=0;i<5;i++){
    const z=1.07+i*.157;
    const y=1.263-(z-1.07)*.273;
    line(shell,carbonMat,[[-.57,y-.014,z],[0,y+.016,z],[.57,y-.014,z]],.014);
  }
  // Slim flush side glazing and a pin-bright waist moulding.
  for(const s of [-1,1]){
    const p=[s*.828,.86,-1.025, s*.664,1.434,-.344, s*.657,1.432,.395, s*.758,1.01,1.10, s*.834,.861,.90];
    mesh(shell,surface(p,[0,0,.26,1,.65,1,1,.35,1,0],[0,1,2,0,2,3,0,3,4]),glass);
    line(shell,satin,[[s*.835,.86,-1.03],[s*.85,.848,-.15],[s*.836,.865,.90],[s*.758,1.01,1.10]],.008);
  }

  const headlightSpot = new THREE.SpotLight('#fff1d4',0,95,.43,.65,1.35);
  headlightSpot.position.set(0,.71,-2.24);
  headlightSpot.target.position.set(0,.18,-32);
  bodyPivot.add(headlightSpot,headlightSpot.target);
  // A downward-facing cone only illuminates the pavement behind the diffuser.
  const brakeLight = new THREE.SpotLight('#ff271e',0,4,.85,.85,2);
  brakeLight.position.set(0,.45,2.9);
  brakeLight.target.position.set(0,0,3.55);
  bodyPivot.add(brakeLight,brakeLight.target);
  const diffuserLight = new THREE.PointLight('#80dfff',0,1.55,2);
  diffuserLight.position.set(0,.40,2.49);
  bodyPivot.add(diffuserLight);

  const cockpitCluster = createCockpitCluster();
  cockpitCluster.update(state, 0);
  const cockpitGroup = new THREE.Group();
  bodyPivot.add(cockpitGroup);
  const driverX=-.355;
  const lining=mesh(cockpitGroup,coachwork([[-.375,.642,1.429,1.455],[-.21,.66,1.452,1.48],
    [.27,.663,1.451,1.49],[.54,.59,1.401,1.45]]),leather);
  lining.receiveShadow=true;
  for(const s of [-1,1]){
    const seat=oval(cockpitGroup,leather,s*.377,.977,.656,.283,.325,.095);
    seat.rotation.x=.17;
    oval(cockpitGroup,leather,s*.377,1.262,.683,.115,.115,.077);
    line(cockpitGroup,leather,[[s*.806,.831,-.85],[s*.842,.852,-.38],[s*.852,.874,.24],[s*.798,.895,.71]],.037);
    line(cockpitGroup,satin,[[s*.817,.806,-.65],[s*.838,.824,-.30],[s*.848,.834,.11]],.008);
  }
  oval(cockpitGroup,leather,0,.809,-.78,.84,.12,.32);
  oval(cockpitGroup,carbonMat,.34,.813,-.505,.37,.075,.095);
  for(const x of [.18,.47]){
    mesh(cockpitGroup,roundedPanel(.206,.074,.027,.02),satin,x,.835,-.437);
    mesh(cockpitGroup,roundedPanel(.196,.063,.029,.017),black,x,.835,-.427);
    for(const dy of [-.015,0,.015])
      mesh(cockpitGroup,roundedPanel(.18,.004,.009,.002),satin,x,.835+dy,-.409);
  }
  const screenMat = new THREE.MeshBasicMaterial({map:cockpitCluster.texture,toneMapped:false,
    fog:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1});
  const pod=new THREE.Group();
  pod.position.set(driverX,.948,-.535);
  pod.rotation.x=-.23;
  cockpitGroup.add(pod);
  mesh(pod,roundedPanel(.403,.159,.024,.026),satin,0,0,-.013);
  mesh(pod,roundedPanel(.392,.149,.01,.02),black,0,0,.006);
  mesh(pod,new THREE.PlaneGeometry(.376,.141),screenMat,0,0,.026);
  line(pod,leather,[[-.218,-.044,-.009],[-.209,.057,-.014],[-.17,.094,-.021],
    [0,.105,-.027],[.17,.094,-.021],[.209,.057,-.014],[.218,-.044,-.009]],.015);
  // Stitched seam follows the passenger-side dash brow toward the door.
  line(cockpitGroup,leather,[[-.106,.905,-.59],[.22,.917,-.61],[.52,.896,-.63],[.79,.851,-.74]],.013);
  const console=oval(cockpitGroup,carbonMat,.05,.79,-.08,.145,.076,.42);
  console.rotation.x=-.12;
  line(cockpitGroup,black,[[.075,1.492,-.39],[.075,1.44,-.43],[.06,1.379,-.48]],.012);
  const rearMirror=mesh(cockpitGroup,roundedPanel(.273,.077,.034,.033),black,.06,1.358,-.482);
  rearMirror.rotation.y=-.12;
  const rearGlass=mesh(cockpitGroup,roundedPanel(.253,.061,.008,.026),mirror,.057,1.358,-.458);
  rearGlass.rotation.y=-.12;

  const steeringPivot=new THREE.Group();
  steeringPivot.position.set(driverX,.946,-.135);
  steeringPivot.rotation.x=-.18;
  cockpitGroup.add(steeringPivot);
  const outline=[[-.125,-.144,0],[-.182,-.104,0],[-.202,-.022,.008],[-.198,.067,.012],
    [-.155,.146,.002],[-.083,.193,0],[0,.207,0],[.083,.193,0],[.155,.146,.002],
    [.198,.067,.012],[.202,-.022,.008],[.182,-.104,0],[.125,-.144,0],[0,-.153,0]];
  mesh(steeringPivot,tube(outline,.018,80,true),grip);
  line(steeringPivot,manifolds,[[-.009,.206,.001],[0,.207,.001],[.009,.206,.001]],.019,8);
  const shiftLeds=[];
  for(let i=0;i<10;i++){
    const x=(i-4.5)*.0145;
    const y=.207-x*x*1.65;
    const mat=new THREE.MeshBasicMaterial({color:'#363534'});
    oval(steeringPivot,mat,x,y,.017,.0054,.0038,.003);
    shiftLeds.push(mat);
  }
  for(const s of [-1,1]){
    line(steeringPivot,satin,[[s*.026,-.039,.02],[s*.118,-.056,.017],[s*.185,-.028,.002]],.014);
    line(steeringPivot,satin,[[s*.012,-.045,.013],[s*.043,-.104,.006],[s*.08,-.146,0]],.01);
    line(cockpitGroup,satin,[[driverX+s*.16,.923,-.184],[driverX+s*.176,.974,-.196],
      [driverX+s*.162,1.035,-.214]],.016);
  }
  oval(steeringPivot,leather,0,-.021,.018,.071,.052,.031);
  const shield=new THREE.Shape();
  shield.moveTo(-.019,.02);shield.lineTo(.019,.02);shield.quadraticCurveTo(.019,-.008,0,-.027);
  shield.quadraticCurveTo(-.019,-.008,-.019,.02);
  mesh(steeringPivot,new THREE.ShapeGeometry(shield),standard('#dda641',.27,.64),0,-.016,.05);
  mesh(steeringPivot,new THREE.PlaneGeometry(.024,.012),new THREE.MeshBasicMaterial({
    map:enamelPlate('GT')}),0,-.012,.051);

  const wheels=[];
  const rotorMat=new THREE.MeshStandardMaterial({color:'#717881',roughness:.37,metalness:.85,
    emissive:'#ff4610',emissiveIntensity:0});
  // Cut the drill pattern through the rotor so the black well is visible between the spokes.
  const disc = new THREE.Shape();
  for(let i=0;i<64;i++){
    const a=i*Math.PI/32, x=.211*Math.cos(a), y=.211*Math.sin(a);
    if(i===0) disc.moveTo(x,y); else disc.lineTo(x,y);
  }
  disc.closePath();
  for(let j=0;j<12;j++) for(let k=0;k<3;k++){
    const a=j*Math.PI/6+k*.107, r=.142+k*.026;
    const hole=new THREE.Path();
    // Rotate each drill polygon so the cap triangulator cannot bridge collinear rims.
    const rimAngle=.113*j+.071*k;
    for(let n=0;n<12;n++){
      const t=rimAngle-n*Math.PI/6;
      const x=Math.cos(a)*r+.0068*Math.cos(t), y=Math.sin(a)*r+.0068*Math.sin(t);
      if(n===0) hole.moveTo(x,y); else hole.lineTo(x,y);
    }
    hole.closePath();
    disc.holes.push(hole);
  }
  const rotorGeo=new THREE.ExtrudeGeometry(disc,{depth:.012,bevelEnabled:false,curveSegments:5});
  for(const side of [-1,1]) for(const front of [true,false]){
    const radius = front ? 0.35 : 0.365;
    const hub=new THREE.Group(), spin=new THREE.Group();
    hub.position.set(side * (front ? 0.932 : 0.964), radius, front ? -1.36 : 1.32);
    root.add(hub);hub.add(spin);
    const profile=[[.236,-.114],[.281,-.133],[radius-.032,-.137],[radius,-.097],[radius,.095],
      [radius-.019,.125],[.278,.14],[.237,.119],[.232,.08],[.232,-.114],[.236,-.114]];
    const rubber=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),48);
    rubber.rotateZ(-side*Math.PI/2);
    mesh(spin,rubber,tireMat);
    const ring=(r,t,x,mat)=>{
      const part=mesh(spin,new THREE.TorusGeometry(r,t,8,40),mat,side*x,0,0);
      part.rotation.y=side*Math.PI/2;
    };
    ring(.238,.015,.122,chrome);
    const rotor=mesh(spin,rotorGeo,rotorMat,side*.072,0,0);
    rotor.rotation.y=side*Math.PI/2;
    for(let j=0;j<10;j++){
      const a=j*Math.PI/5;
      const polar=(r,a,x)=>[side*x,Math.cos(a)*r,Math.sin(a)*r];
      line(spin,satin,[polar(.045,a,.114),polar(.155,a+.09,.096),polar(.235,a+.16,.118)],.011,9);
      line(spin,chrome,[polar(.148,a+.083,.095),polar(.184,a-.015,.103),polar(.233,a-.082,.122)],.007,8);
    }
    oval(spin,satin,side*.112,0,0,.029,.055,.055);
    oval(hub,manifolds,side*.094,.014,.168,.026,.084,.049);
    batchParts(spin);
    wheels.push({steerGroup:hub,spinGroup:spin,front,radius});
  }
  batchParts(shell);
  batchParts(cockpitGroup);
  batchParts(steeringPivot);
  bodyPivot.traverse(part=>{ if(part.isMesh && !part.material.transparent) part.receiveShadow=true; });
  let cockpitActive=true;
  const skid = createSkidRibbons(scene,track);

  const SMOKE_COUNT = 32;
  const smokeMap=canvasMap(64,64,(ctx,w,h)=>{
    const g=ctx.createRadialGradient(w/2,h/2,1,w/2,h/2,w/2);
    g.addColorStop(0,'rgba(215,214,209,.53)');
    g.addColorStop(.47,'rgba(210,210,207,.29)');
    g.addColorStop(1,'rgba(209,211,211,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  });
  const smokeMat=new THREE.SpriteMaterial({map:smokeMap,transparent:true,opacity:.35,depthWrite:false});
  const smokeParticles = [];
  for (let i = 0; i < SMOKE_COUNT; i++) {
    const m = new THREE.Sprite(smokeMat.clone());
    m.visible = false;
    scene.add(m);
    smokeParticles.push({
      mesh: m,
      vel: new THREE.Vector3(),
      age: 1,
      life: 0.65
    });
  }
  let smokeCursor = 0;
  let smokeTimer = 0;

  function spawnSmoke(worldPos, driftIntensity) {
    const p = smokeParticles[smokeCursor];
    smokeCursor = (smokeCursor + 1) % SMOKE_COUNT;
    p.mesh.visible = true;
    p.mesh.position.copy(worldPos);
    p.mesh.scale.setScalar(0.55 + Math.random() * 0.35);
    p.mesh.material.opacity = Math.min(0.42, 0.18 + driftIntensity * 0.25);
    p.vel.set((Math.random() - 0.5) * 1.8, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 1.8);
    p.age = 0;
    p.life = 0.55 + Math.random() * 0.35;
  }

  function setPaint(paintKey) {
    const p = PAINT_PRESETS[paintKey] || PAINT_PRESETS.rosso;
    paintMat.color.set(p.color);
    paintMat.metalness = p.metalness;
    paintMat.roughness = p.roughness;
    paintMat.clearcoat = p.clearcoat;
  }

  function setCockpitVisibility(isCockpit) {
    cockpitActive=isCockpit;
    windshield.material.opacity=isCockpit ? .032 : .38;
  }

  function updateVisuals(state, dt, nowSec, curvature) {
    // Suspension weight transfer: nose dips on braking, squats under hard throttle, rolls cleanly into corners
    const targetPitch = (state.throttle * 0.022 + (state.boosting ? 0.015 : 0)) - state.brake * 0.036;
    const targetRoll = -state.steerSmooth * (0.025 + Math.min(1, state.speedMs / 55) * 0.052) - state.driftAngle * 0.08;
    bodyPivot.rotation.x += (targetPitch - bodyPivot.rotation.x) * Math.min(1, dt * 10);
    bodyPivot.rotation.z += (targetRoll - bodyPivot.rotation.z) * Math.min(1, dt * 10);
    bodyPivot.position.y = Math.sin(nowSec * (14 + state.speedMs * 0.35)) * Math.min(0.014, state.speedMs * 0.0003);

    // Steering wheel & front wheel visual angles
    steeringPivot.rotation.z = -state.steerSmooth * 0.39;
    for (const w of wheels) {
      if (w.front) {
        w.steerGroup.rotation.y = -state.steerSmooth * 0.42;
      }
      w.spinGroup.rotation.x -= (state.speedMs / w.radius) * dt;
    }

    // Glowing red-orange brake rotors & vivid brake lights
    const braking = state.brake > 0.15;
    tailMat.emissiveIntensity = braking ? 3.2 : 0.94;
    const ambientDark = Math.max(state.tunnelFactor,
      state.mood === 'twilight' ? .85 : state.mood === 'sunset' ? .25 : 0);
    brakeLight.intensity = state.brake * (.09 + 1.1 * ambientDark);
    const targetRotorGlow = state.brake > 0.6 && state.speedMs > 18 ? 1.9 : 0;
    rotorMat.emissiveIntensity += (targetRotorGlow - rotorMat.emissiveIntensity) * Math.min(1, dt * 6);

    // Headlight SpotLight automatically shines brightly inside rock tunnels & at twilight!
    const hlStrength = Math.max(state.tunnelFactor, state.headlightsAuto ? 0.85 : 0.0);
    headlightSpot.intensity = hlStrength * 65;

    // Exhaust shift-pop / boost flames
    jetMat.uniforms.uBoost.value = state.boosting ? 1 : 0;
    jetMat.uniforms.uTime.value = nowSec % 256;
    jetMat.uniforms.uPower.value = state.boosting ? 1.65 : 1.6 * state.shiftFlash;
    for (let i=0; i<jets.length; i++) {
      const pulse = .5 + .5*Math.sin(nowSec*93 + i*2.3);
      jets[i].visible = state.boosting || state.shiftFlash > 0;
      jets[i].scale.z = state.boosting ? .34 + .08*pulse : .16 + .06*pulse;
    }
    diffuserLight.intensity = state.boosting ? .26 + .32*ambientDark : 0;

    // Update live dashboard instrument cluster CanvasTexture
    if (cockpitActive) {
      cockpitCluster.update(state, nowSec);
      for(let i=0;i<shiftLeds.length;i++)
        shiftLeds[i].color.set(state.rpm > 4200+i*312 ? (i<5?'#5eff8c':i<8?'#ffd14a':'#ff3431') : '#292b29');
    }
    const lateralAcceleration=Math.abs(curvature)*state.speedMs*state.speedMs;
    skid.update(root,state,Math.abs(state.driftAngle)>.087 || lateralAcceleration>9.2 || Math.abs(state.steerSmooth)>.62);

    // Drift / hard-cornering rear tire smoke
    const driftMag = Math.abs(state.driftAngle);
    smokeTimer += dt;
    if (driftMag > 0.08 && state.speedMs > 16 && smokeTimer > 0.032) {
      smokeTimer = 0;
      const rearL = new THREE.Vector3(-0.92, 0.14, 1.42).applyMatrix4(root.matrixWorld);
      const rearR = new THREE.Vector3(0.92, 0.14, 1.42).applyMatrix4(root.matrixWorld);
      spawnSmoke(rearL, driftMag * 4);
      spawnSmoke(rearR, driftMag * 4);
    }

    for (let i = 0; i < SMOKE_COUNT; i++) {
      const p = smokeParticles[i];
      if (!p.mesh.visible) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.mesh.visible = false;
        continue;
      }
      const prog = p.age / p.life;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(0.65 + prog * 2.1);
      p.mesh.material.opacity = (1 - prog) * 0.32;
    }
  }

  return {
    root,
    clearSkids: skid.clear,
    bodyPivot,
    setPaint,
    setCockpitVisibility,
    updateVisuals
  };
}
