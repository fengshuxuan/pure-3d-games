import * as THREE from 'three';
import { createWetRoadMaterial, createCyberSkyMaterial } from './shaders.js';
import { batchParts, box, part } from './geometry.js';

const BAY = 84, BLOCKS = 4;
const steel = (color, roughness=.32) => new THREE.MeshStandardMaterial({color,roughness,metalness:.72});
const lamp = (color, gain=1) => new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(gain)});

function windowTexture(accent) {
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=768;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#121925'; ctx.fillRect(0,0,512,768);
  for(let row=0;row<48;row++) {
    const office=Math.random()>.36, strip=row%12===0;
    ctx.fillStyle=strip?'#344051':'#222b36'; ctx.fillRect(0,row*16,512,strip?4:2);
    for(let col=0;col<20;col++) {
      const x=col*25.6+3, y=row*16+4;
      ctx.fillStyle='#090f19'; ctx.fillRect(x,y,20,10);
      if(Math.random()>(office?.70:.13)) continue;
      const pick=Math.random();
      ctx.globalAlpha=.34+Math.random()*.66;
      ctx.fillStyle=pick<.18?accent:pick<.46?'#ccb18a':pick<.74?'#9eaebd':'#678aa3';
      ctx.fillRect(x+1,y+1,17,6);
      ctx.fillStyle='#172438'; ctx.fillRect(x+9,y,2,9);
      ctx.globalAlpha=1;
    }
  }
  for(let i=0;i<5;i++){ctx.fillStyle='#141b24';ctx.fillRect(i*102,0,5,768);}
  const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

function createNeonSignTexture(text, subText, fgColor, bgColor, vertical = true) {
  const canvas = document.createElement('canvas');
  canvas.width = vertical ? 160 : 512;
  canvas.height = vertical ? 512 : 140;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Neon frame border
  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 8;
  ctx.shadowColor = fgColor;
  ctx.shadowBlur = 18;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (vertical) {
    ctx.font = 'bold 58px "Microsoft YaHei", "PingFang SC", sans-serif';
    const chars = [...text];
    const step = (canvas.height - 130) / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, canvas.width / 2, 76 + idx * step);
    });
    ctx.font = 'bold 20px Consolas, monospace';
    ctx.fillStyle = fgColor;
    ctx.fillText(subText, canvas.width / 2, canvas.height - 38);
  } else {
    ctx.font = 'bold 56px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(text, canvas.width / 2, 54);
    ctx.font = 'bold 22px Consolas, monospace';
    ctx.fillStyle = fgColor;
    ctx.fillText(subText, canvas.width / 2, 106);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function shaftMaterial() {
  return new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, side:THREE.FrontSide, blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec2 vUv; varying float vFace;
      void main(){
        vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.);
        vFace=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz)));
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec2 vUv; varying float vFace;
      void main(){gl_FragColor=vec4(.36,.57,.83,.18*pow(1.-vUv.y,1.3)*sqrt(vFace));}`
  });
}

function directionPanel(clock) {
  return new THREE.ShaderMaterial({
    uniforms:{uTime:clock},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float uTime; varying vec2 vUv;
      void main(){
        float tick=abs(fract(vUv.x*4.+abs(vUv.y-.5)*.74-uTime*.72)-.5);
        float chevron=(1.-smoothstep(.11,.16,tick))*smoothstep(.02,.11,vUv.y)*(1.-smoothstep(.89,.98,vUv.y));
        gl_FragColor=vec4(vec3(.006,.023,.034)+vec3(.03,1.32,1.55)*chevron,1.);
      }`
  });
}

