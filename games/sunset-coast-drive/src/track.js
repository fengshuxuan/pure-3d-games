import * as THREE from 'three';
import {
  canvasMap, enamelPlate, createAsphaltTextures,
  createCliffRockTexture, createVillaTextures,
  createStoneMasonryTexture
} from './textures.js';

import { mesh, surface, tube } from './geometry.js';

const ARCH_H = 8.4;
const VAULT_RADIUS = 12.8;
const SPRING = 3.8;
const box = new THREE.BoxGeometry(1,1,1);
const whiteStone = new THREE.MeshStandardMaterial({color:'#c6b8a2',roughness:.8});
const courseStone = new THREE.MeshStandardMaterial({color:'#a0917e',roughness:.87});
const shadowStone = new THREE.MeshStandardMaterial({color:'#746659',roughness:.92});

function vaultPoint(theta, thickness=0) {
  return [Math.cos(theta)*(VAULT_RADIUS+thickness),SPRING+Math.sin(theta)*(ARCH_H-SPRING+thickness)];
}

function archBlock(from,to,thickness,depth) {
  const shape=new THREE.Shape();
  const steps=Math.max(4,Math.ceil((to-from)*16));
  for(let i=0;i<=steps;i++){
    const [x,y]=vaultPoint(from+(to-from)*i/steps);
    if(i===0) shape.moveTo(x,y); else shape.lineTo(x,y);
  }
  for(let i=steps;i>=0;i--) shape.lineTo(...vaultPoint(from+(to-from)*i/steps,thickness));
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelThickness:.045,
    bevelSize:.045,bevelSegments:2}).translate(0,0,-depth/2);
}

export const ROAD_WIDTH = 17.0;
export const ROAD_HALF = ROAD_WIDTH * 0.5;
export const LANE_CENTERS = {
  oncomingOuter: -5.4,
  oncomingInner: -2.1,
  forwardInner: 2.1,
  forwardOuter: 5.4
};

// Normalized loop segments [startU, endU] for major coastal landmarks
export const TUNNELS = [
  { name: '圣马可岩壁隧道', startU: 0.165, endU: 0.245, gallery: false },
  { name: '阿马尔菲拱窗长廊', startU: 0.715, endU: 0.795, gallery: true }
];

export const BRIDGE = {
  name: '翡翠海湾高架拱桥',
  startU: 0.455,
  endU: 0.555
};

export const ZONES = [
  { endU: 0.165, name: '黄金海岬 · 南向海岸道' },
  { endU: 0.245, name: '圣马可岩壁隧道 · 声浪回响' },
  { endU: 0.455, name: '悬崖白墙小镇 · 托斯卡纳湾' },
  { endU: 0.555, name: '翡翠海湾高架拱桥' },
  { endU: 0.715, name: '柏树崖壁高速连续弯' },
  { endU: 0.795, name: '阿马尔菲拱窗长廊 · 夕阳光柱' },
  { endU: 1.001, name: '灯塔落日大直道' }
];

export const CHECKPOINT_US = [0.0, 0.255, 0.505, 0.805];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function seededRand(seed) {
  const x = Math.sin(seed * 91.3458) * 47453.5453;
  return x - Math.floor(x);
}

/**
 * Builds the ~2.95 km closed-loop Mediterranean / Big Sur coastal cliff highway,
 * including road ribbon, arched rock tunnels (one full vault, one sunlit coastal gallery!),
 * soaring cove viaduct bridge, terraced limestone cliffs, cliffside villas,
 * instanced Italian cypress & palms, coastal lighthouse, sailboats, and checkpoint arches.
 */
