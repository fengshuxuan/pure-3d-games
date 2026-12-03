import * as THREE from 'three';
import { sampleWaveHeight } from './shaders.js';
import { surface, mesh, TAU } from './geometry.js';
import { makeCraft } from './craft.js';

function jetMaterial(time,boost) {
  return new THREE.ShaderMaterial({
    uniforms:{uTime:time,uBoost:boost},transparent:true,depthWrite:false,
    side:THREE.DoubleSide,forceSinglePass:true,
    vertexShader:`
      uniform float uTime,uBoost; varying vec2 vUv;
      void main(){
        vUv=uv; float d=uv.y;
        float pulse=sin(d*31.0-uTime*15.0);
        vec3 p=position;
        p.xy*=1.0+d*.35+pulse*d*(.12+.24*uBoost);
        p.z=d*(1.45+uBoost*2.45);
        p.y-=d*d*(.30-.24*uBoost);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1);
      }`,
    fragmentShader:`
      uniform float uTime,uBoost; varying vec2 vUv;
      void main(){
        float d=vUv.y, a=vUv.x*6.2831853;
        float streak=.5+.5*sin(a*12.0+sin(a*3.0-d*15.0+uTime*7.0)+d*9.0-uTime*8.0);
        float shock=pow(.5+.5*cos(d*34.0-uTime*6.0),8.0);
        vec3 water=mix(vec3(.13,.59,.69),vec3(.82,.98,1.0),streak*streak);
        vec3 plasma=mix(vec3(.01,.62,1.24),vec3(1.65,.65,.045),shock*(1.0-.48*d));
        float fade=(1.0-smoothstep(.52,1.0,d))*(.22+.54*streak+.20*uBoost);
        gl_FragColor=vec4(mix(water,plasma,uBoost),fade);
      }`
  });
}

function sprayCurtain(side,time) {
  const mat=new THREE.ShaderMaterial({
    uniforms:{uTime:time,uCarve:{value:0}},transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    vertexShader:`
      uniform float uCarve; varying vec2 vUv;
      void main(){ vUv=uv; vec3 p=position; p.y*=.3+.7*uCarve;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1); }`,
    fragmentShader:`
      uniform float uTime,uCarve; varying vec2 vUv;
      void main(){
        float fiber=.5+.5*sin(vUv.x*93.0+sin(vUv.x*37.0)*2.4-vUv.y*12.0+uTime*6.0);
        float crest=.81+.12*sin(vUv.x*31.0-uTime*8.0)+fiber*.065;
        float edge=1.0-smoothstep(crest-.055,crest,vUv.y);
        float rim=smoothstep(crest-.18,crest-.06,vUv.y);
        float alpha=sin(vUv.x*3.14159)*edge*(.13+.25*fiber*fiber+.43*rim)*uCarve;
        gl_FragColor=vec4(mix(vec3(.13,.67,.77),vec3(.77,.93,.98),rim+.25*fiber),alpha);
      }`
  });
  const geo=surface(30,8,(u,v)=>{
    const arch=Math.sin(Math.PI*u);
    return [side*(.64+u*.55+v*(.28+2.65*u)), .055+arch*v*(1.9-.28*v)+.3*v*u,
      -1.22+u*4.75+.60*v*v];
  });
  return new THREE.Mesh(geo,mat);
}

const dropletMaterial=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,vertexColors:true,
  uniforms:{uPixels:{value:520}},
  vertexShader:`
    uniform float uPixels; attribute float life; attribute float radius;
    varying float vLife; varying vec3 vColor;
    void main(){vLife=life;vColor=color;vec4 mv=modelViewMatrix*vec4(position,1);
      gl_Position=projectionMatrix*mv;gl_PointSize=clamp(radius*uPixels/max(1.0,-mv.z),1.0,10.0);}`,
  fragmentShader:`
    varying float vLife; varying vec3 vColor;
    void main(){vec2 p=(gl_PointCoord-.5)*vec2(2.4,1.98);
      float r=dot(p,p);float mask=1.0-smoothstep(.55,1.0,r);
      gl_FragColor=vec4(mix(vColor*.70,vColor,1.0-smoothstep(.02,.32,dot(p+.21,p+.21))),vLife*mask*.82);}`
});

