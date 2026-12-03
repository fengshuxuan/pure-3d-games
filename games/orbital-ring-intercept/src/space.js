import * as THREE from 'three';
import {createSpaceSkyMaterial, createGasGiantMaterial, createPlanetaryRingMaterial, createStarMaterial} from './shaders.js';
import {loft, part, beam, batchHardware} from './hardware.js';

const TAU = Math.PI*2;

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed/4294967296;
  };
}

function silicateSurface(random) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 128;
  const ctx = tile.getContext('2d');
  const pixels = ctx.createImageData(128,128);
  for (let y=0; y<128; y++) for (let x=0; x<128; x++) {
    const wave = Math.sin(x*TAU/32+Math.sin(y*TAU/64)*3);
    const v = 138+wave*19+random()*55;
    const k = (y*128+x)*4;
    pixels.data.set([v+13,v+3,v-6,255],k);
  }
  ctx.putImageData(pixels,0,0);
  for (let i=0; i<65; i++) {
    const cx=random()*128, cy=random()*128, r=1.5+random()*8;
    for (const dx of [-128,0,128]) for (const dy of [-128,0,128]) {
      const x=cx+dx, y=cy+dy;
      if (x+r<0 || y+r<0 || x-r>128 || y-r>128) continue;
      const pit=ctx.createRadialGradient(x,y,0,x,y,r);
      pit.addColorStop(0,'rgba(45,35,29,.78)');
      pit.addColorStop(.64,'rgba(67,59,52,.78)');
      pit.addColorStop(.79,'rgba(246,224,184,.8)');
      pit.addColorStop(1,'rgba(162,142,121,0)');
      ctx.fillStyle=pit; ctx.fillRect(x-r,y-r,2*r,2*r);
    }
  }
  const relief = new THREE.CanvasTexture(tile);
  relief.wrapS = relief.wrapT = THREE.RepeatWrapping;
  const albedo = relief.clone();
  albedo.colorSpace = THREE.SRGBColorSpace;
  return {map: albedo, roughnessMap: relief, bumpMap: relief, bumpScale: .14};
}

// Periodic fracture veins run through the crystal facets. The same relief
// breaks up the polished glints without making the ice transparent.
function glacialSurface() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(size,size);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const u=x/size*TAU, v=y/size*TAU;
    const vein=Math.exp(-18*Math.abs(Math.sin(u*3+v+Math.sin(v*3)*.27)));
    const layer=.5+.5*Math.sin(v*8+Math.sin(u*2));
    pixels.data.set([147+layer*34+vein*74,211+layer*20+vein*24,240+vein*15,255],(y*size+x)*4);
  }
  ctx.putImageData(pixels,0,0);
  const height = new THREE.CanvasTexture(canvas);
  height.wrapS = height.wrapT = THREE.RepeatWrapping;
  const map = height.clone();
  map.colorSpace = THREE.SRGBColorSpace;
  return {map,bumpMap:height,roughnessMap:height,bumpScale:.065};
}

export class OrbitalSpace {
  constructor(scene, sunDir) {
    this.scene = scene;
    this.sunDir = sunDir.clone().normalize();
    this.random = seeded(90731);
    this.asteroids = [];
    this._buildSkyAndPlanet();
    this._buildDefenseStation();
    this._buildAsteroidRing();
    this._buildSpaceDust();
  }