export class CyberWorld {
  constructor(scene) {
    this.scene=scene; this.scrollDist=0; this.lightningTimer=4.5; this.lightningFlash=0;
    this.clock={value:0}; this.blocks=[]; this.searchlights=[];
    this.skyMat=createCyberSkyMaterial();
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(385,32,20),this.skyMat));
    this._buildHighway();
    this._buildCity();
    this._buildLandmark();
    this._buildRain();
    this._buildSkyTraffic();
  }

  _buildHighway() {
    this.roadMat = createWetRoadMaterial();
    const roadGeo = new THREE.PlaneGeometry(20, 320, 1, 1);
    roadGeo.rotateX(-Math.PI / 2);
    const road = new THREE.Mesh(roadGeo, this.roadMat);
    road.position.set(0, 0, -130);
    this.scene.add(road);

    // Concrete viaduct side barriers & glowing neon guide rails
    const barrierMat = new THREE.MeshStandardMaterial({
      color: 0x121828,
      roughness: 0.42,
      metalness: 0.65
    });
    const railCyan = new THREE.MeshBasicMaterial({ color: 0x00eaff });
    const railMagenta = new THREE.MeshBasicMaterial({ color: 0xff227d });

    for (const side of [-1, 1]) {
      // Concrete curb wall
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 320), barrierMat);
      wall.position.set(side * 9.55, 0.52, -130);
      this.scene.add(wall);

      // Viaduct deck skirt dropping down into the megacity chasm
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.6, 8.0, 320), barrierMat);
      skirt.position.set(side * 10.3, -4.0, -130);
      this.scene.add(skirt);

      // Continuous neon safety strip
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.14, 320),
        side < 0 ? railMagenta : railCyan
      );
      strip.position.set(side * 8.98, 0.78, -130);
      this.scene.add(strip);
    }
  }

  _buildCity() {
    const facades=['#61dae8','#ff699c','#ffd192'].map(accent=>{
      const tex=windowTexture(accent);
      return new THREE.MeshStandardMaterial({color:0x9ba5b8,map:tex,emissive:0xffffff,
        emissiveMap:tex,emissiveIntensity:.90,roughness:.32,metalness:.57});
    });
    const concrete=steel(0x374051,.53), frame=steel(0x768391), cyan=lamp(0x33d9eb,2.1);
    const red=lamp(0xfd375b,2.0), sodium=lamp(0xffad55,2.4);
    const signs=[
      ['電脳重工','HEAVY INDUSTRIES','#58f2fe','#09252e'],
      ['光速輸送','TRANSIT  /  09','#ffa06a','#2b1412'],
      ['九龍電信','KOWLOON TELECOM','#fa608b','#311123'],
      ['夜行特急','NIGHT EXPRESS','#9caaff','#17192f']
    ].map(([t,s,fg,bg])=>new THREE.MeshBasicMaterial({map:createNeonSignTexture(t,s,fg,bg),side:THREE.DoubleSide}));
    const gantrySigns=['九龍快速線','中央環狀線'].map((t,i)=>new THREE.MeshBasicMaterial({
      map:createNeonSignTexture(t,i?'CENTRAL RING   /   E04':'KOWLOON EXPWY   /   E09','#69dfd6','#102529',false)}));
    const arrow=directionPanel(this.clock), shaft=shaftMaterial();
    const shaftGeo=new THREE.CylinderGeometry(6.4,.17,56,20,1,true).translate(0,28,0);
    for(let i=0;i<BLOCKS;i++){
      const block=new THREE.Group();
      for(let row=0;row<5;row++) for(const side of [-1,1]) for(let layer=0;layer<2;layer++){
        const id=i*5+row, key=id+layer+(side>0?1:0);
        const w=10+Math.random()*9+layer*6, d=12+Math.random()*5;
        const h=28+Math.random()*47+layer*34;
        const x=side*(16+w/2+layer*22+Math.random()*3), z=-row*BAY/5-Math.random()*3;
        const facade=facades[key%3], top=h-19;
        box(block,facade,x,top-h*.5,z,w,h,d);
        box(block,concrete,x,top-.38,z,w+.48,.85,d+.52);
        box(block,facade,x+side*w*.085,top+h*.12,z,w*.74,h*.24,d*.77);
        const roof=top+h*.24;
        box(block,frame,x+side*w*.085,roof,z,w*.75,.4,d*.79);
        box(block,concrete,x+side*w*.11,roof+1.7,z-.6,w*.47,3.3,d*.42);
        for(const s of [-1,1]) {
          box(block,concrete,x+s*w*.42,top-h*.5,z+d*.5,.32,h,.52);
          box(block,frame,x+s*w*.14,roof+1.05,z+d*.26,w*.16,1.9,1.7);
        }
        if(key%3===0){
          box(block,frame,x,roof+5,z,.20,10,.20);
          box(block,red,x,roof+10,z,.34,.44,.34);
        }
        if(!layer){
          box(block,key%2?cyan:red,x,top-.64,z+d*.51,w*.83,.12,.12);
          if(key%4!==1){
            const panel=part(block,new THREE.PlaneGeometry(3.5,11.8),signs[key%4],
              x-side*(w*.5+.3),5+(key%4)*2,z+d*.30);
            panel.rotation.y=-side*.82;
          }
          if(row===2 && ((i+(side>0?1:0))%2===0)){
            const light=part(block,shaftGeo,shaft,x,roof+1,z);
            // Keep the shaft articulated after baking the static city.
            block.remove(light); this.searchlights.push({block,light,side,phase:i*1.7});
          }
        }
      }
      for(let j=0;j<2;j++){
        const z=-38-j*42;
        for(const s of [-1,1]){
          for(const depth of [-.45,.45]){
            box(block,frame,s*9.7,4.5,z+depth,.32,9,.32);
            box(block,frame,0,9.60,z+depth,20,.18,.18);
          }
          box(block,sodium,s*9.48,4.2,z+.48,.085,5.3,.09);
          box(block,frame,s*8.63,7.93,z,3.18,.20,.32).rotation.z=s*.74;
        }
        box(block,frame,0,8.54,z,20,.21,.86);
        for(let n=0;n<12;n++){
          const bx=(n-5.5)*1.6;
          for(const dir of [-1,1]) box(block,frame,bx,9.07,z+.37,1.93,.115,.14).rotation.z=dir*.56;
        }
        for(let n=0;n<4;n++) box(block,n%2?cyan:sodium,(n-1.5)*4.2,8.39,z+.12,2.35,.09,.32);
        if(!j) part(block,new THREE.PlaneGeometry(6.2,1.70),gantrySigns[i%2],-1.25,9.02,z+.61);
        part(block,new THREE.PlaneGeometry(3.5,.75),arrow,j?0:4.1,9.04,z+.64);
      }
      batchParts(block);
      for(const entry of this.searchlights) if(entry.block===block) block.add(entry.light);
      block.position.z=20-i*BAY;
      this.scene.add(block); this.blocks.push(block);
    }
  }

  _buildLandmark() {
    // A split pier and a suspended skyport, visible through the end of the street canyon.
    const port=new THREE.Group(), dark=lamp(0x263347), face=lamp(0x354454);
    const band=lamp(0x5895aa), beacon=lamp(0xec745d,1.4);
    for(const m of [dark,face,band,beacon]) m.fog=false;
    for(const s of [-1,1]){
      box(port,dark,s*16,24,0,10,65,14);
      box(port,face,s*14,63,-1,6,32,10);
      box(port,dark,s*13,83,-2,2.3,21,5);
      box(port,beacon,s*13,94,-2,.85,1,.8);
      for(let i=0;i<13;i++) box(port,band,s*17,9+i*4.6,7.15,3.6,.34,.2);
    }
    for(let i=0;i<3;i++){
      box(port,face,0,39+i*4,0,71-i*9,2.8,13);
      box(port,band,0,40+i*4,6.7,52-i*7,.24,.18);
    }
    box(port,dark,0,67,-2,32,4.7,8);
    batchParts(port); port.position.z=-286; this.scene.add(port);
  }

  _buildRain() {
    const geo=new THREE.InstancedBufferGeometry();
    const quad=new THREE.PlaneGeometry(1,1);
    geo.index=quad.index; geo.setAttribute('position',quad.attributes.position);
    geo.setAttribute('uv',quad.attributes.uv);
    const count=1500, seeds=new Float32Array(count*4);
    for(let i=0;i<seeds.length;i++) seeds[i]=Math.random();
    geo.setAttribute('aSeed',new THREE.InstancedBufferAttribute(seeds,4));
    geo.instanceCount=count;
    const mat=new THREE.ShaderMaterial({
      uniforms:{uTime:this.clock,uTravel:{value:0}},transparent:true,depthWrite:false,
      blending:THREE.AdditiveBlending,
      vertexShader:`
        attribute vec4 aSeed;
        uniform float uTime,uTravel;
        varying vec2 vUv; varying float vAlpha;
        void main(){
          vUv=uv;
          float y=mod(aSeed.y*28.-uTime*(22.+aSeed.w*11.),28.);
          float z=10.-mod(aSeed.z*126.-uTravel*.76,126.);
          float x=(aSeed.x-.5)*60.-y*.083;
          float len=.32+.74*aSeed.w, width=(.009+.011*aSeed.y)*(1.+max(0.,-z)*.026);
          vec3 p=vec3(x+position.x*width*2.-position.y*len*.083,y+position.y*len,z-position.y*len*.04);
          vec4 mv=viewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*mv;
          vAlpha=(.21+.34*aSeed.w)*smoothstep(1.2,5.,-mv.z)*exp(-max(0.,-z)*.012);
        }`,
      fragmentShader:`varying vec2 vUv; varying float vAlpha;
        void main(){float edge=1.-abs(2.*vUv.x-1.);
          gl_FragColor=vec4(.47,.65,.83,vAlpha*edge*smoothstep(0.,.22,vUv.y)*(1.-smoothstep(.81,1.,vUv.y)));}
      `
    });
    this.rain=new THREE.Mesh(geo,mat); this.rain.frustumCulled=false;
    this.scene.add(this.rain);
  }

  _buildSkyTraffic() {
    this.flyers=new THREE.InstancedMesh(new THREE.BoxGeometry(.38,.16,1.7),lamp(0xffffff,1.4),20);
    this.flightPaths=[]; this.flyerTransform=new THREE.Object3D();
    for(let i=0;i<20;i++){
      this.flightPaths.push({x:(i%2?1:-1)*(16+Math.random()*25),y:13+Math.random()*32,
        z:-Math.random()*230,speed:i%3?18:-24});
      this.flyers.setColorAt(i,new THREE.Color(i%3?0x88cede:0xe98b83));
    }
    this.flyers.frustumCulled=false; this.scene.add(this.flyers);
  }

  update(dt,time,speed,bikePos,overdrive) {
    const dz=speed*dt;
    this.scrollDist+=dz; this.clock.value=time;
    this.lightningTimer-=dt;
    if(this.lightningTimer<=0){this.lightningFlash=.8;this.lightningTimer=7+Math.random()*11;}
    this.lightningFlash=Math.max(0,this.lightningFlash-dt*4.5);
    this.skyMat.uniforms.uTime.value=time; this.skyMat.uniforms.uLightning.value=this.lightningFlash;
    const u=this.roadMat.uniforms;
    u.uTime.value=time; u.uScroll.value=this.scrollDist; u.uOverdrive.value=overdrive; u.uBikePos.value.copy(bikePos);
    this.rain.material.uniforms.uTravel.value=this.scrollDist;
    for(const block of this.blocks){
      block.position.z+=dz;
      if(block.position.z>BAY+20) block.position.z-=BAY*BLOCKS;
    }
    for(const {light,side,phase} of this.searchlights){
      light.rotation.z=side*(.40+.28*Math.sin(time*.38+phase));
      light.rotation.x=.20*Math.cos(time*.31+phase);
    }
    for(let i=0;i<this.flightPaths.length;i++){
      const p=this.flightPaths[i];
      p.z+=dt*(p.speed+speed*.23);
      if(p.z>20)p.z-=250;
      if(p.z< -230)p.z+=250;
      this.flyerTransform.position.set(p.x,p.y,p.z); this.flyerTransform.updateMatrix();
      this.flyers.setMatrixAt(i,this.flyerTransform.matrix);
    }
    this.flyers.instanceMatrix.needsUpdate=true;
  }
}
