import * as THREE from 'three';

import {armorMaterial, batchHardware, beam, loft, part} from './hardware.js';
import {createPlumeMaterial, createShieldMaterial} from './shaders.js';
import {RibbonTrail} from './trails.js';

export class PlayerShip {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);

    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.bank = 0;
    this.pitch = 0;
    this.rollTimer = 0;
    this.rollDir = 1;
    this.boostNorm = 0;
    this.shieldFlash = 0;

    this._buildFighter();

    scene.add(this.root);
  }

  _buildFighter() {
    this.body.name = 'Vanguard-09';
    const white = armorMaterial(0xe9f0f4);
    const cobalt = armorMaterial(0x356bac);
    const graphite = new THREE.MeshStandardMaterial({color:0x465562,roughness:.39,metalness:.55});
    const gold = new THREE.MeshPhysicalMaterial({color:0xda9b42,metalness:.48,roughness:.13,
      clearcoat:1,clearcoatRoughness:.08,emissive:0x8b5018,emissiveIntensity:.22});
    const hot = new THREE.MeshBasicMaterial({color:new THREE.Color(.38,1.8,2.2)});
    const fuselage = new THREE.Group();
    this.body.add(fuselage);
    part(fuselage,loft([[-3.72,.05,.055],[-2.22,.41,.19],[-.92,.61,.31],
      [.66,.70,.32],[1.65,.54,.27],[1.9,.28,.16]]),white);
    part(fuselage,loft([[-3.49,.035,.025,.07],[-1.76,.17,.055,.21],
      [-.45,.22,.065,.34],[1.57,.18,.08,.30]]),cobalt);

    // A smoked gold bubble in a raised sill, with two transverse canopy bows.
    part(fuselage,loft([[-1.99,.08,.06,.21],[-1.42,.36,.11,.29],
      [-.36,.40,.12,.32],[.08,.24,.09,.34]]),graphite);
    part(fuselage,loft([[-1.89,.08,.04,.26],[-1.37,.31,.20,.36],
      [-.82,.355,.25,.39],[-.35,.35,.19,.40],[.03,.20,.055,.42]]),gold);
    for (const [z,w,h] of [[-1.34,.325,.572],[-.39,.353,.603]]) {
      for (const side of [-1,1]) {
        beam(fuselage,new THREE.Vector3(side*w,.38,z),new THREE.Vector3(side*w*.64,h,z+.025),.022,graphite);
      }
      beam(fuselage,new THREE.Vector3(-w*.65,h,z+.025),new THREE.Vector3(w*.65,h,z+.025),.022,graphite);
    }
    this.nacelles = [];
    this.flames = [];
    this.muzzles = [];
    this.muzzleFlash = 0;
    this.trails = [];
    this.tipWorld = new THREE.Vector3();
    this.plumeMat = createPlumeMaterial();
    const volume = new THREE.SphereGeometry(1,24,16);
    const flashGeo = new THREE.OctahedronGeometry(1);
    for (const side of [-1,1]) {
      const wing = (rows) => loft(rows.map(([z,w,h,y,x])=>[z,w,h,y,side*x]));
      part(fuselage,wing([[-1.35,.045,.045,-.015,.47],[-.25,.57,.09,-.02,1.08],
        [1.18,1.17,.085,-.08,1.63],[1.48,.38,.048,-.08,2.41]]),white);
      part(fuselage,wing([[-.78,.035,.02,.086,.71],[.43,.23,.035,.078,1.56],
        [1.3,.30,.024,.02,2.24]]),cobalt);
      // Swept tails flare outwards from the engine shoulders.
      part(fuselage,wing([[.24,.06,.045,.24,.58],[1.22,.075,.43,.61,.81],
        [1.69,.065,.46,.67,.94],[1.85,.025,.11,.86,1.0]]),cobalt);
      const gun = part(fuselage,new THREE.CylinderGeometry(.065,.092,1.2,10),graphite,side*1.66,-.06,-.27);
      gun.rotation.x = -Math.PI/2;
      part(fuselage,new THREE.SphereGeometry(.085,8,6),hot,side*1.66,-.06,-.87);
      const nav = new THREE.MeshBasicMaterial({color:side<0 ? 0xff4956 : 0x56ffb5});
      part(fuselage,new THREE.SphereGeometry(.077,8,6),nav,side*2.74,-.062,1.22);

      const pod = new THREE.Group();
      pod.position.set(side*.65,-.12,.23);
      const shell = new THREE.Group();
      part(shell,loft([[-1.48,.25,.19,.02],[-1.2,.34,.28],[.48,.36,.34],[1.30,.28,.28]]),white);
      part(shell,loft([[-1.50,.196,.136,.015],[-1.45,.20,.145,.015]]),graphite);
      const throat = part(shell,new THREE.CylinderGeometry(.27,.32,.44,12),graphite,0,0,1.37);
      throat.rotation.x=Math.PI/2;
      for(const z of [1.19,1.41,1.58]){
        part(shell,new THREE.TorusGeometry(.269,.034,5,16),z===1.58 ? hot : graphite,0,0,z);
      }
      batchHardware(shell); pod.add(shell);
      const flame = part(pod,volume,this.plumeMat);
      this.flames.push(flame);
      this.nacelles.push(pod); this.body.add(pod);
      const flash = part(this.body,flashGeo,hot,side*1.66,-.06,-1.12);
      flash.visible=false;
      this.muzzles.push({flash, port:new THREE.Vector3(side*1.66,-.06,-.87), world:new THREE.Vector3()});
      this.trails.push({tip:new THREE.Vector3(side*2.72,-.065,1.37),
        path:new RibbonTrail(this.scene,0x7fdfff,.074,.43,34)});
    }
    batchHardware(fuselage);
    this.shieldBubble = part(this.body,new THREE.SphereGeometry(1,48,32),createShieldMaterial(),0,0,-.34);
    this.shieldBubble.scale.set(3.08,1.42,3.62);
    this.shieldBubble.visible=false;
    this.engineLight = new THREE.PointLight(0x68dbff,3.2,8,2);
    this.engineLight.position.set(0,.2,2.3);
    this.root.add(this.engineLight);
  }

  triggerBarrelRoll(dir = 1) {
    if (this.rollTimer > 0) return false;
    this.rollTimer = 0.55;
    this.rollDir = dir >= 0 ? 1 : -1;
    this.vx += this.rollDir * 14;
    this.shieldFlash = 0.55;
    return true;
  }

  isRolling() {
    return this.rollTimer > 0;
  }

  flashShield() {
    this.shieldFlash = 0.45;
  }

  getMuzzleWorldPositions() {
    return this.muzzles.map(m => m.world.copy(m.port).applyMatrix4(this.body.matrixWorld));
  }

  flashCannons() {
    this.muzzleFlash = .065;
    for (const {flash} of this.muzzles) {
      flash.visible = true;
      flash.scale.set(.14,.14,.31);
    }
  }

  reset() {
    this.x = this.y = this.vx = this.vy = this.bank = this.pitch = 0;
    this.rollTimer = this.boostNorm = this.shieldFlash = this.muzzleFlash = 0;
    for (const trail of this.trails) trail.path.ready = false;
    this.root.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
  }

  update(dt, time, inputX, inputY, boosting, flightSpeed) {
    this.boostNorm += ((boosting ? 1 : 0) - this.boostNorm) * Math.min(1, dt * 8);

    const maxSpeedX = 20 + this.boostNorm * 6;
    const maxSpeedY = 14 + this.boostNorm * 4;
    this.vx += (inputX * maxSpeedX - this.vx) * Math.min(1, dt * 7.5);
    this.vy += (inputY * maxSpeedY - this.vy) * Math.min(1, dt * 7.5);

    this.x = THREE.MathUtils.clamp(this.x + this.vx * dt, -14.5, 14.5);
    this.y = THREE.MathUtils.clamp(this.y + this.vy * dt, -7.2, 8.2);

    const targetBank = THREE.MathUtils.clamp(-this.vx * 0.042, -0.78, 0.78);
    const targetPitch = THREE.MathUtils.clamp(this.vy * 0.036, -0.45, 0.45);
    this.bank += (targetBank - this.bank) * Math.min(1, dt * 9);
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 9);

    let extraRoll = 0;
    if (this.rollTimer > 0) {
      this.rollTimer = Math.max(0, this.rollTimer - dt);
      const t = 1 - this.rollTimer / 0.55;
      extraRoll = -this.rollDir * t * Math.PI * 2;
    }

    const hoverBob = Math.sin(time * 3.4) * 0.09;
    this.root.position.set(this.x, this.y + hoverBob, this.z);
    this.body.rotation.set(this.pitch, -this.vx * 0.012, this.bank + extraRoll);

    this.plumeMat.uniforms.uTime.value = time;
    this.plumeMat.uniforms.uBoost.value = this.boostNorm;
    const halfLength = .70+this.boostNorm*.81+.035*Math.sin(time*38);
    for (let i=0;i<this.flames.length;i++) {
      const flame=this.flames[i];
      flame.position.set(0,0,1.55+halfLength);
      flame.scale.set(.29,.29,halfLength);
      this.nacelles[i].rotation.x = -.14*this.pitch;
      this.nacelles[i].rotation.y = -.065*this.bank;
    }
    this.engineLight.intensity = 3.2+this.boostNorm*3.5;
    this.shieldFlash = Math.max(0,this.shieldFlash-dt);
    this.shieldBubble.visible = this.shieldFlash>0;
    this.shieldBubble.material.uniforms.uPulse.value = Math.min(1,this.shieldFlash*3.5);
    this.shieldBubble.material.uniforms.uTime.value = time;
    this.muzzleFlash = Math.max(0,this.muzzleFlash-dt);
    for (const {flash} of this.muzzles) {
      flash.visible = this.muzzleFlash>0;
      if (flash.visible) flash.scale.set(.15,.15,.32).multiplyScalar(this.muzzleFlash/.065);
    }

    this.body.updateWorldMatrix(true,false);
    for (const {tip,path} of this.trails) {
      this.tipWorld.copy(tip).applyMatrix4(this.body.matrixWorld);
      path.update(this.tipWorld,dt,flightSpeed*.75);
    }
  }
}
