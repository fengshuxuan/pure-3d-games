import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {createTropicalSkyMaterial,createTropicalOceanMaterial,createWaterfallShaderMaterial,
  createSurfMaterial, WAKE_SAMPLES, WAKE_STEP} from './shaders.js';
import {surface,mesh,batch,TAU,beam} from './geometry.js';
import {cliffShape,beachShape,collarShape,palmGeometry,archShape,volcanoGeometry,mineralMaterial} from './islands.js';

export const TIME_PRESETS = {
  sunny: {
    label: '晴空',
    zenith: 0x1965b3,
    mid: 0x55b7e3,
    horizon: 0xc1e9ed,
    sunDir: [0.44, 0.43, -0.79],
    sunColor: 0xfff5d6,
    cloudLight: 0xffffff,
    cloudShade: 0x89badc,
    deepCol: 0x064781,
    shallowCol: 0x28e2bc,
    sssCol: 0x21d99e,
    fogColor: 0xb4dbe1,
    fogDensity: 0.00265,
    dirColor: 0xfff4d8,
    dirIntensity: 2.8,
    hemiSky: 0x8fdcff,
    hemiGround: 0x54777a,
    hemiIntensity: 1.25,
    bloomStrength: 0.16,
    exposure: 1.04
  },
  sunset: {
    label: '落日',
    zenith: 0x1c2c5e,
    mid: 0xcc7988,
    horizon: 0xffb68c,
    sunDir: [-0.15, 0.14, -0.97],
    sunColor: 0xffbe68,
    cloudLight: 0xffd196,
    cloudShade: 0x5c364c,
    deepCol: 0x172f62,
    shallowCol: 0x20a6a7,
    sssCol: 0xf27576,
    fogColor: 0xcb9baf,
    fogDensity: 0.00295,
    dirColor: 0xffa858,
    dirIntensity: 3.0,
    hemiSky: 0xd8b7d7,
    hemiGround: 0x394960,
    hemiIntensity: 1.16,
    bloomStrength: 0.22,
    exposure: 0.96
  }
};