export class JetSki {
  constructor(scene) {
    this.root=new THREE.Group();
    const craft=makeCraft({player:true});
    this.body=craft.group; this.pumps=craft.pumps; this.pose=craft.pose;
    this.root.add(this.body);
    scene.add(this.root);
    this.lastLanding=new THREE.Vector4();
    this.timeUniform={value:0}; this.boostUniform={value:0};
    const plume=jetMaterial(this.timeUniform,this.boostUniform);
    const stream=surface(20,22,(u,v)=>{
      const r=.138*(1-.83*v);
      return [r*Math.cos(TAU*u),r*Math.sin(TAU*u),v];
    });
    for(const pump of this.pumps) mesh(pump,stream,plume,0,0,.457);
    this.curtains=[-1,1].map(s=>sprayCurtain(s,this.timeUniform));
    this.root.add(...this.curtains);
    this.stuntDur=.58; this.stuntDir=1; this.z=0;
    this._buildSpray(scene);
    this.reset();
  }

  _buildSpray(scene) {
    const count=384;
    this.drops=Array.from({length:count},()=>({vx:0,vy:0,vz:0,age:1,ttl:0}));
    this.spray=new THREE.BufferGeometry();
    for(const [name,size] of [['position',3],['color',3],['life',1],['radius',1]]) {
      this.spray.setAttribute(name,new THREE.BufferAttribute(new Float32Array(count*size),size).setUsage(THREE.DynamicDrawUsage));
    }
    const points=new THREE.Points(this.spray,dropletMaterial);
    points.frustumCulled=false; points.renderOrder=3; scene.add(points);
    this.foamColor=new THREE.Color(0xbbecf3);
    this.burstColor=new THREE.Color();
  }

  _drop(x,y,z,vx,vy,vz,ttl,r,color) {
    const i=this.nextDrop;
    this.nextDrop=(i+1)%this.drops.length;
    const d=this.drops[i];
    d.vx=vx; d.vy=vy; d.vz=vz; d.age=0; d.ttl=ttl;
    const a=this.spray.attributes;
    a.position.setXYZ(i,x,y,z); a.color.setXYZ(i,color.r,color.g,color.b); a.radius.setX(i,r);
  }

  spawnSplashBurst(x,y,z,scale=1,color=0xe4fbff) {
    this.burstColor.setHex(color);
    const n=Math.round(32*scale);
    for(let i=0;i<n;i++){
      const a=TAU*(i+Math.random())/n, r=(1.8+Math.random()*3.3)*scale;
      this._drop(x+.55*Math.cos(a),y,z+.4*Math.sin(a),r*Math.cos(a),2+Math.random()*4.5,
        r*Math.sin(a)+this.speed*.85,.28+Math.random()*.38,.039+Math.random()*.05,this.burstColor);
    }
  }

  _updateSpray(dt,speed) {
    const carve=Math.abs(this.vx)/19;
    if(!this.airborne) this.emission+=dt*(115+75*carve+55*this.turboNorm);
    while(this.emission>=1) {
      this.emission--;
      const side=Math.random()<.5?-1:1;
      const fan=Math.random()<carve*.54;
      this._drop(this.x+side*(fan ? .78 : .38),this.y+.14,fan?-.4+Math.random():1.58,
        side*(fan?3+carve*6:1+Math.random()*2),1.9+Math.random()*(fan?4.6:3.8),
        speed*(fan ? .57 : .46)+Math.random()*4,.21+Math.random()*.37,.025+Math.random()*.052,this.foamColor);
    }
    const a=this.spray.attributes, pos=a.position.array;
    for(let i=0;i<this.drops.length;i++){
      const d=this.drops[i]; if(d.age>=d.ttl) continue;
      d.age+=dt; d.vy-=16*dt;
      pos[i*3]+=d.vx*dt; pos[i*3+1]+=d.vy*dt; pos[i*3+2]+=d.vz*dt;
      a.life.setX(i,Math.max(0,1-d.age/d.ttl));
    }
    for(const attr of Object.values(a)) attr.needsUpdate=true;
  }

  launchFromRamp(launchVy = 13.8) {
    if (this.airborne && this.vy > 6) return false;
    this.vy = Math.max(this.vy, launchVy);
    this.airborne = true;
    this.airTime = 0;
    this.stuntsThisJump = 0;
    this.spawnSplashBurst(this.x, this.y, 0.8, 1.2, 0xc8faff);
    return true;
  }

  triggerStunt(type, dir = 1) {
    if (!this.airborne || this.stuntTimer > 0) return false;
    this.stuntType = type;
    this.stuntTimer = this.stuntDur;
    this.stuntDir = dir;
    this.stuntsThisJump += 1;
    return true;
  }


  triggerHit() {
    this.invulnTimer=1.5;
    this.spawnSplashBurst(this.x,this.y+.3,0,1.35,0xffd0b0);
  }

