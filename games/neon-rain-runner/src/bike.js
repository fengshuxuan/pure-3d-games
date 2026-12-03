import * as THREE from 'three';
import { batchParts, box, ellipsoid, hull, part, sprayWake } from './geometry.js';

function plasmaMaterial(clock) {
  return new THREE.ShaderMaterial({
    uniforms: {uTime:clock, uDrive:{value:0}},
    side: THREE.BackSide, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec3 vLocal, vEye;
      void main(){
        vLocal=position;
        vEye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float uTime,uDrive;
      varying vec3 vLocal,vEye;
      void main(){
        vec3 rd=normalize(vLocal-vEye);
        vec3 inv=vec3(rd.x<0.?-1.:1.,rd.y<0.?-1.:1.,rd.z<0.?-1.:1.)/max(abs(rd),vec3(.0001));
        vec3 a=(vec3(-1.,-1.,0.)-vEye)*inv, b=(vec3(1.)-vEye)*inv;
        vec3 lo=min(a,b), hi=max(a,b);
        float start=max(0.,max(lo.x,max(lo.y,lo.z)));
        float span=max(0.,min(hi.x,min(hi.y,hi.z))-start);
        vec3 sum=vec3(0.);
        for(int i=0;i<14;i++){
          vec3 p=vEye+rd*(start+(float(i)+.5)*span/14.);
          float z=clamp(p.z,0.,1.), fade=1.-z;
          p.xy+=z*.075*vec2(sin(27.*z-uTime*31.),cos(23.*z-uTime*26.));
          float r=length(p.xy)/(.12+.80*pow(fade,.70));
          float cell=abs(fract(z*4.4-uTime*.64)-.5)*2.;
          float diamond=max(0.,1.-r/(.12+.43*cell));
          float sheath=exp(-2.45*r*r)*(1.-exp(-11.*r*r));
          vec3 fringe=mix(vec3(.015,.63,1.65),vec3(1.12,.028,.58),z*.7+.28*uDrive);
          sum+=(diamond*diamond*vec3(2.6,3.4,3.5)+sheath*fringe)*fade*span/14.;
        }
        gl_FragColor=vec4(sum*(2.75+uDrive*1.8),1.);
      }`
  });
}

export class Hoverbike {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);

    this.x = 0;
    this.vx = 0;
    this.y = 0.56;
    this.z = 0;
    this.bank = 0;
    this.pitch = 0;
    this.overdrive = 0;
    this.invulnTimer = 0;
    this.dashTimer = 0;
    this.dashDir = 0;

    this._buildMesh();
    this._buildTrails();
    scene.add(this.root);
  }

  _buildMesh() {
    const metal = (color, roughness, metalness) => new THREE.MeshStandardMaterial({color, roughness, metalness});
    const carbon = metal(0x374754, .37, .48), crimson = metal(0xb3243d,.30,.47);
    const silver = metal(0x9aaab8,.19,.89), rubber = metal(0x35404b,.58,.16);
    const glass = metal(0x234a5a,.16,.65);
    const led = (hex, power) => new THREE.MeshBasicMaterial({color: new THREE.Color(hex).multiplyScalar(power)});
    const cyan = led(0x42eaff,2.6), red = led(0xff285b,3.4), ivory = metal(0xf6ceaa,.28,.38);
    const shell = new THREE.Group();
    this.body.add(shell);
    part(shell, hull([[-2.08,.13,.06,.20],[-1.38,.43,-.04,.45],[-.72,.48,-.11,.53],
      [.04,.29,-.16,.28],[.88,.39,-.10,.39],[1.39,.30,.02,.34]]), carbon);
    part(shell, hull([[-2.18,.11,.13,.22],[-1.62,.40,.10,.40],[-1.02,.44,.12,.53],
      [-.63,.31,.26,.51]]), crimson);
    ellipsoid(shell, glass,0,.49,-1.03,.30,.17,.51).rotation.x = .21;
    ellipsoid(shell, rubber,0,.31,.31,.29,.13,.55);
    part(shell,hull([[.42,.23,.21,.34],[.87,.43,.24,.52],[1.38,.32,.22,.43],
      [1.53,.19,.24,.38]]), crimson);
    part(shell,hull([[.58,.12,.38,.46],[.95,.145,.44,.55],[1.4,.065,.38,.46]]),carbon);
    box(shell,cyan,0,.19,-2.18,.20,.034,.035);
    for (const side of [-1,1]) {
      const pod = part(shell,hull([[-1.38,.03,.02,.17],[-.86,.23,-.07,.30],
        [.18,.18,-.12,.15],[.56,.06,-.04,.12]]),crimson,side*.39);
      pod.rotation.z=side*.19;
      const seam = box(shell,cyan,side*.565,.13,-.59,.023,.027,.91);
      seam.rotation.y=side*.055;
      const flash=box(shell,ivory,side*.48,.26,-.80,.07,.024,.65);
      flash.rotation.z=side*.35;
      part(shell,hull([[.24,.055,.06,.17],[.91,.17,.09,.35],[1.53,.12,.14,.31]]),silver,side*.33);
      const fin = part(shell,hull([[.51,.025,.16,.21],[1.16,.14,.22,.30],
        [1.48,.11,.23,.29]]),carbon,side*.51);
      fin.rotation.z=side*.36;
      box(shell,red,side*.54,.31,1.26,.022,.028,.38).rotation.z=side*.36;
      const tailLamp = box(shell,carbon,side*.196,.359,1.50,.36,.103,.10);
      tailLamp.rotation.y=side*.29;
      box(shell,ivory,side*.185,.476,1.082,.054,.026,.48).rotation.x=.17;
      part(shell,hull([[.77,.035,.23,.29],[1.16,.13,.28,.41],[1.64,.074,.25,.35]]),
        carbon,side*.58).rotation.z=side*.32;
      box(shell,red,side*.59,.325,1.59,.115,.022,.038);
      for(let j=0;j<4;j++) {
        box(shell,red,side*(.071+j*.083),.363,1.559-j*.025,.061,.045,.04);
        box(shell,carbon,side*(.23+j*.067),.026,1.23,.025,.16,.55).rotation.z=side*.24;
      }
      for (let j=0;j<3;j++) {
        const nozzle = part(shell,new THREE.CylinderGeometry(.117+j*.013,.146,.13,16),
          j===1 ? carbon : silver,side*.325,.13,1.27+j*.12);
        nozzle.rotation.x=Math.PI/2;
      }
      const lip=part(shell,new THREE.TorusGeometry(.105,.018,6,24),cyan,side*.325,.13,1.59);
      lip.scale.y=.92;
      box(shell,silver,side*.36,.15,-.14,.055,.07,.9).rotation.x=-.24;
    }
    batchParts(shell);

    this.rider = new THREE.Group();
    const rider=this.rider;
    this.body.add(rider);
    ellipsoid(rider,rubber,0,.50,.19,.27,.21,.32);
    ellipsoid(rider,carbon,0,.71,-.02,.31,.26,.39).rotation.x=.54;
    part(rider,hull([[-.21,.27,.69,.89],[.04,.30,.66,.94],[.34,.18,.55,.73]]),crimson);
    for (const side of [-1,1]) {
      ellipsoid(rider,carbon,side*.25,.39,.19,.13,.17,.37).rotation.x=-.46;
      ellipsoid(rider,silver,side*.30,.23,-.02,.115,.14,.17);
      ellipsoid(rider,rubber,side*.27,.16,.26,.12,.12,.32);
      ellipsoid(rider,crimson,side*.275,.77,-.15,.15,.15,.19);
      ellipsoid(rider,rubber,side*.35,.65,-.36,.096,.10,.24).rotation.x=-.40;
      ellipsoid(rider,carbon,side*.35,.56,-.62,.085,.087,.15);
      box(rider,cyan,side*.27,.86,-.065,.105,.027,.14).rotation.z=-side*.33;
    }
    for(let j=0;j<3;j++) {
      const plate=ellipsoid(rider,carbon,0,.83-j*.074,.225+j*.075,.19-j*.016,.082,.078);
      plate.rotation.x=.44;
      box(rider,red,0,.85-j*.074,.302+j*.075,.10-j*.015,.016,.025);
    }
    ellipsoid(rider,silver,0,.91,-.23,.245,.086,.24);
    ellipsoid(rider,carbon,0,1.077,-.29,.23,.235,.26);
    const helmetPanel=ellipsoid(rider,silver,-.070,1.247,-.285,.048,.069,.151);
    helmetPanel.rotation.z=.32;
    ellipsoid(rider,glass,0,1.079,-.327,.234,.141,.254);
    const visorRim = part(rider,new THREE.TorusGeometry(.228,.011,6,36),cyan,0,1.065,-.286);
    visorRim.rotation.x=Math.PI/2-.11;
    visorRim.scale.set(1.035,1.16,1);
    box(rider,red,0,1.134,-.054,.125,.019,.022);
    batchParts(rider);

    this.effectTime = {value:0};
    this.jetMaterial = plasmaMaterial(this.effectTime);
    this.flames = [];
    const jetBox = new THREE.BoxGeometry(2,2,1).translate(0,0,.5);
    for(const side of [-1,1]) {
      this.flames.push(part(this.body,jetBox,this.jetMaterial,side*.325,.13,1.586));
    }
    this.wake = sprayWake(90,.50,3.9,0x97b6d7,this.effectTime);
    this.scene.add(this.wake);

    // Energy shield dome (visible briefly on damage / invuln)
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        wireframe: true,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.shieldMesh.scale.set(0.85, 0.62, 1.45);
    this.shieldMesh.position.set(0, 0.35, -0.1);
    this.body.add(this.shieldMesh);

    // Underglow & tail point lights
    this.underLight = new THREE.PointLight(0x00eaff, 9, 14, 1.7);
    this.underLight.position.set(0, 0.1, -0.5);
    this.root.add(this.underLight);

    this.tailLight = new THREE.PointLight(0xff1e7a, 10, 12, 1.7);
    this.tailLight.position.set(0, 0.45, 2.0);
    this.root.add(this.tailLight);
  }

  _buildTrails() {
    // Dual Akira-style glowing laser trails behind the rear wingtips
    this.trailLength = 26;
    this.trailHistory = [];
    for (let i = 0; i < this.trailLength; i++) {
      this.trailHistory.push({ x: 0, y: 0.65, bank: 0 });
    }

    this.trails = [];
    for (const side of [-1, 1]) {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(this.trailLength * 2 * 3);
      const uv = [], indices = [];
      for (let i = 0; i < this.trailLength; i++) {
        const t=i/(this.trailLength-1), a=i*2;
        uv.push(0,t,1,t);
        if (i+1<this.trailLength) indices.push(a,a+1,a+2,a+1,a+3,a+2);
      }
      geo.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geo.setIndex(indices);
      const mat = new THREE.ShaderMaterial({
        uniforms:{uDrive:this.jetMaterial.uniforms.uDrive}, transparent:true, forceSinglePass:true,
        side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending,
        vertexShader:`varying vec2 vUv;
          void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 vUv; uniform float uDrive;
          void main(){
            float d=abs(vUv.x*2.-1.);
            vec3 tint=mix(vec3(1.,.009,.14),vec3(.05,.77,1.),uDrive);
            vec3 light=tint*.46*exp(-3.6*d)+mix(tint,vec3(1.),.32)*2.5*exp(-19.*d);
            gl_FragColor=vec4(light,pow(1.-vUv.y,1.6));
          }`
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.trails.push({ side, mesh, geo });
    }
  }

  triggerDash(dir) {
    if (this.dashTimer > 0) return false;
    this.dashDir = dir;
    this.dashTimer = 0.22;
    this.vx = dir * 24.0;
    return true;
  }

  triggerHit() {
    this.invulnTimer = 1.65;
  }

  reset() {
    this.x = 0;
    this.vx = 0;
    this.bank = 0;
    this.pitch = 0;
    this.overdrive = 0;
    this.invulnTimer = 0;
    this.dashTimer = 0;
    for (const h of this.trailHistory) {
      h.x = 0;
      h.y = 0.65;
      h.bank = 0;
    }
    this.root.position.set(0, this.y, 0);
  }

  update(dt, time, steerInput, speed, isOverdrive) {
    const targetOverdrive = isOverdrive ? 1 : 0;
    this.overdrive += (targetOverdrive - this.overdrive) * Math.min(1, dt * 8);

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
    }

    // Responsive arcade hover steering with crisp counter-steer damping
    const maxLatSpeed = 16.5 + this.overdrive * 3.5;
    const accel = this.dashTimer > 0 ? 12 : 48;
    const targetVx = this.dashTimer > 0 ? this.dashDir * 22 : steerInput * maxLatSpeed;
    this.vx += (targetVx - this.vx) * Math.min(1, dt * (steerInput !== 0 || this.dashTimer > 0 ? accel * 0.22 : 10.5));
    this.x += this.vx * dt;

    // Soft guardrail clamp inside highway width [-7.85, 7.85]
    const limit = 7.85;
    if (this.x < -limit) {
      this.x = -limit;
      this.vx = Math.max(0, this.vx * -0.2);
    } else if (this.x > limit) {
      this.x = limit;
      this.vx = Math.min(0, this.vx * -0.2);
    }

    // Hover bob & aggressive lean into turns
    const bob = Math.sin(time * 5.8) * 0.045 + Math.cos(time * 3.1) * 0.025;
    this.y = 0.58 + bob + this.overdrive * 0.08;

    const targetBank = THREE.MathUtils.clamp(-this.vx * 0.038, -0.58, 0.58);
    this.bank += (targetBank - this.bank) * Math.min(1, dt * 11);

    const targetPitch = this.overdrive * 0.085 - Math.abs(this.vx) * 0.003;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 8);

    this.root.position.set(this.x, this.y, this.z);
    this.body.rotation.set(this.pitch, -this.vx * 0.009, this.bank);

    this.rider.rotation.z = this.bank * .18;
    this.effectTime.value = time;
    this.jetMaterial.uniforms.uDrive.value = this.overdrive;
    for (const jet of this.flames) {
      const radius = .121 + this.overdrive * .026;
      jet.scale.set(radius, radius, 1.05 + speed * .004 + this.overdrive * 1.45);
    }
    this.wake.position.set(this.x,0,.7);
    this.wake.material.uniforms.uDrive.value=this.overdrive;
    this.underLight.color.setHex(this.overdrive > 0.4 ? 0xff2882 : 0x00eaff);
    this.underLight.intensity = 9 + this.overdrive * 8;
    this.tailLight.intensity = 9 + this.overdrive * 9;

    this.shieldMesh.visible = this.invulnTimer > 0;
    // Invulnerability flicker & shield dome
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.shieldMesh.material.opacity = 0.22 + Math.sin(time * 28) * 0.14;
      this.shieldMesh.rotation.y += dt * 2.4;
    } else {
      this.shieldMesh.material.opacity = 0;
    }

    // Update 3D Akira light-ribbon trails
    const head = this.trailHistory.pop();
    head.x = this.x; head.y = this.y + .34; head.bank = this.bank;
    this.trailHistory.unshift(head);

    const dzStep = Math.max(0.32, speed * 0.0115);

    for (const tr of this.trails) {
      const posAttr = tr.geo.attributes.position;
      const offsetX = tr.side * 0.50;

      for (let i = 0; i < this.trailLength; i++) {
        const h = this.trailHistory[i];
        const t = i / (this.trailLength - 1);
        const fade = Math.pow(1 - t, 1.6);
        const halfH = (0.055 + this.overdrive * 0.035) * fade;
        const worldZ = 1.48 + i * dzStep;
        const bx = h.x + offsetX * Math.cos(h.bank);
        const by = h.y + offsetX * Math.sin(h.bank);

        const idx = i * 2;
        posAttr.setXYZ(idx, bx, by + halfH, worldZ);
        posAttr.setXYZ(idx + 1, bx, by - halfH, worldZ);

      }
      posAttr.needsUpdate = true;

    }
  }
}