  _buildSkyAndPlanet() {
    this.skyMat = createSpaceSkyMaterial(this.sunDir);
    const sky = part(this.scene,new THREE.SphereGeometry(740,176,104),this.skyMat);
    sky.renderOrder = -5;
    const xyz = [], stars = [];
    for (let i=0; i<4600; i++) {
      const y=this.random()*2-1, a=this.random()*TAU, r=Math.sqrt(1-y*y);
      xyz.push(695*r*Math.cos(a),695*y,695*r*Math.sin(a));
      stars.push(this.random()**2.2,this.random());
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    starGeo.setAttribute('star',new THREE.Float32BufferAttribute(stars,2));
    this.stars = new THREE.Points(starGeo,createStarMaterial());
    this.stars.renderOrder = -3;
    this.scene.add(this.stars);

    const center = new THREE.Vector3(-93,44,-285), radius = 86;
    this.planetMat = createGasGiantMaterial(this.sunDir);
    this.planet = part(this.scene,new THREE.SphereGeometry(radius,96,64),this.planetMat);
    this.planet.position.copy(center);
    this.planet.rotation.z = -.15;

    this.ringMat = createPlanetaryRingMaterial(this.sunDir,center,radius);
    const ring = part(this.scene,new THREE.RingGeometry(118,245,192,1),this.ringMat);
    ring.position.copy(center);
    ring.rotation.set(1.22,-.08,-.24,'ZXY');
    ring.renderOrder = -2;
  }

  _buildDefenseStation() {
    const sg = new THREE.Group();
    const shell = new THREE.MeshStandardMaterial({color:0xb0c3ce,roughness:.5,metalness:.38});
    const rail = new THREE.MeshStandardMaterial({color:0x455b70,roughness:.38,metalness:.47});
    const panel = new THREE.MeshStandardMaterial({color:0x234975,roughness:.34,metalness:.4});
    const cyan = new THREE.MeshBasicMaterial({color:new THREE.Color(.2,1.4,1.7)});
    const amber = new THREE.MeshBasicMaterial({color:new THREE.Color(1.8,.77,.19)});
    const torus = (g,r,t,y,m) => {
      const ring=part(g,new THREE.TorusGeometry(r,t,6,96),m,0,y);
      ring.rotation.x=Math.PI/2;
    };
    part(sg,new THREE.CylinderGeometry(2.6,3.9,26,10),shell);
    part(sg,new THREE.CylinderGeometry(4.7,3.5,4,10),rail,0,8);
    part(sg,new THREE.CylinderGeometry(1.2,2.6,7,8),shell,0,16);
    torus(sg,4.2,.22,9,amber);
    this.stationRing = new THREE.Group();
    const ring=this.stationRing;
    torus(ring,17.8,1.48,0,shell);
    torus(ring,18.9,.34,.5,rail);
    torus(ring,19.05,.21,.74,amber);
    torus(ring,17.15,.18,1.22,cyan);
    torus(ring,15.9,.46,-2,rail);
    const polar=(a,r,y)=>new THREE.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
    for (let i=0;i<12;i++) {
      const a=TAU*i/12;
      const hub=polar(a,3.2,2.4), foot=polar(a,17.4,-1.1);
      beam(ring,hub,foot,.28,rail);
      beam(ring,polar(a,3.2,-2.2),polar(a,17.4,1.1),.25,shell);
      beam(ring,polar(a,9.7,.7),polar(a+.19,17,0),.21,shell);
      const berth=part(ring,new THREE.BoxGeometry(2.8,2.5,3.7),rail);
      berth.position.copy(polar(a,18.2,0)); berth.rotation.y=-a;
      const portal=part(ring,new THREE.BoxGeometry(.38,.69,2.3),cyan);
      portal.position.copy(polar(a,19.66,.1)); portal.rotation.y=-a;
    }
    for (const s of [-1,1]) {
      beam(sg,new THREE.Vector3(0,-7,0),new THREE.Vector3(26*s,-7,0),.46,rail);
      for (let i=0;i<4;i++) for (const z of [-2.8,2.8]) {
        const x=s*(11+i*5);
        part(sg,new THREE.BoxGeometry(4.8,.4,5.2),panel,x,-7,z);
        part(sg,new THREE.BoxGeometry(.12,.44,5.2),shell,x,-7,z);
        part(sg,new THREE.BoxGeometry(4.8,.45,.12),shell,x,-7,z);
      }
    }
    batchHardware(ring);
    batchHardware(sg); sg.add(ring);
    this.beacon = new THREE.MeshBasicMaterial({color:0x77ffff});
    part(sg,new THREE.SphereGeometry(.85,10,8),this.beacon,0,19.8);
    sg.position.set(77,-15,-156);
    sg.rotation.set(.47,-.34,-.23);
    this.scene.add(sg);
  }

  _buildAsteroidRing() {
    const rand=this.random;
    const rockSurface=silicateSurface(rand);
    const stone = new THREE.MeshStandardMaterial({...rockSurface,
      color:0xefcfac,roughness:.87,metalness:.24,flatShading:true});
    const iron = new THREE.MeshStandardMaterial({...rockSurface,
      color:0xbc9983,roughness:.63,metalness:.54,flatShading:true});
    const ice = new THREE.MeshPhysicalMaterial({...glacialSurface(),color:0xd8f5ff,roughness:.26,
      metalness:.16,clearcoat:.7,clearcoatRoughness:.13,flatShading:true});
    const rock=(seed)=>{
      const geo=new THREE.IcosahedronGeometry(1,2);
      const p=geo.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const f=.9+.13*Math.sin(x*5+y*3+seed)*Math.cos(z*6+seed)+.08*Math.cos(y*9-x*4);
        p.setXYZ(i,x*f*1.14,y*f*.84,z*f);
      }
      geo.computeVertexNormals(); return geo;
    };
    const crystal = loft([[-1.2,.08,.09,-.13,.2],[-.66,.68,.49,0,.12],
      [.49,.79,.47,0,-.07],[1.19,.25,.18,.12,-.18]]);
    const forms = [[rock(2),stone,40],[rock(8),iron,28],[crystal,ice,49]];
    this.rockBatches=[];
    this.asteroidDummy=new THREE.Object3D();
    for(const [geo,mat,count] of forms) {
      geo.computeBoundingSphere();
      const mesh=new THREE.InstancedMesh(geo,mat,count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled=false;
      this.scene.add(mesh);
      this.rockBatches.push(mesh);
      for(let index=0;index<count;index++){
        const shard=mat===ice && index<11;
        const scale=shard ? .34+rand()*.48 : 1.2+rand()**1.4*4.9;
        const a=index%3 ? rand()*TAU : (index%2)*Math.PI-.22+(rand()-.5)*.45;
        const tint=mat===ice ? new THREE.Color().setRGB(.55+rand()*.4,.83+rand()*.16,1)
          : new THREE.Color().setRGB(.73+rand()*.26,.71+rand()*.26,.69+rand()*.26);
        mesh.setColorAt(index,tint);
        this.asteroids.push({mesh,index,scale,dx:Math.cos(a),dy:Math.sin(a),
          // Guarantee clearance to the rotating surface, including at the near end.
          near:23+scale*(geo.boundingSphere.radius+geo.boundingSphere.center.length())+rand()*12,
          slope:(shard ? .25 : .34)+rand()*.53,z:22-rand()*272,
          rx:rand()*TAU,ry:rand()*TAU,vx:(rand()-.5)*.54,vy:(rand()-.5)*.65});
      }
      mesh.instanceColor.needsUpdate=true;
    }
  }

  _buildSpaceDust() {
    this.dustCount = 170;
    const positions = new Float32Array(this.dustCount * 2 * 3);
    for (let i = 0; i < this.dustCount; i++) {
      const x = (Math.random() - 0.5) * 60;
      const y = (Math.random() - 0.5) * 38;
      const z = -Math.random() * 130 + 10;
      const idx = i * 6;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;
      positions[idx + 3] = x;
      positions[idx + 4] = y;
      positions[idx + 5] = z + 0.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xaeeeff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.dustLines = new THREE.LineSegments(geo, mat);
    this.scene.add(this.dustLines);
  }


  update(dt,time,flightSpeed,boostNorm) {
    this.planetMat.uniforms.uTime.value=time;
    this.ringMat.uniforms.uTime.value=time;
    this.planet.rotation.y += dt*.006;
    this.stationRing.rotation.y += dt*.095;
    this.beacon.color.setScalar(.36+2.2*Math.pow(.5+.5*Math.sin(time*3.7),12));
    const dz=flightSpeed*dt;
    const dummy=this.asteroidDummy;
    for(const a of this.asteroids){
      a.z+=dz*.75;
      if(a.z>22) a.z-=272;
      a.rx+=dt*a.vx; a.ry+=dt*a.vy;
      const radius=a.near+Math.max(0,-a.z)*a.slope;
      dummy.position.set(a.dx*radius,a.dy*radius,a.z);
      dummy.rotation.set(a.rx,a.ry,0); dummy.scale.setScalar(a.scale);
      dummy.updateMatrix();
      a.mesh.setMatrixAt(a.index,dummy.matrix);
    }
    for(const mesh of this.rockBatches) mesh.instanceMatrix.needsUpdate=true;
    // Stretch space-dust speed streaks during afterburner boost
    const pos = this.dustLines.geometry.attributes.position;
    const streakLen = 0.23 + (flightSpeed / 55) * 0.38 + boostNorm * 1.65;
    for (let i = 0; i < this.dustCount; i++) {
      const idx = i * 6;
      let z = pos.array[idx + 2] + dz * 1.45;
      if (z > 14) {
        pos.array[idx] = (Math.random() - 0.5) * 56;
        pos.array[idx + 1] = (Math.random() - 0.5) * 34;
        z = -125;
      }
      pos.array[idx + 2] = z;
      pos.array[idx + 3] = pos.array[idx];
      pos.array[idx + 4] = pos.array[idx + 1];
      pos.array[idx + 5] = z + streakLen;
    }
    pos.needsUpdate = true;
  }
}