  reset() {
    this.x=this.vx=this.vy=this.bank=this.pitch=this.airTime=this.turboNorm=0;
    this.stuntTimer=this.stuntsThisJump=this.invulnTimer=0;
    this.airborne=false; this.stuntType=null; this.y=.25; this.speed=54;
    this.nextDrop=0; this.emission=0;
    this.lastLanding.set(0,0,-20,0);
    for(const drop of this.drops) drop.ttl=0;
    this.spray.attributes.life.array.fill(0);
    this.spray.attributes.life.needsUpdate=true;
    this.root.position.set(0,this.y,0); this.body.rotation.set(0,0,0);
  }

  update(dt, time, steerInput, speed, scrollZ, isTurbo, onLandCallback, deckY = -Infinity) {
    this.turboNorm += ((isTurbo ? 1 : 0) - this.turboNorm) * Math.min(1, dt * 7.5);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    // Responsive hydro-carving lateral physics
    const maxLat = 18.5 + this.turboNorm * 4.5;
    const responsiveness = this.airborne ? 2.6 : 7.8;
    this.vx += (steerInput * maxLat - this.vx) * Math.min(1, dt * responsiveness);
    this.x = THREE.MathUtils.clamp(this.x + this.vx * dt, -14.8, 14.8);

    // Real 3D wave height buoyancy & jumping gravity
    const waveY = sampleWaveHeight(this.x, 0, scrollZ, time);
    const waveAhead = sampleWaveHeight(this.x, -2.5, scrollZ, time);
    const surfaceY = Math.max(waveY, deckY) + 0.14;

    if (this.airborne) {
      this.airTime += dt;
      this.vy -= 26.5 * dt; // punchy arcade hang-time gravity
      this.y += this.vy * dt;
      if (this.y <= surfaceY && this.vy < 0) {
        const impact = Math.min(1.8, Math.abs(this.vy) / 10);
        this.y = surfaceY;
        this.vy = 0;
        this.airborne = false;
        this.stuntTimer = 0;
        this.stuntType = null;
        this.lastLanding.set(this.x, .5 - scrollZ, time, impact);
        this.spawnSplashBurst(this.x, surfaceY + 0.2, 0.5, 1.3 + impact * 0.5);
        if (onLandCallback) onLandCallback(this.stuntsThisJump, this.airTime);
        this.stuntsThisJump = 0;
      }
    } else {
      this.y = surfaceY;
      // Natural wave-crest hop if hitting a big crest at turbo speed!
      if (!Number.isFinite(deckY) && waveY > 0.52 && this.turboNorm > 0.55) {
        this.vy = 5.2;
        this.airborne = true;
        this.airTime = 0;
      }
    }

    // Carving bank, pitch over wave slope, & mid-air 360 stunt spins!
    const targetBank = THREE.MathUtils.clamp(-this.vx * 0.034, -0.72, 0.72);
    this.bank += (targetBank - this.bank) * Math.min(1, dt * 10);

    const waveSlopePitch = !this.airborne && Number.isFinite(deckY) ? .27 : this.airborne
      ? THREE.MathUtils.clamp(this.vy * 0.042, -0.42, 0.55)
      : THREE.MathUtils.clamp((waveAhead - waveY) * 0.28 + this.turboNorm * 0.12, -0.25, 0.35);
    this.pitch += (waveSlopePitch - this.pitch) * Math.min(1, dt * 10);

    let stuntRoll = 0;
    let stuntPitch = 0;
    if (this.stuntTimer > 0) {
      this.stuntTimer = Math.max(0, this.stuntTimer - dt);
      const u = 1 - this.stuntTimer / this.stuntDur;
      if (this.stuntType === 'roll') stuntRoll = -this.stuntDir * u * Math.PI * 2;
      else if (this.stuntType === 'flip') stuntPitch = u * Math.PI * 2;
    }

    this.root.position.set(this.x, this.y, this.z);
    this.body.rotation.set(this.pitch + stuntPitch, -this.vx * 0.011, this.bank + stuntRoll);
    this.body.visible = this.invulnTimer <= 0 || Math.floor(time * 22) % 2 === 0;


    this.speed=speed;
    this.timeUniform.value=time; this.boostUniform.value=this.turboNorm;
    this.pose(this.bank,THREE.MathUtils.clamp(.22+waveY*.65+this.turboNorm*.48+(this.airborne ? .35 : 0),0,1));
    for(const pump of this.pumps) {
      pump.rotation.y=THREE.MathUtils.clamp(-this.vx*.013,-.28,.28);
      pump.rotation.x=.045-this.pitch*.25;
    }
    this.curtains.forEach((curtain,i)=>{
      const outside=(i===0?1:-1)*this.vx/18.5;
      const amount=this.airborne?0:THREE.MathUtils.clamp(.11+Math.abs(this.vx)*.009+outside*.82,0,1);
      curtain.material.uniforms.uCarve.value=amount;
      curtain.visible=amount>.025;
    });
    this._updateSpray(dt,speed);
  }
}