function mistMaterial(clock) {
  return new THREE.ShaderMaterial({
    uniforms:{uTime:clock,uMistColor:{value:new THREE.Color(0xe1f5f2)}},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform float uTime; attribute float seed; attribute float plume;
      varying float vAlpha; varying float vSeed;
      void main(){
        float age=fract(uTime*mix(.33,.075,plume)+seed);
        vec3 p=position;
        p.y+=age*mix(2.7,14.0,plume);
        p.x+=age*age*mix(1.9,9.2,plume)+sin(seed*43.0+age*4.0)*age;
        p.z+=age*cos(seed*28.0);
        vAlpha=sin(3.14159*age)*(.27-.065*plume);vSeed=seed;
        vec4 mv=modelViewMatrix*vec4(p,1);gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((1.8+1.9*age+4.6*plume)*projectionMatrix[1][1]*380.0/max(1.0,-mv.z),1.0,95.0);
      }`,
    fragmentShader:`
      uniform vec3 uMistColor; varying float vAlpha,vSeed;
      void main(){vec2 p=gl_PointCoord*2.0-1.0; float r=length(p);
        float w=sin(p.x*9.0+vSeed*32.0)*sin(p.y*7.0+vSeed*18.0);
        gl_FragColor=vec4(uMistColor,vAlpha*(1.0-smoothstep(.12,1.0,r+.084*w)));}
    `
  });
}
function cloud(parent,mat,xyz,width,count,summit=false) {
  const pos=[],seeds=[],types=[];
  for(let i=0;i<count;i++){
    const a=i*2.39996, r=width*Math.sqrt((i+.5)/count);
    pos.push(r*Math.cos(a),.13+.24*Math.sin(i*1.9),.52*r*Math.sin(a));
    seeds.push((i*.618034)%1); types.push(summit?1:0);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('seed',new THREE.Float32BufferAttribute(seeds,1));
  geo.setAttribute('plume',new THREE.Float32BufferAttribute(types,1));
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,summit?6:1,0),width+(summit?20:6));
  const points=new THREE.Points(geo,mat);
  points.position.set(...xyz); points.renderOrder=2; parent.add(points);
}

export class TropicalScenery {
  constructor(scene,lights,bloomPass,renderer) {
    Object.assign(this,{scene,lights,bloomPass,renderer});
    this.scrollDist=0;
    this.clock={value:0}; this.scroll={value:0};
    this.chunks=[]; this.span=380;
    this.rock=mineralMaterial();
    this.plants=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.81,side:THREE.DoubleSide});
    this.waterfallMat=createWaterfallShaderMaterial(this.clock);
    this.surfMaterial=createSurfMaterial(this.clock,this.scroll);
    this.mistMat=mistMaterial(this.clock);
    this.vineMat=new THREE.MeshStandardMaterial({color:0x346638,roughness:1});
    this.palmGeo=mergeGeometries(palmGeometry());
    this.skyMat=createTropicalSkyMaterial();
    mesh(scene,new THREE.SphereGeometry(540,48,30),this.skyMat).renderOrder=10;
    this.oceanMat=createTropicalOceanMaterial();
    // Spend the tessellation budget on the foreground, down to ~40 cm near the hull.
    const ocean=surface(164,198,(u,v)=>{
      const s=u*2-1;
      return [s*(32+205*Math.abs(s)**1.95),0,31-466*(.15*v+.85*v*v)];
    });
    mesh(scene,ocean,this.oceanMat);
    this._buildHorizon();
    this._buildCoast();
    this._buildArches();
    this._buildBirds();
    this.resetWake();
  }

  _buildHorizon() {
    const island=new THREE.Group();
    mesh(island,volcanoGeometry(),this.rock);
    const foothill=mesh(island,volcanoGeometry(),this.rock,72,-5,3);
    foothill.scale.set(.69,.39,.75); foothill.rotation.y=1.7;
    this.emberMat=new THREE.MeshBasicMaterial({color:new THREE.Color(1.6,.23,.035),transparent:true,
      depthWrite:false,side:THREE.DoubleSide});
    const rim=surface(84,2,(u,v)=>{
      const a=TAU*u, j=8, r=9.5+.95*(1-v);
      const ridge=.068*Math.cos(8*a+.35*j)+.049*Math.cos(15*a-.18*j)+.045*Math.cos(3*a+.1*j);
      return [r*(1+ridge)*Math.cos(a)-7.2,68.27+1.6*Math.sin(4*a)+.95*Math.cos(9*a)
        +.043*r*Math.sin(6*a+.13*j)-.51*(1-v),r*(1+ridge)*Math.sin(a)*.72];
    });
    mesh(island,rim,this.emberMat);
    cloud(island,this.mistMat,[-7.2,68.5,0],3,22,true);
    island.position.set(-25,-2,-292);
    this.scene.add(island);
  }

  _addChunk(g,x,z,wrapAt=62) {
    g.position.set(x,0,z); this.scene.add(g);
    this.chunks.push({group:g,wrapAt});
  }

  _palm(parent,x,y,z,scale,angle) {
    const p=mesh(parent,this.palmGeo,this.plants,x,y-.07,z);
    p.scale.setScalar(scale); p.rotation.y=angle;
  }

  _fall(parent,lip,end,width,rainbow=false) {
    const water=surface(8,15,(u,v)=>{
      // v=1 touches the ledge, v=0 extends below the wave trough.
      const drop=1-v, drift=Math.min(1,Math.sqrt(drop)*1.48);
      return [lip[0]+(end[0]-lip[0])*drift+(u-.5)*width*.46,
        -.92+(lip[1]+.92)*v,
        lip[2]+(end[2]-lip[2])*drift+(u-.5)*width*(1+.30*drop)+.08*Math.cos(u*24)*drop];
    });
    mesh(parent,water,this.waterfallMat);
    cloud(parent,this.mistMat,[end[0],.25,end[2]],width*.81,14);
    mesh(parent,collarShape(width*.72,width*.87,.68),this.surfMaterial,end[0],0,end[2]);
    if(!rainbow) return;
    if(!this.rainbowMat) this.rainbowMat=new THREE.ShaderMaterial({
      uniforms:{uTime:this.clock},transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
      vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1);}`,
      fragmentShader:`uniform float uTime;varying vec2 vUv;
        void main(){vec3 rgb=.52+.46*cos(6.28318*(vUv.y*.74+vec3(.06,-.23,-.50)));
          float envelope=sin(vUv.x*3.14159)*sin(vUv.y*3.14159);
          gl_FragColor=vec4(rgb,.215*envelope*(.88+.12*cos(uTime*1.4)));}`
    });
    mesh(parent,surface(40,6,(u,v)=>{
      const a=.1+u*2.94,r=width*(1.17+v*.16);
      return [end[0]+Math.cos(a)*r,.22+Math.sin(a)*r*.84,end[2]+width*.55+.3*Math.sin(a)];
    }),this.rainbowMat);
  }

  _buildCoast() {
    const step=this.span/8;
    for(const side of [-1,1]) for(let i=0;i<8;i++){
      const key=i+(side===1?4.27:.61);
      const seed=key*2.17;
      const z=17-i*step+(side===1?-17:0);
      const rx=13.2+1.9*Math.sin(seed), rz=19.6+2.5*Math.cos(seed);
      const h=12.9+6.8*Math.sin(key*1.38)+4.0*Math.cos(seed*1.14);
      const shore=new THREE.Group(), land=new THREE.Group();
      const cove=(i+(side===1?1:0))%2===0;
      const x=side*(cove?43:32.5+Math.sin(key)*2.3);
      const cliff=cliffShape(rx,rz,h,seed);
      mesh(land,cliff.wall,this.rock); mesh(land,cliff.cap,this.rock);
      // Plateau crown: the inner half of the cap is level at height + 1.1.
      for(let j=0;j<3;j++) {
        this._palm(land,Math.sin(seed+j*2.4)*rx*.29,h+1.1,Math.cos(seed+j*2.4)*rz*.31,
          .73+.22*Math.cos(seed+j),seed+j*2.399);
      }
      if(cove) {
        const bx=-side*(rx+5.8), bz=2.5*Math.sin(seed);
        mesh(land,beachShape(10,14,seed),this.plants,bx,0,bz);
        mesh(shore,collarShape(8.45,11.9,.39,seed),this.surfMaterial,bx,0,bz);
        // Trunks on the dry inner cove, with a full crown's clearance of the cliff toe.
        this._palm(land,bx-side*1.25,1.99,bz+1.6,1.04,side>0?Math.PI:0);
        this._palm(land,bx-side*.75,1.81,bz-4.2,.80,seed);
      } else if(i%3!==0) {
        const angle=side>0?Math.PI:0;
        const lip=cliff.point(angle,1);
        const toe=cliff.point(angle,0);
        const end=[-side*Math.max(Math.abs(toe[0])+1.5,rx*1.24),0,lip[2]+.25];
        this._fall(shore,lip,end,3.2+.48*Math.cos(seed),true);
      }
      shore.add(batch(land)); this._addChunk(shore,x,z);
    }
  }

  _buildArches() {
    for(let i=0;i<2;i++){
      const group=new THREE.Group(), rockwork=new THREE.Group();
      const shape=archShape(i*3+.7);
      mesh(rockwork,shape.geo,this.rock);
      for(let j=0;j<34;j++){
        const a=.28+2.50*((j*.61803)%1), b=.88+.35*Math.sin(j*3.27);
        const start=shape.point(a,b);
        const length=1.1+2.5*(.5+.5*Math.sin(j*7.18));
        const mid=[start[0]+.22,start[1]-length*.48,start[2]+.25];
        const end=[mid[0]-.38,mid[1]-length*.52,mid[2]+.12];
        beam(rockwork,this.vineMat,start,mid,.085,.057,5);
        beam(rockwork,this.vineMat,mid,end,.057,.018,5);
        for(let k=0;k<4;k++){
          const t=k/4, leaf=mesh(rockwork,this.fernLeaf??=new THREE.SphereGeometry(1,6,4),this.vineMat,
            mid[0]+(k % 2 ? .16 : -.16),mid[1]+t*length*.45,mid[2]);
          leaf.scale.set(.24,.075,.12); leaf.rotation.z=k % 2 ? .50 : -.50;
        }
      }
      group.add(batch(rockwork));
      const start=shape.point(i === 0 ? .68 : 2.43,Math.PI*.5);
      this._fall(group,start,[start[0]+(i===0?1:-1)*.60,0,start[2]+1.10],1.55);
      this._addChunk(group,0,-99-i*(this.span/2),35);
    }
  }

  _buildBirds() {
    const feather=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
    const wing=surface(8,2,(t,u)=>{
      const span=t*1.17, bow=Math.sin(Math.PI*t);
      return [span,.29*bow+.06*t,(u-.5)*(.34*bow+.12*(1-t))+.21*t*t,
        new THREE.Color(t>.72?0x233142:0xe4e6d6)];
    });
    this.flock=new THREE.Group(); this.birds=[];
    for(let i=0;i<7;i++){
      const bird=new THREE.Group();
      const body=mesh(bird,new THREE.SphereGeometry(1,8,6),this.birdBodyMat??=new THREE.MeshStandardMaterial({color:0xe0e1cd}));
      body.scale.set(.11,.10,.40);
      const wings=[-1,1].map(s=>{const w=mesh(bird,wing,feather);w.scale.x=s;return w;});
      this.birds.push({bird,wings}); this.flock.add(bird);
    }
    this.scene.add(this.flock);
  }

  resetWake(){
    this.wakeHistory=Array.from({length:WAKE_SAMPLES},()=>new THREE.Vector2());
    this.lastWake=new THREE.Vector2(); this.contact=new THREE.Vector2(); this.remainder=0;
    this.oceanMat.uniforms.uLanding.value.set(0,0,-20,0);
  }
  _wake(dz,bike,rivals) {
    const wake=this.oceanMat.uniforms.uWake.value;
    this.contact.set(bike.x,bike.airborne?0:1);
    for(let next=WAKE_STEP-this.remainder;next<=dz;next+=WAKE_STEP){
      const slot=this.wakeHistory.pop();
      slot.lerpVectors(this.lastWake,this.contact,next/dz); this.wakeHistory.unshift(slot);
    }
    this.remainder=(this.remainder+dz)%WAKE_STEP;
    wake[0].copy(this.contact);
    for(let i=1;i<WAKE_SAMPLES;i++)
      wake[i].lerpVectors(this.wakeHistory[i-1],this.wakeHistory[i],1-this.remainder/WAKE_STEP);
    this.lastWake.copy(this.contact);
    rivals.forEach((r,i)=>this.oceanMat.uniforms.uRivals.value[i].set(r.mesh.position.x,r.z,r.wakeSlope));
    this.oceanMat.uniforms.uLanding.value.copy(bike.lastLanding);
  }

  applyTimePreset(name) {
    const p = TIME_PRESETS[name];
    if (!p) return;
    this.presetName=name;
    const sunVec = new THREE.Vector3(...p.sunDir).normalize();

    this.skyMat.uniforms.uZenith.value.setHex(p.zenith);
    this.skyMat.uniforms.uMid.value.setHex(p.mid);
    this.skyMat.uniforms.uHorizon.value.setHex(p.horizon);
    this.skyMat.uniforms.uSunDir.value.copy(sunVec);
    this.skyMat.uniforms.uSunColor.value.setHex(p.sunColor);
    this.skyMat.uniforms.uCloudLight.value.setHex(p.cloudLight);
    this.skyMat.uniforms.uCloudShade.value.setHex(p.cloudShade);

    this.oceanMat.uniforms.uSunDir.value.copy(sunVec);
    this.oceanMat.uniforms.uSunColor.value.setHex(p.sunColor);
    this.oceanMat.uniforms.uSkyHorizon.value.setHex(p.horizon);
    this.oceanMat.uniforms.uDeepCol.value.setHex(p.deepCol);
    this.oceanMat.uniforms.uShallowCol.value.setHex(p.shallowCol);
    this.oceanMat.uniforms.uSssCol.value.setHex(p.sssCol);
    this.oceanMat.uniforms.uFogColor.value.setHex(p.fogColor);
    this.oceanMat.uniforms.uFogDensity.value = p.fogDensity;

    this.scene.fog.color.setHex(p.fogColor);
    this.scene.fog.density = p.fogDensity;

    this.lights.dir.color.setHex(p.dirColor);
    this.lights.dir.intensity = p.dirIntensity;
    this.lights.dir.position.copy(sunVec).multiplyScalar(120);

    this.lights.hemi.color.setHex(p.hemiSky);
    this.lights.hemi.groundColor.setHex(p.hemiGround);
    this.lights.hemi.intensity = p.hemiIntensity;

    this.emberMat.opacity = name === 'sunset' ? .92 : .13;
    this.mistMat.uniforms.uMistColor.value.setHex(name==='sunset'?0xffdbcb:0xe1f5f2);
    this.bloomPass.strength = p.bloomStrength;
    this.renderer.toneMappingExposure = p.exposure;
  }


  update(dt,time,speed,bike,rivals) {
    const dz=speed*dt;
    this.scrollDist+=dz; this.clock.value=time; this.scroll.value=this.scrollDist;
    this.skyMat.uniforms.uTime.value=time;
    this.oceanMat.uniforms.uTime.value=time; this.oceanMat.uniforms.uScroll.value=this.scrollDist;
    this.oceanMat.uniforms.uTurbo.value=bike.turboNorm;
    this._wake(dz,bike,rivals);
    for(const {group,wrapAt} of this.chunks){
      group.position.z+=dz;
      if(group.position.z>wrapAt) group.position.z-=this.span;
    }
    this.flock.position.set(23*Math.sin(time*.085),23+2.5*Math.sin(time*.14),-107+9*Math.sin(time*.08));
    this.flock.rotation.y=.97*Math.cos(time*.085);
    this.birds.forEach(({bird,wings},i)=>{
      bird.position.set((i-3)*2.7,.65*Math.sin(i*1.8+time*.6),Math.abs(i-3)*1.85);
      bird.rotation.z=.10*Math.sin(time*.64+i);
      const lift=.12+.21*Math.sin(time*3.0+i*1.7)*Math.max(0,Math.sin(time*.53+i));
      wings[0].rotation.z=-lift; wings[1].rotation.z=lift;
    });
  }
}