export function buildCoastalTrack(scene) {
  // 1. Construct smooth organic coastal peninsula loop (counter-clockwise => +right faces open ocean!)
  const ctrlPts = [];
  const N = 40;
  for (let i = 0; i < N; i++) {
    const u = i / N;
    const theta = u * Math.PI * 2;
    // Organic scalloped bays & rocky headlands with zero self-intersection
    const r =
      460 +
      58 * Math.sin(theta * 2.0 + 0.3) +
      36 * Math.cos(theta * 3.0 - 0.7) +
      24 * Math.sin(theta * 5.0 + 1.1) -
      18 * Math.cos(theta * 4.0);

    // Smooth elevation profile: higher along cliffs & bridge, sweeping lower near coastal bay
    let y =
      18.5 +
      8.5 * Math.sin(theta * 2.0 - 0.5) +
      5.5 * Math.cos(theta * 3.0 + 0.9) +
      3.0 * Math.sin(theta * 5.0);

    // Elevate slightly across the grand cove viaduct bridge for epic sea views
    const bridgeLift = smoothstep(0.42, 0.48, u) * (1 - smoothstep(0.53, 0.59, u));
    y += bridgeLift * 9.5;
    y = Math.max(10.5, y);

    ctrlPts.push(new THREE.Vector3(Math.cos(theta) * r, y, -Math.sin(theta) * r));
  }

  const curve = new THREE.CatmullRomCurve3(ctrlPts, true, 'centripetal', 0.5);
  curve.arcLengthDivisions = 2400;
  const totalLength = curve.getLength();

  // Precompute dense uniform arc-length lookup table for fast, jitter-free sampling
  const LUT_COUNT = 720;
  const lut = [];
  const worldUp = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < LUT_COUNT; i++) {
    const u = i / LUT_COUNT;
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
    lut.push({ u, s: u * totalLength, pos, tangent, right, up, curvature: 0 });
  }

  // Compute curvature for gentle corner banking & AI speed control
  for (let i = 0; i < LUT_COUNT; i++) {
    const prev = lut[(i - 2 + LUT_COUNT) % LUT_COUNT];
    const next = lut[(i + 2) % LUT_COUNT];
    const dTan = next.tangent.clone().sub(prev.tangent);
    const signedTurn = dTan.dot(lut[i].right);
    lut[i].curvature = signedTurn / (4 * (totalLength / LUT_COUNT));
    const bank = THREE.MathUtils.clamp(lut[i].curvature * 7.5,-.057,.057);
    lut[i].right.applyAxisAngle(lut[i].tangent,bank);
    lut[i].up.crossVectors(lut[i].right,lut[i].tangent).normalize();
  }

  function getTunnelInfo(u) {
    let tunnelFactor = 0;
    let activeTunnel = null;
    for (const t of TUNNELS) {
      if (u >= t.startU && u <= t.endU) {
        const edgeIn = smoothstep(t.startU, t.startU + 0.008, u);
        const edgeOut = 1 - smoothstep(t.endU - 0.008, t.endU, u);
        tunnelFactor = Math.max(tunnelFactor, edgeIn * edgeOut);
        activeTunnel = t;
      }
    }
    return { inTunnel: tunnelFactor > 0.15, tunnelFactor, tunnel: activeTunnel };
  }

  function isOnBridge(u) {
    return u >= BRIDGE.startU && u <= BRIDGE.endU;
  }

  function getZoneName(u) {
    const nu = ((u % 1) + 1) % 1;
    for (const z of ZONES) {
      if (nu <= z.endU) return z.name;
    }
    return ZONES[0].name;
  }

  function sampleAtS(sInput) {
    const s = ((sInput % totalLength) + totalLength) % totalLength;
    const u = s / totalLength;
    const fIdx = u * LUT_COUNT;
    const i0 = Math.floor(fIdx) % LUT_COUNT;
    const i1 = (i0 + 1) % LUT_COUNT;
    const alpha = fIdx - Math.floor(fIdx);

    const a = lut[i0];
    const b = lut[i1];

    const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, alpha);
    const tangent = new THREE.Vector3().lerpVectors(a.tangent, b.tangent, alpha).normalize();
    const right = new THREE.Vector3().lerpVectors(a.right,b.right,alpha);
    const up = new THREE.Vector3().crossVectors(right,tangent).normalize();
    right.crossVectors(tangent,up).normalize();
    const curvature = a.curvature + (b.curvature - a.curvature) * alpha;
    const tInfo = getTunnelInfo(u);

    return {
      s,
      u,
      pos,
      tangent,
      right,
      up,
      curvature,
      inTunnel: tInfo.inTunnel,
      tunnelFactor: tInfo.tunnelFactor,
      tunnel: tInfo.tunnel,
      onBridge: isOnBridge(u),
      zoneName: getZoneName(u)
    };
  }

  const group = new THREE.Group();
  scene.add(group);

  const frameMatrix=new THREE.Matrix4();
  const back=new THREE.Vector3();
  function point(st,lat,h) {
    return st.pos.clone().addScaledVector(st.right,lat).addScaledVector(st.up,h);
  }
  function frame(st) {
    return new THREE.Quaternion().setFromRotationMatrix(frameMatrix.makeBasis(st.right,st.up,back.copy(st.tangent).negate()));
  }
  // One instanced draw per repeated geometry/finish in each spatial sector.
  const batches=new Map();
  const leafMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.97});
  function placeInstance(geo,finish,st,position,q,scale) {
    const mat=finish.isColor ? leafMaterial : finish;
    const key=[geo.uuid,mat.uuid,Math.floor(st.u*10)].join('/');
    if(!batches.has(key)) batches.set(key,{geo,mat,matrices:[],colors:[]});
    const batch=batches.get(key);
    batch.matrices.push(new THREE.Matrix4().compose(position,q,new THREE.Vector3(...scale)));
    if(finish.isColor) batch.colors.push(finish);
  }
  function instance(geo,mat,st,lat,h,scale=[1,1,1],angle=0,z=0,level=false) {
    const position=point(st,lat,h).addScaledVector(st.tangent,-z);
    const q=frame(st);
    if(level) q.setFromAxisAngle(worldUp,Math.atan2(-st.tangent.x,-st.tangent.z));
    if(angle) q.multiply(new THREE.Quaternion().setFromAxisAngle(worldUp,angle));
    placeInstance(geo,mat,st,position,q,scale);
  }

  // Sweep a cross section over the road's actual horizontal, vertical and banking curves.
  function ribbon(start,end,steps,profile,material,scaleU=1,scaleV=1) {
    const pos=[],uv=[],idx=[];
    for(let i=0;i<=steps;i++){
      const s=THREE.MathUtils.lerp(start,end,i/steps);
      const st=sampleAtS(s);
      const row=profile(st,i);
      let across=0;
      for(let j=0;j<row.length;j++){
        const [x,y]=row[j];
        const p=point(st,x,y);
        pos.push(p.x,p.y,p.z);
        if(j) across+=Math.hypot(x-row[j-1][0],y-row[j-1][1]);
        if(material===cliffMat) uv.push(s*scaleU,(p.y+.21*across)*scaleV);
        else uv.push(across*scaleU,(s-start)*scaleV);
        if(i && j){
          const a=i*row.length+j;
          idx.push(a-row.length-1,a-row.length,a-1,a-row.length,a,a-1);
        }
      }
    }
    if(profile===groundProfile) {
      for(let i=0;i<idx.length;i+=3) [idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
    }
    const geometry=surface(pos,uv,idx);
    if(material===cliffMat) colorLimestone(geometry);
    const m=mesh(group,geometry,material);
    m.receiveShadow=true;
    return m;
  }

  // Materials
  const asphaltTex = createAsphaltTextures();
  asphaltTex.map.repeat.set(1, Math.round(totalLength / 15));
  asphaltTex.roughnessMap.repeat.set(1, Math.round(totalLength / 15));

  asphaltTex.bumpMap.repeat.copy(asphaltTex.map.repeat);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex.map,
    roughnessMap: asphaltTex.roughnessMap,
    bumpMap: asphaltTex.bumpMap, bumpScale:.012,
    vertexColors: true, roughness: 0.88,
    metalness: 0.02, envMapIntensity: 0.32
  });

  const cliffTex = createCliffRockTexture();
  cliffTex.repeat.set(1,1);
  const cliffMat = new THREE.MeshStandardMaterial({
    map: cliffTex,
    roughness: 0.94, side: THREE.DoubleSide, vertexColors:true,
    bumpMap: cliffTex, bumpScale:.22,
    metalness: 0.02
  });

  const masonryTex = createStoneMasonryTexture();
  masonryTex.repeat.set(1, 1);
  const masonryMat = new THREE.MeshStandardMaterial({
    map: masonryTex,
    side:THREE.DoubleSide, bumpMap:masonryTex, bumpScale:.047,
    roughness: 0.88,
    metalness: 0.05
  });

  const parapetMat = new THREE.MeshStandardMaterial({
    color: '#d4c9b8',
    roughness: 0.85,
    metalness: 0.04
  });

  const guardrailMetalMat = new THREE.MeshStandardMaterial({
    color: '#b8bec6',
    roughness: 0.42,
    metalness: 0.72
  });

  // 2. Build Continuous Road Surface Ribbon + Raised Stone Curbs + Seaside Parapet
  {
    const segs = LUT_COUNT;
    const roadPos = [];
    const roadNorm = [];
    const roadColor = [];
    const roadUV = [];
    const roadIdx = [];

    const curbPos = [];
    const curbIdx = [];

    const underDeckPos = [];
    const underDeckIdx = [];

    for (let i = 0; i <= segs; i++) {
      const st = lut[i % LUT_COUNT];
      const vCoord = i / segs;

      const leftEdge = st.pos.clone().addScaledVector(st.right, -ROAD_HALF);
      const rightEdge = st.pos.clone().addScaledVector(st.right, ROAD_HALF);

      roadPos.push(leftEdge.x, leftEdge.y, leftEdge.z, rightEdge.x, rightEdge.y, rightEdge.z);
      roadNorm.push(st.up.x, st.up.y, st.up.z, st.up.x, st.up.y, st.up.z);
      roadUV.push(0, vCoord, 1, vCoord);
      const info=getTunnelInfo(st.u);
      const shade=1-info.tunnelFactor*(info.tunnel?.gallery ? .52 : .79);
      roadColor.push(shade,shade,shade,shade,shade,shade);

      // Road slab underside skirt / seaside stone wall down toward ocean
      const rightDrop = rightEdge.clone().add(new THREE.Vector3(0, -1.05, 0));
      const leftDrop = leftEdge.clone().add(new THREE.Vector3(0, -1.05, 0));
      underDeckPos.push(
        rightEdge.x, rightEdge.y, rightEdge.z,
        rightDrop.x, rightDrop.y, rightDrop.z,
        leftEdge.x, leftEdge.y, leftEdge.z,
        leftDrop.x, leftDrop.y, leftDrop.z
      );
      // Low coastal concrete/stone parapet on seaside (+ROAD_HALF) & safety curb on inland (-ROAD_HALF)
      const pBaseR = st.pos.clone().addScaledVector(st.right, ROAD_HALF + 0.1);
      const pTopR = pBaseR.clone().add(new THREE.Vector3(0, 0.18, 0));
      const pOuterR = pTopR.clone().addScaledVector(st.right, 0.48);

      const pBaseL = st.pos.clone().addScaledVector(st.right, -ROAD_HALF - 0.1);
      const pTopL = pBaseL.clone().add(new THREE.Vector3(0, 0.23, 0));

      curbPos.push(
        pBaseR.x, pBaseR.y, pBaseR.z,
        pTopR.x, pTopR.y, pTopR.z,
        pOuterR.x, pOuterR.y, pOuterR.z,
        pBaseL.x, pBaseL.y, pBaseL.z,
        pTopL.x, pTopL.y, pTopL.z
      );
      if (i < segs) {
        const b = i * 2;
        roadIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);

        const ub = i * 4;
        underDeckIdx.push(ub, ub + 1, ub + 4, ub + 1, ub + 5, ub + 4);
        underDeckIdx.push(ub + 2, ub + 6, ub + 3, ub + 3, ub + 6, ub + 7);

        const cb = i * 5;
        // Seaside inner face & top cap
        curbIdx.push(cb, cb + 1, cb + 5, cb + 1, cb + 6, cb + 5);
        curbIdx.push(cb + 1, cb + 2, cb + 6, cb + 2, cb + 7, cb + 6);
        // Inland curb face
        curbIdx.push(cb + 3, cb + 8, cb + 4, cb + 4, cb + 8, cb + 9);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNorm, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUV, 2));
    roadGeo.setAttribute('color',new THREE.Float32BufferAttribute(roadColor,3));
    roadGeo.setIndex(roadIdx);
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    const underGeo = new THREE.BufferGeometry();
    underGeo.setAttribute('position', new THREE.Float32BufferAttribute(underDeckPos, 3));
    underGeo.setIndex(underDeckIdx);
    underGeo.computeVertexNormals();
    group.add(new THREE.Mesh(underGeo, courseStone));

    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
    curbGeo.setIndex(curbIdx);
    curbGeo.computeVertexNormals();
    const curbMesh = new THREE.Mesh(curbGeo, parapetMat);
    curbMesh.receiveShadow = true;
    group.add(curbMesh);
  }

  // A continuous overburden profile follows both portals, including one terrain cell of lead-in.
  // Every low rock vertex stays inland of the shoulder. Only the cap crosses the bore overhead.
  function rockNoise(x,z) {
    const ix=Math.floor(x), iz=Math.floor(z);
    const fx=smoothstep(0,1,x-ix), fz=smoothstep(0,1,z-iz);
    const hash=(i,j)=>seededRand(i*17.73+j*73.31);
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(ix,iz),hash(ix+1,iz),fx),
      THREE.MathUtils.lerp(hash(ix,iz+1),hash(ix+1,iz+1),fx),fz);
  }
  const ochre=new THREE.Color('#dfb784'), shale=new THREE.Color('#9c9789');
  const maquis=new THREE.Color('#516841'), grass=new THREE.Color('#99a364');
  const wet=new THREE.Color('#5b6058');
  function colorLimestone(geo, allowScrub=true) {
    const p=geo.attributes.position, normals=geo.attributes.normal, colors=[];
    const rock=new THREE.Color(), scrub=new THREE.Color();
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      const n=rockNoise(x*.12,z*.12), patch=rockNoise(x*.037+y*.021,z*.037);
      const slope=normals.getY(i);
      rock.copy(shale).lerp(ochre,.24+.73*patch);
      rock.multiplyScalar(.79+.29*n+.08*Math.sin(y*1.35+patch*3));
      scrub.copy(maquis).lerp(grass,smoothstep(.35,.8,patch)*(.55+.45*n));
      const growth=allowScrub ? smoothstep(.54,.70,slope+.09*(n-.5)) : 0;
      rock.lerp(scrub,growth).lerp(wet,1-smoothstep(2.2,5.5,y));
      colors.push(rock.r,rock.g,rock.b);
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  }
  const terrainRows=720;
  const runs=[0,2.4,4.2,6.6,9,13,16,19,24,31,42,52,69,92,118,151];
  const beds=[-2,1.3,5.9,8.7,9.1,10.8,16.3,18.2,18.65,20.5,29.3,30.2,42.9,52,70,60];
  function groundProfile(st){
    const u=st.u,a=u*2*Math.PI;
    const cove=smoothstep(.424,.457,u)*(1-smoothstep(.552,.583,u));
    const protectedBore=TUNNELS.some(t=>u>=t.startU-.009 && u<=t.endU+.009);
    const base=ROAD_HALF+(protectedBore?6.6:1.55)+115*cove;
    return runs.map((run,j)=>{
      const ridge=rockNoise(st.pos.x*.078+run*.014,st.pos.z*.078);
      const spur=rockNoise(st.pos.x*.019,st.pos.z*.019+run*.018);
      const detail=rockNoise(st.pos.x*.18-run*.06,st.pos.z*.18);
      const inland=run*(1-.46*cove)+Math.min(run*.09,1.5)*(ridge-.5);
      const relief=(ridge-.5)*Math.min(6,run*.67)+(spur-.5)*Math.min(26,run*.5)+
        (detail-.5)*Math.min(2.6,.32*run);
      return [-base-inland,beds[j]-32*cove+relief+Math.min(14,run*.105)*Math.sin(9*a+.019*run)];
    });
  }
  function groundHeight(st,lat){
    const rows=groundProfile(st);
    for(let j=1;j<rows.length;j++) if(lat>=rows[j][0]){
      const [x,y]=rows[j-1], [xx,yy]=rows[j];
      return THREE.MathUtils.lerp(y,yy,THREE.MathUtils.clamp((lat-x)/(xx-x),0,1));
    }
    return rows.at(-1)[1];
  }
  const hillside=ribbon(0,totalLength,terrainRows,groundProfile,cliffMat,.075,.105);
  // Query the actual triangles vertically. Banking and tight corners shift the rendered
  // surface away from a simple road-relative height profile.
  const groundCells=new Map(), cellSize=16;
  const terrain=hillside.geometry, faces=terrain.index.array, vertices=terrain.attributes.position;
  const cellKey=(x,z)=>x+','+z;
  for(let i=0;i<faces.length;i+=3){
    const ids=[faces[i],faces[i+1],faces[i+2]];
    const xs=ids.map(k=>vertices.getX(k)/cellSize), zs=ids.map(k=>vertices.getZ(k)/cellSize);
    for(let x=Math.floor(Math.min(...xs));x<=Math.floor(Math.max(...xs));x++){
      for(let z=Math.floor(Math.min(...zs));z<=Math.floor(Math.max(...zs));z++){
        const key=cellKey(x,z);
        if(!groundCells.has(key)) groundCells.set(key,[]);
        groundCells.get(key).push(i);
      }
    }
  }
  function terrainY(x,z) {
    const cell=groundCells.get(cellKey(Math.floor(x/cellSize),Math.floor(z/cellSize)));
    let height=-Infinity;
    if(cell) for(const face of cell){
      const a=faces[face],b=faces[face+1],c=faces[face+2];
      const ax=vertices.getX(a),az=vertices.getZ(a);
      const bx=vertices.getX(b)-ax,bz=vertices.getZ(b)-az;
      const cx=vertices.getX(c)-ax,cz=vertices.getZ(c)-az;
      const det=bx*cz-bz*cx;
      if(Math.abs(det)<.00001) continue;
      const u=((x-ax)*cz-(z-az)*cx)/det, v=(bx*(z-az)-bz*(x-ax))/det;
      if(u<-.00001 || v<-.00001 || u+v>1.00001) continue;
      height=Math.max(height,vertices.getY(a)*(1-u-v)+vertices.getY(b)*u+vertices.getY(c)*v);
    }
    return height;
  }
  const peakGeo=new THREE.IcosahedronGeometry(1,4).scale(293,143,289);
  const peakPos=peakGeo.attributes.position;
  for(let i=0;i<peakPos.count;i++){
    const x=peakPos.getX(i), z=peakPos.getZ(i);
    const rough=rockNoise(x*.024,z*.024)*19+rockNoise(x*.085,z*.085)*5;
    peakPos.setY(i,peakPos.getY(i)+rough-4);
  }
  peakGeo.computeVertexNormals();
  colorLimestone(peakGeo);
  mesh(group,peakGeo,cliffMat);

  // The rocky foreshore follows the road toe and recedes under the viaduct.
  const coastline=[];
  const spanCount=12;
  for(let i=0;i<=LUT_COUNT;i++){
    const st=lut[i%LUT_COUNT];
    const cove=smoothstep(.422,.459,st.u)*(1-smoothstep(.551,.589,st.u));
    const toe=ROAD_HALF+11+3*Math.sin(st.u*2*Math.PI*23)-137*cove;
    coastline.push(point(st,toe,-st.pos.y));
  }
  for(const [a,b] of [[0,BRIDGE.startU],[BRIDGE.endU,1]]){
    ribbon(a*totalLength,b*totalLength,Math.ceil((b-a)*LUT_COUNT),st=>{
      const toe=ROAD_HALF+11+3*Math.sin(st.u*2*Math.PI*23);
      const retreat=smoothstep(.422,.455,st.u)*(1-smoothstep(.555,.589,st.u));
      const bed=st.tunnel ? -1.55 : -.095;
      return [[-ROAD_HALF-1,-1.68],[ROAD_HALF+.62,bed],[ROAD_HALF+1.6,-1.5-retreat*22],
        [toe-2,-st.pos.y+1.3-retreat*19],[toe+2,-st.pos.y-3-retreat*19]];
    },cliffMat,.08,.08);
  }
  const lampMat=new THREE.MeshBasicMaterial({color:new THREE.Color(3.1,1.52,.47)});
  const amber=new THREE.MeshBasicMaterial({color:new THREE.Color(1.9,.46,.045),side:THREE.DoubleSide});
  const beamMap=canvasMap(128,256,(c,w,h)=>{
    const data=c.createImageData(w,h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const u=(x+.5)/w,v=(y+.5)/h;
      const side=Math.sin(Math.PI*u), end=Math.sin(Math.PI*v);
      const k=(y*w+x)*4;
      data.data.set([255,218,156,Math.round(160*side*side*Math.sqrt(end)*(.83+.17*Math.cos(u*47)))],k);
    }
    c.putImageData(data,0,0);
  });
  const shaftMat=new THREE.MeshBasicMaterial({map:beamMap,color:'#ffe3ae',side:THREE.DoubleSide,
    transparent:true,opacity:.22,blending:THREE.AdditiveBlending,depthWrite:false});
  const poolMap=canvasMap(128,128,(c,w,h)=>{
    const g=c.createRadialGradient(w/2,h/2,1,w/2,h/2,w/2);
    g.addColorStop(0,'rgba(255,201,129,.68)');g.addColorStop(.42,'rgba(250,168,75,.35)');
    g.addColorStop(1,'rgba(245,158,70,0)');c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  const poolMat=new THREE.MeshBasicMaterial({map:poolMap,transparent:true,opacity:.24,
    blending:THREE.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const poolGeo=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const ribGeo=archBlock(0,Math.PI,.28,.40);
  const voussoirs=Array.from({length:19},(_,i)=>archBlock(Math.PI*(i+.022)/19,
    Math.PI*(i+.978)/19,i===9?1.26:1.0,i===9?1.62:1.45));
  const stoneFinishes=[whiteStone,courseStone,whiteStone,shadowStone];
  const lamps=[];
  const vaultFinish=masonryMat.clone();
  vaultFinish.color.set('#948e86');
  const portalFace=new THREE.Shape();
  portalFace.moveTo(-14.35,-.55);
  portalFace.lineTo(-VAULT_RADIUS,-.55);
  for(let i=0;i<=64;i++) portalFace.lineTo(...vaultPoint(Math.PI*(1-i/64),.01));
  portalFace.lineTo(VAULT_RADIUS,-.55);
  portalFace.lineTo(14.35,-.55);
  portalFace.lineTo(14.35,ARCH_H+3.26);
  portalFace.lineTo(-14.35,ARCH_H+3.26);
  portalFace.closePath();
  const tympanum=new THREE.ExtrudeGeometry(portalFace,{depth:.8,bevelEnabled:false,curveSegments:18}).translate(0,0,-.4);
  const baySide=12.24;

  // Longitudinal stone spandrel. The underside is a real semicircle with through openings.
  function arcade(a,b,bays,inner,outer,top,spring,rise,material){
    const steps=22;
    return ribbon(a,b,bays*steps,(st,i)=>{
      const x=2*(i%steps)/steps-1;
      const width=.90;
      const arch=Math.abs(x)>=width ? spring : spring+rise*Math.sqrt(Math.max(0,1-(x/width)**2));
      return [[inner,top],[inner,arch],[outer,arch],[outer,top],[inner,top]];
    },material,.22,.20);
  }

  for(const tun of TUNNELS){
    const a=tun.startU*totalLength,b=tun.endU*totalLength;
    const bays=14;
    const shellRow=[[-VAULT_RADIUS,-.5]];
    const last=tun.gallery?25:32;
    for(let j=0;j<=last;j++) shellRow.push(vaultPoint(Math.PI-j*Math.PI/32));
    if(tun.gallery) shellRow.push([baySide+.35,6.45]);
    else shellRow.push([VAULT_RADIUS,-.5]);
    ribbon(a,b,72,()=>shellRow,vaultFinish,.20,.19).castShadow=true;
    for(const side of [-1,1]){
      ribbon(a,b,72,()=>[[side*ROAD_HALF,-.3],[side*ROAD_HALF,.155],
        [side*(VAULT_RADIUS+1.1),.155],[side*(VAULT_RADIUS+1.1),-2.6]],masonryMat,.16,.18);
    }
    const cornice=tun.gallery?baySide+.45:VAULT_RADIUS+.69;
    ribbon(a,b,72,()=>[[cornice, tun.gallery?6.63:-1.84],[cornice,ARCH_H+3.18],
      [cornice-.44,ARCH_H+3.23]],masonryMat,.16,.16).castShadow=true;
    // The fossil limestone cap bridges the opening at a guaranteed minimum height.
    ribbon(a,b,72,st=>{
      const ridge=1.28*Math.sin(st.u*249);
      const sea=tun.gallery?baySide+.50:VAULT_RADIUS+2.2;
      return [[-43,groundHeight(st,-43)-1],[-30,ARCH_H+12+ridge],[-15,ARCH_H+9+ridge],[-5,ARCH_H+5.9+ridge],
        [sea,ARCH_H+3.45+.40*ridge],[sea,ARCH_H+2.85],[-17,ARCH_H+2.85]];
    },cliffMat,.09,.078).castShadow=true;
    const plaque=new THREE.MeshStandardMaterial({map:enamelPlate(tun.gallery?'AMALFI':'SAN MARCO',true,'STRADA COSTIERA  ·  SS 163'),roughness:.42});
    for(const s of [a,b]){
      const st=sampleAtS(s);
      const entry=s===a, face=entry?1:-1;
      instance(tympanum,masonryMat,st,0,0);
      for(let j=0;j<19;j++) instance(voussoirs[j],stoneFinishes[j%4],st,0,0);
      for(const side of [-1,1]){
        instance(box,courseStone,st,side*(VAULT_RADIUS+.49),SPRING/2,[1.02,SPRING,1.46]);
        instance(box,whiteStone,st,side*(VAULT_RADIUS+.50),SPRING,[1.36,.40,1.68]);
      }
      instance(box,courseStone,st,0,ARCH_H+1.48,[5.8,1.35,1.58]);
      instance(new THREE.PlaneGeometry(5.25,1.13),plaque,st,0,ARCH_H+1.49,[1,1,1],entry?0:Math.PI,face*.81);
    }
    if(tun.gallery){
      arcade(a,b,bays,baySide-.45,baySide+.45,6.77,3.54,2.88,masonryMat);
      for(let k=0;k<=bays;k++){
        const st=sampleAtS(a+(b-a)*k/bays);
        instance(box,courseStone,st,baySide,1.87,[1.02,3.82,1.67]);
        instance(box,whiteStone,st,baySide,3.58,[1.32,.37,2.12]);
      }
      for(let k=0;k<bays;k++){
        const st=sampleAtS(a+(b-a)*(k+.5)/bays);
        const p=[];
        for(const [lat,h,z] of [[baySide,5.75,-1.8],[baySide,5.75,2.4],[-3,.09,7.3],[-3,.09,-.3]]){
          const v=point(st,lat,h).addScaledVector(st.tangent,z);p.push(v.x,v.y,v.z);
        }
        mesh(group,surface(p,[0,1,1,1,1,0,0,0],[0,1,2,0,2,3]),shaftMat);
        instance(poolGeo,poolMat,st,2,.034,[13,1,5],.42);
      }
    } else {
      for(let k=1;k<bays;k++){
        const st=sampleAtS(a+(b-a)*k/bays);
        instance(ribGeo,shadowStone,st,0,-.12);
        for(const side of [-1,1]) instance(box,shadowStone,st,side*VAULT_RADIUS,1.86,[.40,3.9,.42]);
        const lat=k%2?-1.8:1.8;
        instance(box,shadowStone,st,lat,ARCH_H-.25,[1.52,.21,.76]);
        instance(box,lampMat,st,lat,ARCH_H-.37,[1.17,.064,.46]);
        instance(poolGeo,poolMat,st,lat,.034,[12.2,1,15]);
        lamps.push(point(st,lat,ARCH_H-.53));
      }
      for(const side of [-1,1]){
        ribbon(a,b,65,()=>[[side*(ROAD_HALF+.20),.235],[side*(ROAD_HALF+.24),.26]],amber);
        for(let s=a+2;s<b;s+=4.2) instance(box,amber,sampleAtS(s),side*(ROAD_HALF+.17),.25,[.10,.09,.26]);
      }
    }
  }
  // One moving socket supplies local specular response. The remaining pools are baked decals.
  const sodium=new THREE.PointLight('#ffad57',0,30,1.8);
  scene.add(sodium);
  function updateLighting(position,tunnelFactor,mood){
    shaftMat.opacity = mood === 'twilight' ? 0.057 : mood === 'noon' ? 0.14 : 0.24;
    for(const plaster of stucco)
      plaster.emissiveIntensity = mood === 'noon' ? 0 : mood === 'sunset' ? .32 : 1.08;
    let nearest=Infinity;
    for(const p of lamps){
      const d=p.distanceToSquared(position);
      if(d<nearest){nearest=d;sodium.position.copy(p);}
    }
    sodium.intensity=48*tunnelFactor*(1-smoothstep(100,650,nearest));
  }

  const bridgeA=BRIDGE.startU*totalLength,bridgeB=BRIDGE.endU*totalLength;
  const bayLength=(bridgeB-bridgeA)/spanCount;
  for(const side of [-1,1]){
    const x=side*(ROAD_HALF-.62);
    arcade(bridgeA,bridgeB,spanCount,x-.80,x+.80,-.48,-bayLength*.5-2,bayLength*.45,masonryMat);
    for(let i=0;i<=spanCount;i++){
      const st=sampleAtS(bridgeA+i*bayLength);
      const spring=-bayLength*.5-2;
      const floor=-st.pos.y-3;
      const height=Math.max(1,spring-floor);
      instance(box,courseStone,st,x,spring-height/2,[2.08,height,2.8]);
      instance(box,whiteStone,st,x,spring,[2.17,.55,3.05]);
    }
  }

  // The corrugated steel rail terminates in solid masonry on village and bridge reaches.
  const railRow=[[.40,.56],[.28,.63],[.39,.72],[.28,.81],[.4,.91]];
  guardrailMetalMat.side=THREE.DoubleSide;
  const markerMat=new THREE.MeshBasicMaterial({color:'#cf4432'});
  const signMats=[-1,1].map(direction=>new THREE.MeshStandardMaterial({map:canvasMap(128,96,(c,w,h)=>{
    c.fillStyle='#edbc47';c.fillRect(0,0,w,h);
    c.fillStyle='#212224';c.save();
    if(direction<0){c.translate(w,0);c.scale(-1,1);}
    c.beginPath();c.moveTo(20,7);c.lineTo(59,7);c.lineTo(109,48);c.lineTo(59,89);
    c.lineTo(20,89);c.lineTo(68,48);c.closePath();c.fill();c.restore();
  }),roughness:.48,side:THREE.DoubleSide}));
  const signGeo=new THREE.PlaneGeometry(1.48,1.08);
  const lampArm=tube([[0,0,0],[0,4.7,0],[-.17,5.22,0],[-1.28,5.37,0]],.069);
  const railCuts=[0,.165,.245,.31,.405,.455,.555,.715,.795,1];
  for(let j=0;j<railCuts.length-1;j++){
    const u=railCuts[j],v=railCuts[j+1];
    if(TUNNELS.some(t=>u===t.startU)) continue;
    const a=u*totalLength,b=v*totalLength,stone=u===.31 || u===BRIDGE.startU;
    if(stone){
      // Low stone arcade with open balustrade bays and continuous coping.
      const bays=Math.ceil((b-a)/3.2);
      arcade(a,b,bays,ROAD_HALF+.10,ROAD_HALF+.58,.99,.20,.59,masonryMat);
      ribbon(a,b,bays,()=>[[ROAD_HALF+.04,.97],[ROAD_HALF+.04,1.07],[ROAD_HALF+.64,1.07],[ROAD_HALF+.64,.97]],whiteStone);
    } else {
      ribbon(a,b,Math.ceil((b-a)/3.4),()=>railRow.map(([x,h])=>[ROAD_HALF+x,h]),guardrailMetalMat);
      for(let s=a;s<=b;s+=3.8){
        const st=sampleAtS(s);
        instance(box,guardrailMetalMat,st,ROAD_HALF+.45,.51,[.11,1.04,.13]);
        if(Math.round((s-a)/3.8)%3===0) instance(box,whiteStone,st,ROAD_HALF+.29,.80,[.09,.09,.12]);
      }
    }
    for(let s=a+17;s<b;s+=24){
      const st=sampleAtS(s);
      if(Math.abs(st.curvature)<.0044) continue;
      const side=-Math.sign(st.curvature), lat=side*(ROAD_HALF+.83);
      instance(box,guardrailMetalMat,st,lat,.96,[.10,1.96,.10]);
      instance(signGeo,signMats[st.curvature>0?1:0],st,lat,1.96);
    }
    for(let s=a+43;s<b;s+=100){
      const st=sampleAtS(s);
      const lat=ROAD_HALF+.82;
      instance(box,whiteStone,st,lat,.67,[.40,1.34,.29]);
      instance(box,markerMat,st,lat,1.12,[.41,.18,.30]);
      const kmPlate=new THREE.MeshBasicMaterial({map:enamelPlate((s/1000).toFixed(1),false)});
      instance(new THREE.PlaneGeometry(.37,.17),kmPlate,st,lat,.86,[1,1,1],0,.15);
    }
    if(u>=.245 && u<=.455) for(let s=a+10;s<b;s+=26){
      const st=sampleAtS(s);
      instance(lampArm,guardrailMetalMat,st,ROAD_HALF+.78,0);
      instance(box,guardrailMetalMat,st,ROAD_HALF-.53,5.32,[.67,.16,.37]);
      instance(box,lampMat,st,ROAD_HALF-.53,5.22,[.57,.065,.30]);
    }
    if(!stone && u!==BRIDGE.startU) ribbon(a,b,Math.ceil((b-a)/5),()=>[
      [-ROAD_HALF-.33,-.25],[-ROAD_HALF-.33,1.12],[-ROAD_HALF-.94,1.2]],masonryMat,.28,.2);
  }

  // Checkpoint Gantries
  const checkpointMat = new THREE.MeshStandardMaterial({
    color: '#252932',
    roughness: 0.45,
    metalness: 0.7
  });
  const checkpointGlowMat = new THREE.MeshBasicMaterial({ color: '#ffb84d' });

  for (const cu of CHECKPOINT_US) {
    const st = sampleAtS(cu * totalLength);
    const gate = new THREE.Group();
    gate.position.copy(st.pos);
    gate.lookAt(st.pos.clone().add(st.tangent));

    const leftPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 8.6, 10), checkpointMat);
    leftPillar.position.set(-ROAD_HALF - 0.8, 4.3, 0);
    gate.add(leftPillar);

    const rightPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 8.6, 10), checkpointMat);
    rightPillar.position.set(ROAD_HALF + 0.8, 4.3, 0);
    gate.add(rightPillar);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 2.4, 0.9, 0.7), checkpointMat);
    beam.position.set(0, 8.3, 0);
    gate.add(beam);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(ROAD_WIDTH + 1.0, 0.22, 0.76), checkpointGlowMat);
    strip.position.set(0, 8.0, 0);
    gate.add(strip);

    group.add(gate);
  }

  const bark=new THREE.MeshStandardMaterial({color:'#655243',roughness:.97});
  const foliage=['#354c37','#536746','#667b50','#748263','#818750','#ac496d','#984461']
    .map(color=>new THREE.Color(color));
  const trunk=new THREE.CylinderGeometry(.22,.32,1,7);
  const canopy=new THREE.IcosahedronGeometry(1,1);
  const leafPos=canopy.attributes.position, leafColors=[];
  for(let i=0;i<leafPos.count;i++){
    const x=leafPos.getX(i), y=leafPos.getY(i), z=leafPos.getZ(i);
    const n=rockNoise(x*7+3,z*7+y*4);
    const r=.83+.31*n+.09*Math.sin(x*11+y*8);
    leafPos.setXYZ(i,x*r,y*r,z*r);
    const shade=.52+.35*(y+1)*.5+.23*n;
    leafColors.push(shade*1.04,shade,shade*.91);
  }
  canopy.setAttribute('color',new THREE.Float32BufferAttribute(leafColors,3));
  canopy.computeVertexNormals();

  const {facade,facadeFinish,windowMask,tiles}=createVillaTextures();
  const stucco=['#fff2dc','#edc394','#fff0c8','#e5b2a1'].map(color=>
    new THREE.MeshStandardMaterial({color,map:facade,roughness:.92,roughnessMap:facadeFinish,
      bumpMap:facadeFinish,bumpScale:.042,
      emissive:'#ffbc73',emissiveMap:windowMask,emissiveIntensity:.32}));
  const roofTile=new THREE.MeshStandardMaterial({map:tiles,bumpMap:tiles,bumpScale:.039,roughness:.86});
  const roofGeo=surface([-1,0,-1,1,0,-1,1,0,1,-1,0,1,-.46,1,0,.46,1,0],
    [0,0,1,0,1,1,0,1,.27,.5,.73,.5],[0,4,5,0,5,1,1,5,2,2,5,4,2,4,3,3,4,0]).toNonIndexed();
  const roofP=roofGeo.attributes.position, roofUv=roofGeo.attributes.uv;
  for(let i=0;i<roofP.count;i++){
    const end=(i>=6 && i<9) || i>=15;
    roofUv.setXY(i,(end?roofP.getZ(i):roofP.getX(i))*(end?1.3:2.1),roofP.getY(i)*1.3);
  }
  roofGeo.computeVertexNormals();
  const iron=new THREE.MeshStandardMaterial({color:'#393e3a',roughness:.59,metalness:.43});
  const loggiaShape=new THREE.Shape();
  loggiaShape.moveTo(-1,0);loggiaShape.lineTo(-1,1.8);loggiaShape.lineTo(1,1.8);
  loggiaShape.lineTo(1,0);loggiaShape.lineTo(.79,0);loggiaShape.lineTo(.79,.74);
  loggiaShape.absarc(0,.74,.79,0,Math.PI,false);
  loggiaShape.lineTo(-.79,0);loggiaShape.closePath();
  const loggia=new THREE.ExtrudeGeometry(loggiaShape,{depth:.38,bevelEnabled:false,curveSegments:12});
  const villaLots=[];
  for(let i=0;i<50;i++){
    const u=i<36 ? .257+i*.00492 : .83+(i-36)*.0094;
    const st=sampleAtS(u*totalLength);
    const lat=-ROAD_HALF-12-(i%3)*13-seededRand(i+3)*2.8;
    const center=point(st,lat,0);
    const yaw=Math.atan2(st.right.x,st.right.z)+.09*(seededRand(i+1)-.5);
    const q=new THREE.Quaternion().setFromAxisAngle(worldUp,yaw);
    const w=6.5+seededRand(i+18)*3.2,d=5.1+seededRand(i+72)*2.9;
    const width=w+2.6, depth=d+3.0, height=4.8+seededRand(i+55)*2.3;
    const offset=(x,z)=>new THREE.Vector3(x,0,z).applyQuaternion(q).add(center);
    const samples=[];
    for(const x of [-width/2,0,width/2]) for(const z of [-depth/2,0,depth/2]){
      const p=offset(x,z);samples.push(terrainY(p.x,p.z));
    }
    if(!samples.every(Number.isFinite)) continue;
    const h=Math.max(...samples)+.38, bottom=Math.min(...samples)-1.0, wall=h-bottom;
    function place(geo,mat,x,y,z,scale) {
      const p=offset(x,z);p.y=h+y;
      placeInstance(geo,mat,st,p,q,scale);
    }
    villaLots.push({center,radius:Math.hypot(width,depth)*.5+.7});
    // An inset structural wall behind real vaulted recesses supports the level terrace.
    place(box,masonryMat,0,-wall/2,-.53,[width,wall,depth-1.06]);
    const archH=Math.min(3.9,wall);
    for(let bay=0;bay<3;bay++){
      const x=(bay-1)*width/3;
      place(loggia,masonryMat,x,-archH,depth/2-.62,[width/6,archH/1.8,1.6]);
    }
    if(wall>archH+.02) place(box,masonryMat,0,-(wall+archH)/2,depth/2-.51,[width,wall-archH,1.02]);
    place(box,whiteStone,0,-.06,0,[width+.2,.22,depth+.2]);
    for(const x of [-width*.48,width*.48])
      place(box,whiteStone,x,.34,0,[.22,.68,depth]);
    place(box,whiteStone,0,.62,depth*.49,[width,.14,.26]);
    for(let j=0;j<=10;j++)
      place(box,courseStone,(j/10-.5)*(width-.24),.32,depth*.49,[.17,.60,.21]);

    place(box,stucco[i%4],0,height/2,0,[w,height,d]);
    for(let bay=0;bay<3;bay++) for(const sill of [.235,.697]){
      place(box,whiteStone,(bay-1)*w/3,height*sill,d*.5+.038,[w*.13,.09,.21]);
    }
    place(box,whiteStone,0,height-.04,0,[w+.32,.20,d+.34]);
    place(roofGeo,roofTile,0,height+.03,0,[w*.55,1.55,d*.57]);
    place(box,courseStone,-w*.28,height+1.24,-.63,[.61,1.65,.61]);
    place(box,roofTile,-w*.28,height+2.07,-.63,[.78,.16,.78]);

    const balcony=height*.687;
    place(box,whiteStone,0,balcony,d*.5+.43,[w*.82,.17,1.12]);
    place(box,iron,0,balcony+.90,d*.5+.94,[w*.82,.066,.055]);
    place(box,iron,0,balcony+.29,d*.5+.94,[w*.82,.043,.045]);
    for(let j=0;j<=18;j++)
      place(box,iron,(j/18-.5)*w*.81,balcony+.48,d*.5+.94,[.037,.84,.042]);
    for(const side of [-1,1]) place(box,iron,side*w*.405,balcony+.90,d*.5+.47,[.055,.066,.96]);
    if(i%3!==1){
      const x=-w*.32, z=d*.5+.71, by=2.58;
      for(const dx of [-1.23,1.23]) place(box,bark,x+dx,by*.5,z,[.12,by,.12]);
      place(box,bark,x,by,z,[2.8,.14,.15]);
      for(let j=0;j<6;j++){
        place(box,bark,x-1.22+j*.48,by+.11,z-.43,[.1,.13,1.35]);
        place(canopy,foliage[2],x-1.30+j*.48,by+.22,z-.29,[.51,.24,.63]);
        if(j%2===0) place(canopy,foliage[5],x-1.28+j*.48,by-.04,z+.12,[.35,.27,.25]);
      }
    }
  }

  for(let i=0;i<1900;i++){
    const u=seededRand(i+6.78),st=sampleAtS(u*totalLength);
    if(isOnBridge(u)||TUNNELS.some(t=>u>t.startU-.010 && u<t.endU+.010)) continue;
    const lat=-ROAD_HALF-5.8-seededRand(i+91.4)*82;
    const base=point(st,lat,0);
    base.y=terrainY(base.x,base.z);
    if(!Number.isFinite(base.y) || base.y<5.5 ||
      villaLots.some(lot=>Math.hypot(base.x-lot.center.x,base.z-lot.center.z)<lot.radius)) continue;
    const size=.64+seededRand(i+33)*.90, kind=i%12, spin=seededRand(i+7)*Math.PI*2;
    const q=new THREE.Quaternion().setFromAxisAngle(worldUp,spin);
    base.y-=.40*size;
    const plant=(geo,mat,x,y,z,sx,sy,sz)=>{
      const p=new THREE.Vector3(x,y,z).multiplyScalar(size).applyQuaternion(q).add(base);
      placeInstance(geo,mat,st,p,q,[sx*size,sy*size,sz*size]);
    };
    if(kind<2){
      plant(trunk,bark,0,2.7,0,1.4,5.4,1.4);
      plant(canopy,foliage[0],0,5.35,0,2.45,1.45,2.12);
      for(let j=0;j<5;j++){
        const a=j*2.4, y=5.7+.24*j;
        plant(canopy,foliage[1+j%2],1.53*Math.cos(a),y,1.48*Math.sin(a),1.85,1.08,1.65);
      }
    } else if(kind<4){
      plant(trunk,bark,0,1.25,0,.72,2.5,.72);
      for(let j=0;j<4;j++) {
        const r=1.07-j*.18;
        plant(canopy,foliage[j%2],.085*Math.sin(j),2.7+j*1.46,0,r,2.43-j*.18,r*.91);
      }
    } else {
      const olive=kind===4, crown=olive?2.45:.73;
      if(olive) plant(trunk,bark,0,1.18,0,1.1,2.36,1.1);
      plant(canopy,foliage[olive?1:0],0,crown,0,1.33,olive?1.07:.83,1.14);
      for(let j=0;j<3;j++){
        const a=j*2.13;
        plant(canopy,foliage[olive?3:2+(i+j)%3],.83*Math.cos(a),crown+.24*j,.74*Math.sin(a),
          1.08,.64,1.03);
      }
    }
  }
  groundCells.clear();

  // 9. Iconic Coastal Sea Stacks, Lighthouse Headland & Distant Sailboats on the Ocean!
  const surfRocks=[];
  function seaSpire(x,z,radius,height,seed,beacon=false){
    const sides=13, pos=[],uv=[],idx=[],footprint=[];
    const courses=[[-3,1.08],[0,1],[.14*height,.96],[.18*height,.82],
      [.49*height,.80],[.52*height,.67],[.79*height,.61],[.82*height,.47],[height,.40]];
    for(let j=0;j<courses.length;j++){
      const [y,scale]=courses[j];
      for(let i=0;i<=sides;i++){
        const k=i%sides, a=2*Math.PI*k/sides+seed;
        const flute=.72+.40*seededRand(seed+k*.37);
        const r=radius*scale*flute*(1+.07*Math.sin(a*3+j*.9));
        const px=x+r*Math.cos(a)+scale*.035*y;
        const pz=z+r*.74*Math.sin(a)-.11*y;
        const tip=beacon?0:height*.085*Math.sin(2*a+.5);
        const py=y+(j>1 ? tip*(y/height) : 0);
        pos.push(px,py,pz);uv.push(i/sides*radius*.52,py*.14);
        if(j===1 && i<sides) footprint.push({x:px,z:pz});
        if(i && j){
          const b=j*(sides+1)+i, a=b-sides-2;
          idx.push(a,b-1,a+1,a+1,b-1,b);
        }
      }
    }
    const center=pos.length/3, top=(courses.length-1)*(sides+1);
    pos.push(x,height,z-.11*height);uv.push(.5,height*.14+.3);
    for(let i=0;i<sides;i++) idx.push(center,top+i+1,top+i);
    const geo=surface(pos,uv,idx).toNonIndexed();
    geo.computeVertexNormals();
    colorLimestone(geo,false);
    const rock=mesh(group,geo,cliffMat);
    rock.receiveShadow=rock.castShadow=true;
    surfRocks.push(footprint);
  }
  let lighthouseBeacon = null;
  {
    // Lighthouse perched on a scenic sea stack off the coast at u = 0.36
    const lhSt = sampleAtS(0.36 * totalLength);
    const lhPos = lhSt.pos.clone().addScaledVector(lhSt.right, 95);
    lhPos.y = 0;

    seaSpire(lhPos.x,lhPos.z,29,20,1.72,true);
    seaSpire(lhPos.x-19,lhPos.z+5,12,16,2.1);

    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 4.2, 30, 14),
      new THREE.MeshStandardMaterial({ color: '#f3eee4', roughness: 0.75 })
    );
    tower.position.set(lhPos.x, 34, lhPos.z);
    group.add(tower);

    const redBand = new THREE.Mesh(
      new THREE.CylinderGeometry(3.1, 3.6, 6.5, 14),
      new THREE.MeshStandardMaterial({ color: '#c8342b', roughness: 0.7 })
    );
    redBand.position.set(lhPos.x, 37, lhPos.z);
    group.add(redBand);

    lighthouseBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 12, 12),
      new THREE.MeshBasicMaterial({ color: '#ffe59c' })
    );
    lighthouseBeacon.position.set(lhPos.x, 50.5, lhPos.z);
    group.add(lighthouseBeacon);

    // Extra dramatic coastal sea stacks around the bays
    const stackUs = [0.08, 0.49, 0.64, 0.88];
    for (let i = 0; i < stackUs.length; i++) {
      const st = sampleAtS(stackUs[i] * totalLength);
      const rp = st.pos.clone().addScaledVector(st.right, 75 + i * 28);
      const radius=14+i*2.7;
      seaSpire(rp.x,rp.z,radius,24+4*i,i+1.4);
      seaSpire(rp.x+.85*radius,rp.z+radius*.31,radius*.65,16+3*i,i+.71);
      seaSpire(rp.x-radius*1.12,rp.z-radius*.23,radius*.40,10+2*i,i+.32);
    }

    // Distant white sailboats cruising peacefully on the golden sea
    const hullMat = new THREE.MeshStandardMaterial({ color: '#f0ece4', roughness: 0.5 });
    const sailMat = new THREE.MeshStandardMaterial({ color: '#fff8ec', roughness: 0.75, side: THREE.DoubleSide });
    const boatUs = [0.04, 0.30, 0.51, 0.68, 0.91];
    for (let i = 0; i < boatUs.length; i++) {
      const st = sampleAtS(boatUs[i] * totalLength);
      const bp = st.pos.clone().addScaledVector(st.right, 115 + (i % 3) * 65);
      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 7.2), hullMat);
      hull.position.y = 0.6;
      boat.add(hull);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(2.8, 9.5, 3), sailMat);
      sail.scale.set(0.15, 1.0, 1.0);
      sail.position.set(0, 5.8, -0.4);
      boat.add(sail);
      boat.position.set(bp.x, 0.1, bp.z);
      boat.rotation.y = i * 1.1;
      group.add(boat);
    }
  }

  for(const {geo,mat,matrices,colors} of batches.values()){
    const inst=new THREE.InstancedMesh(geo,mat,matrices.length);
    matrices.forEach((m,i)=>inst.setMatrixAt(i,m));
    colors.forEach((tint,i)=>inst.setColorAt(i,tint));
    inst.castShadow = stucco.includes(mat) || mat === roofTile || mat === masonryMat || geo === canopy;
    inst.receiveShadow=!mat.transparent;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  return {
    coastline, surfRocks, updateLighting,
    roadMaterial: roadMat,
    group,
    curve,
    totalLength,
    sampleAtS,
    getTunnelInfo,
    isOnBridge,
    getZoneName,
    lighthouseBeacon
  };
}
