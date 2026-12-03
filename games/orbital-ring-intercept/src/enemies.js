import * as THREE from 'three';

import {armorMaterial, batchHardware, beam, loft, part} from './hardware.js';
import {RibbonTrail} from './trails.js';
import {createFireballMaterial} from './shaders.js';

const forward = new THREE.Vector3(0,0,-1);

function createSoftGlowTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,230,180,0.85)');
  g.addColorStop(0.7, 'rgba(255,130,60,0.22)');
  g.addColorStop(1.0, 'rgba(255,80,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class CombatManager {
  constructor(scene) {
    this.scene = scene;
    this.enemies = [];      // fighters & gunships
    this.dreadnought = null; // boss capital ship
    this.playerBolts = [];
    this.enemyBolts = [];
    this.missiles = [];
    this.explosions = [];

    this.glowTex = createSoftGlowTex();
    this._initMaterials();
    this.squadrons = {interceptor:this._squadronHull(false), gunship:this._squadronHull(true)};
    this.pendingFlights = [];
    this.fxDummy = new THREE.Object3D();
    this.flashLights = Array.from({length:2},()=>{
      const light=new THREE.PointLight(0xffac62,0,40,2);
      scene.add(light);
      return {light,remaining:0,power:0};
    });
  }

  _initMaterials() {
    this.matEnemyDark = new THREE.MeshStandardMaterial({color:0x818fa2,roughness:.38,metalness:.4});
    this.matEnemyCrimson = new THREE.MeshStandardMaterial({color:0xb83843,roughness:.37,metalness:.32});
    this.matBossSteel = armorMaterial(0xc3cbd1,true);
    this.matBossInset = new THREE.MeshStandardMaterial({color:0x445064,roughness:.47,metalness:.46});
    this.matRedGlow = new THREE.MeshBasicMaterial({color:new THREE.Color(1.65,.063,.13)});
    this.matAmberGlow = new THREE.MeshBasicMaterial({color:new THREE.Color(1.9,.67,.12)});
    this.matCyanBolt = new THREE.MeshBasicMaterial({color:new THREE.Color(.24,1.8,2.3)});
    this.matMissile = new THREE.MeshBasicMaterial({color:0xffdb97});
    this.boltGeo = new THREE.CylinderGeometry(.065,.065,3.1,6).rotateX(Math.PI/2);
    this.enemyBoltGeo = new THREE.SphereGeometry(.28,8,8);
    this.missileGeo = new THREE.ConeGeometry(.16,1.13,8).rotateX(-Math.PI/2);
    this.flareMat = new THREE.SpriteMaterial({map:this.glowTex,color:0xffcc7c,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false});
    this.fireGeo = new THREE.SphereGeometry(1,20,14);
    this.shockGeo = new THREE.RingGeometry(.953,1,80);
    this.shardGeo = new THREE.TetrahedronGeometry(1);
  }

  _squadronHull(heavy) {
    const g=new THREE.Group();
    const steel=this.matEnemyDark, red=this.matEnemyCrimson;
    const h=heavy ? 1.47 : 1;
    part(g,loft([[-1.56,.46,.39],[-.76,.70,.44],[.65,.55,.32],[1.76,.09,.09]]),steel);
    part(g,loft([[-.94,.29,.09,.46],[.05,.36,.16,.48],[.77,.13,.08,.35]]),red);
    part(g,loft([[.22,.24,.055,.56],[.63,.15,.045,.44]]),this.matAmberGlow);
    for (const side of [-1,1]) {
      const swept = (rows) => loft(rows.map(([z,w,t,y,x])=>[z,w,t,y,x*side]));
      part(g,swept([[-1.72,.22,.07,.15,2.12],[-1.29,.90,.11,.035,1.49],
        [-.43,.68,.13,-.02,1.19],[.86,.06,.07,0,.53]]),red);
      part(g,swept([[-1.62,.14,.04,.23,2.12],[-.85,.15,.055,.16,1.63],
        [.49,.04,.025,.11,.69]]),steel);
      const x=side*(heavy ? 1.34 : .49);
      part(g,loft([[-1.85,.26,.24],[-1.06,.32,.32],[.65,.22,.22],[1.04,.12,.13]]),steel,x);
      const plume=part(g,new THREE.ConeGeometry(.245,1.22,10),heavy ? this.matAmberGlow : this.matRedGlow,
        x,0,-2.39);
      plume.rotation.x=-Math.PI/2;
      if(heavy){
        part(g,new THREE.CylinderGeometry(.15,.2,2.1,8),this.matBossInset,x,.22,1.30).rotation.x=Math.PI/2;
        part(g,new THREE.BoxGeometry(.11,.07,1.58),this.matAmberGlow,x,.32,.24);
      }
    }
    batchHardware(g);
    g.scale.set(h,heavy ? 1.65 : 1,heavy ? 1.58 : 1);
    return g;
  }

  spawnWave(waveNum) {
    const flight=(kind,first,count,total,delay)=>{
      for(let i=first;i<first+count;i++) {
        if(delay===0) this._spawnEnemy(kind,i,total);
        else this.pendingFlights.push({kind,index:i,total,delay});
      }
    };
    if(waveNum===1){
      flight('interceptor',0,3,6,0); flight('interceptor',3,3,6,3.4);
    } else if(waveNum===2){
      flight('gunship',0,2,3,0); flight('interceptor',0,3,5,0);
      flight('gunship',2,1,3,3.8); flight('interceptor',3,2,5,3.8);
    } else {
      this.spawnDreadnought(); flight('interceptor',0,2,4,0); flight('interceptor',2,2,4,2.7);
    }
  }

  _spawnEnemy(kind, idx, total) {
    const mesh = this.squadrons[kind].clone();
    const spread = ((idx / Math.max(1, total - 1)) - 0.5) * 26;
    const startX = spread + (Math.random() - 0.5) * 5;
    const startY = (Math.random() - 0.5) * 11;
    const startZ = -135 - idx * 14;
    mesh.position.set(startX, startY, startZ);
    this.scene.add(mesh);

    this.enemies.push({
      id: `e_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      mesh,
      hp: kind === 'gunship' ? 118 : 44,
      maxHp: kind === 'gunship' ? 118 : 44,
      radius: kind === 'gunship' ? 2.5 : 1.7,
      wakes: [-1,1].map(side=>({
        port:new THREE.Vector3(side*(kind==='gunship' ? 1.34 : .49),0,-2.15),
        path:new RibbonTrail(this.scene,kind==='gunship' ? 0xffa04a : 0xff525b,.13,.22,9)
      })),
      homeX: spread * 0.72,
      homeY: (Math.random() - 0.5) * 9,
      homeZ: kind === 'gunship' ? (-64 - Math.random() * 14) : (-42 - Math.random() * 26),
      phase: Math.random() * Math.PI * 2,
      orbitSpeed: kind === 'gunship' ? 0.65 : (1.15 + Math.random() * 0.55),
      fireTimer: 1.2 + Math.random() * 2.2,
      alive: true,
      points: kind === 'gunship' ? 450 : 200
    });
  }

  spawnDreadnought() {
    if (this.dreadnought) return;
    const g = new THREE.Group();

    const hull = new THREE.Group(), steel=this.matBossSteel, inset=this.matBossInset;
    const amber=this.matAmberGlow, red=this.matRedGlow;
    const box=(group,w,h,d,m,x,y,z)=>part(group,new THREE.BoxGeometry(w,h,d),m,x,y,z);
    const tube=(group,r,h,m,x,y,z)=>part(group,new THREE.CylinderGeometry(r,r*1.08,h,12),m,x,y,z);
    // Split forecastle, sunlit shoulder armor and deeply inset hangar galleries.
    part(hull,loft([[-27,6.4,2],[-22,10.2,3.6],[-3,9.6,3.8],[13,6.6,2.9],[22,3.5,2]]),steel);
    for(const side of [-1,1]){
      const flank=(rows)=>loft(rows.map(([z,w,h,y,x])=>[z,w,h,y,x*side]));
      part(hull,flank([[-24,4.8,1.8,0,13],[-15,6.6,2.6,0,15.2],[1,5.3,2.1,0,16.1],
        [12,3.2,1.55,-.3,13.7],[20,.8,.87,-.35,9.9]]),inset);
      for (const level of [-1,1]) {
        part(hull,flank([[-25,4.9,.75,level*2.1,13],[-15,6.7,.92,level*2.35,15.3],
          [2,5.6,.73,level*2.04,16.2],[14,2.5,.48,level*1.48,12.8]]),steel);
      }
      part(hull,flank([[7,2.9,1.7,.3,7.4],[20,2.4,2.25,.2,5.9],[27,1.7,1.38,0,5.1],
        [31,.45,.78,0,4.4]]),steel);
      const trench=box(hull,.42,1.34,17,red,side*21.2,0,-7.4);
      trench.rotation.y=side*-.046;
      for(let k=0;k<7;k++){
        const z=-15+k*2.68;
        box(hull,.56,.64,1.65,amber,side*(21.36-(z+7)*.045),.14,z);
        box(hull,1.3,3.4,.68,inset,side*20.9,0,z+1.1);
      }
      const path=[[15,3.25,-14],[14.8,3.22,2],[8,3.28,10],[4,2.74,16],[2,2.68,20]];
      for(let i=1;i<path.length;i++){
        const p=path[i-1],q=path[i];
        beam(hull,new THREE.Vector3(side*p[0],p[1],p[2]),new THREE.Vector3(side*q[0],q[1],q[2]),.27,amber);
      }
      for(let i=0;i<3;i++){
        const x=side*(4.3+i*4.9), z=-24+(i===2?1.2:0);
        const engine=tube(hull,2.1,5.8,inset,x,.25,z);
        engine.rotation.x=Math.PI/2;
        part(hull,new THREE.TorusGeometry(1.78,.32,6,16),steel,x,.25,z-2.91);
        part(hull,new THREE.CircleGeometry(1.54,16),amber,x,.25,z-2.96).rotation.y=Math.PI;
        const flame=part(hull,new THREE.ConeGeometry(1.35,4.8,12),red,x,.25,z-5.3);
        flame.rotation.x=-Math.PI/2;
      }
    }
    // The stepped bridge breaks the silhouette even in a head-on approach.
    for(let i=0;i<3;i++){
      const y=4.2+i*2.1, z=-9-i*1.7, w=7.6-i*1.45;
      part(hull,loft([[z-5,w*.77,1.15,y],[z-2,w,1.24,y],[z+4,w*.87,1.02,y]]),steel);
      box(hull,w*1.5,.46,.25,amber,0,y+.17,z+4.05);
    }
    for(const side of [-1,1]){
      tube(hull,.36,5.2,steel,side*3.4,11.6,-13);
      part(hull,new THREE.SphereGeometry(.47,8,6),red,side*3.4,14.3,-13);
    }
    const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(2.35,1),amber);
    coreMesh.position.set(0,2.4,20.8);
    part(hull,new THREE.TorusGeometry(2.84,.48,8,32),inset,0,2.4,20.65);
    part(hull,new THREE.TorusGeometry(2.80,.14,6,32),red,0,2.4,21.08);
    batchHardware(hull); g.add(hull,coreMesh);

    const turretModel=new THREE.Group();
    tube(turretModel,1.72,.85,inset,0,0,0);
    tube(turretModel,1.39,.25,amber,0,.47,0);
    part(turretModel,loft([[-1.23,1.03,.57,.94],[-.62,1.41,.76,1.03],[1.16,1.08,.51,1.0]]),steel);
    for(const side of [-1,1]){
      tube(turretModel,.27,2.92,inset,side*.62,1.12,2.11).rotation.x=Math.PI/2;
      tube(turretModel,.33,.56,steel,side*.62,1.12,3.32).rotation.x=Math.PI/2;
      part(turretModel,new THREE.CircleGeometry(.19,10),amber,side*.62,1.12,3.62);
    }
    batchHardware(turretModel);
    const stations=[[-16,3.09,1],[16,3.09,1],[-17.6,3.35,-15],[17.6,3.35,-15],[-6,3.22,14],[6,3.22,14]];
    const turrets=stations.map((pos,i)=>{
      const mesh=turretModel.clone();
      mesh.position.set(...pos);
      g.add(mesh);
      return {id:'turret_'+i,kind:'turret',mesh,hp:160,maxHp:160,radius:2.55,
        fireTimer:1.8+i*.49,alive:true,points:600};
    });
    g.position.set(1,3,-157);
    g.rotation.set(.24,-.41,-.052,'YXZ');
    g.scale.setScalar(1.13);
    this.scene.add(g);
    this.dreadnought={mesh:g,coreMesh,turrets,targetZ:-72,alive:true,
      coreTarget:{id:'boss_core',kind:'core',mesh:coreMesh,hp:440,maxHp:440,radius:3.15,alive:true,points:3000}};
  }

  getLockableTargets() {
    const list = [];
    for (const e of this.enemies) {
      if (e.alive) list.push(e);
    }
    if (this.dreadnought && this.dreadnought.alive) {
      let aliveTurrets = 0;
      for (const t of this.dreadnought.turrets) {
        if (t.alive) {
          list.push(t);
          aliveTurrets++;
        }
      }
      // The last battery falling exposes the forward reactor.
      if (aliveTurrets === 0 && this.dreadnought.coreTarget.alive) {
        list.push(this.dreadnought.coreTarget);
      }
    }
    return list;
  }

  getTargetWorldPos(target, out = new THREE.Vector3()) {
    return target.mesh.getWorldPosition(out);
  }

  firePlayerLasers(muzzles, aimPoint) {
    for (const origin of muzzles) {
      const dir = aimPoint.clone().sub(origin).normalize();
      const mesh = new THREE.Mesh(this.boltGeo, this.matCyanBolt);
      mesh.position.copy(origin);
      mesh.quaternion.setFromUnitVectors(forward, dir);
      this.scene.add(mesh);
      this.playerBolts.push({
        mesh,
        vel: dir.multiplyScalar(195),
        life: 1.35,
        damage: 14
      });
    }
  }

  fireMissileSalvo(shipPos, lockedTargets) {
    const count = lockedTargets.length;
    for (let i = 0; i < count; i++) {
      const target = lockedTargets[i];
      const side = i % 2 === 0 ? -1 : 1;
      const start = shipPos.clone().add(new THREE.Vector3(side * 1.4, -0.2 + (i % 3) * 0.25, 0.2));

      const mesh = new THREE.Mesh(this.missileGeo,this.matMissile);
      mesh.position.copy(start);
      const flare = new THREE.Sprite(this.flareMat);
      flare.position.z=.57; flare.scale.setScalar(.92);
      mesh.add(flare); this.scene.add(mesh);
      const trail = new RibbonTrail(this.scene,0xffb65b,.21,.36,23);
      trail.update(start,0);

      // Dramatic outward flare velocity before homing tightly inward!
      const initVel = new THREE.Vector3(
        side * (16 + (i % 3) * 7),
        (Math.random() - 0.35) * 14,
        -46
      );

      this.missiles.push({
        mesh,
        trail,
        vel: initVel,
        target,
        age: 0,
        life: 4.0,
        damage: 52
      });
    }
  }

  _fireEnemyBolt(origin, targetPos, speed = 64) {
    const dir = targetPos.clone().sub(origin).normalize();
    const mesh = new THREE.Mesh(this.enemyBoltGeo, this.matRedGlow);
    mesh.scale.set(0.85, 0.85, 2.8);
    mesh.position.copy(origin);
    mesh.quaternion.setFromUnitVectors(forward, dir);
    this.scene.add(mesh);

    this.enemyBolts.push({
      mesh,
      vel: dir.multiplyScalar(speed),
      life: 3.4
    });
  }

  spawnExplosion(pos, scale = 1.0, colorHex = 0xff8833) {
    const g = new THREE.Group();
    g.position.copy(pos);

    g.scale.setScalar(scale);
    if(scale<.6){
      // Cannon contacts stay tight enough to see the target under sustained fire.
      const mat=this.flareMat.clone(); mat.color.setHex(colorHex);
      const spark=new THREE.Sprite(mat);
      g.add(spark); this.scene.add(g);
      this.explosions.push({group:g,spark,age:0,dur:.16});
      return;
    }
    const flash=this.flashLights.reduce((a,b)=>a.remaining<b.remaining ? a : b);
    flash.light.position.copy(pos);
    flash.light.color.setHex(colorHex).lerp(new THREE.Color(0xffddac),.58);
    flash.power=160*scale*scale; flash.remaining=.24;
    flash.light.intensity=flash.power;

    const core=part(g,this.fireGeo,createFireballMaterial());
    core.material.uniforms.uSeed.value=Math.random()*63;
    const ring=part(g,this.shockGeo,new THREE.MeshBasicMaterial({
      color:colorHex,transparent:true,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending
    }));
    ring.rotation.set(.52+Math.random()*.48,Math.random()*.65,Math.random()*Math.PI);
    const count=Math.min(23,Math.round(8+scale*3));
    const shardMat=new THREE.MeshBasicMaterial({color:0xffedac,transparent:true,depthWrite:false});
    const shards=new THREE.InstancedMesh(this.shardGeo,shardMat,count);
    shards.frustumCulled=false;
    shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const debris=[];
    for(let i=0;i<count;i++){
      const v=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5)
        .normalize().multiplyScalar(3+Math.random()*5.4);
      debris.push({v,spin:Math.random()*8-4,size:.085+Math.random()*.15});
      shards.setColorAt(i,new THREE.Color(i%3 ? 0xff9748 : 0xffe9a1));
    }
    g.add(shards); this.scene.add(g);
    this.explosions.push({group:g,core,ring,shards,debris,age:0,dur:.79+scale*.13});
  }

  _removeExplosion(ex) {
    this.scene.remove(ex.group);
    if(ex.spark) { ex.spark.material.dispose(); return; }
    ex.core.material.dispose(); ex.ring.material.dispose(); ex.shards.material.dispose();
    ex.shards.dispose();
  }

  _removeEnemy(e) {
    this.scene.remove(e.mesh);
    for(const {path} of e.wakes) path.dispose();
  }

  _removeBoss() {
    const d=this.dreadnought;
    if(!d) return;
    const geometries=new Set();
    d.mesh.traverse(o=>{if(o.geometry) geometries.add(o.geometry);});
    for(const geo of geometries) geo.dispose();
    this.scene.remove(d.mesh);
    this.dreadnought=null;
  }

  _damageTarget(target, dmg, isMissile, callbacks) {
    if (!target.alive) return;
    // Capital armor absorbs light cannon hits. Salvos retain their anti-armor role.
    const capital = target.kind === 'turret' || target.kind === 'core';
    target.hp -= capital ? (isMissile ? 36 : 4) : dmg;
    const wp = this.getTargetWorldPos(target);

    if (target.hp <= 0) {
      target.alive = false;
      if (target.kind === 'turret') {
        target.mesh.visible = false;
        this.spawnExplosion(wp, 1.85, 0xffaa33);
        callbacks.onTargetDestroyed(target, isMissile);
      } else if (target.kind === 'core') {
        this.spawnExplosion(wp, 3.8, 0xff5522);
        this.dreadnought.alive = false;
        this.dreadnought.breakupAge = 0;
        callbacks.onBossDefeated(target, isMissile);
      } else {
        this._removeEnemy(target);
        this.spawnExplosion(wp, target.kind === 'gunship' ? 1.6 : 1.05, 0xff6633);
        callbacks.onTargetDestroyed(target, isMissile);
      }
    } else {
      this.spawnExplosion(wp, 0.32, isMissile ? 0xffb838 : 0x42f5ff);
      callbacks.onTargetHit(isMissile);
    }
  }

  reset() {
    for (const e of this.enemies) if(e.alive) this._removeEnemy(e);
    this._removeBoss();
    for(const b of [...this.playerBolts,...this.enemyBolts]) this.scene.remove(b.mesh);
    for(const m of this.missiles) {this.scene.remove(m.mesh); m.trail.dispose();}
    for(const ex of this.explosions) this._removeExplosion(ex);
    for(const f of this.flashLights) {f.remaining=0; f.light.intensity=0;}
    this.pendingFlights.length=0;

    this.enemies = [];
    this.dreadnought = null;
    this.playerBolts = [];
    this.enemyBolts = [];
    this.missiles = [];
    this.explosions = [];
  }

  update(dt, time, ship, isActive, callbacks) {
    const shipPos = ship.root.position;
    const tmp = new THREE.Vector3();

    const previous = new THREE.Vector3(), contact = new THREE.Vector3();
    const segment = new THREE.Line3();
    for(let i=this.pendingFlights.length-1;i>=0;i--) {
      const flight=this.pendingFlights[i];
      flight.delay-=dt;
      if(flight.delay<=0) {
        this._spawnEnemy(flight.kind,flight.index,flight.total);
        this.pendingFlights.splice(i,1);
      }
    }
    for(const flash of this.flashLights){
      flash.remaining=Math.max(0,flash.remaining-dt);
      flash.light.intensity=flash.power*(flash.remaining/.24)**2;
    }
    // 1. Update Enemy Fighters & Gunships
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }

      const tx = e.homeX + Math.sin(time * e.orbitSpeed + e.phase) * (e.kind === 'gunship' ? 5.5 : 8.5);
      const ty = e.homeY + Math.cos(time * e.orbitSpeed * 0.8 + e.phase) * 3.6;
      const tz = e.homeZ + Math.sin(time * 0.55 + e.phase) * 7.5;

      e.mesh.position.x += (tx - e.mesh.position.x) * Math.min(1, dt * 2.2);
      e.mesh.position.y += (ty - e.mesh.position.y) * Math.min(1, dt * 2.2);
      e.mesh.position.z += (tz - e.mesh.position.z) * Math.min(1, dt * .84);
      e.mesh.lookAt(shipPos.x, shipPos.y, shipPos.z + 10);
      e.mesh.rotation.z += Math.sin(time * e.orbitSpeed + e.phase) * 0.45;

      e.mesh.updateWorldMatrix(true,false);
      for(const {port,path} of e.wakes){
        tmp.copy(port).applyMatrix4(e.mesh.matrixWorld);
        path.update(tmp,dt,-12);
      }

      if (isActive) {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && e.mesh.position.z > -95) {
          this._fireEnemyBolt(e.mesh.position, shipPos, e.kind === 'gunship' ? 58 : 66);
          e.fireTimer = (e.kind === 'gunship' ? 1.55 : 2.15) + Math.random() * 1.3;
        }
      }
    }

    // 2. Update Dreadnought Boss
    if (this.dreadnought && this.dreadnought.alive) {
      const d = this.dreadnought;
      d.mesh.position.z += (d.targetZ - d.mesh.position.z) * Math.min(1, dt * .55);
      d.mesh.position.x = Math.sin(time * 0.28) * 6.5;
      d.mesh.position.y = 4.2 + Math.cos(time * 0.35) * 1.6;
      d.coreMesh.rotation.y += dt * 1.8;
      d.coreMesh.rotation.x += dt * 1.2;

      d.mesh.rotation.y=-.41+.115*Math.sin(time*.21);
      const localShip=d.mesh.worldToLocal(tmp.copy(shipPos));
      for(const t of d.turrets) if(t.alive) {
        t.mesh.rotation.y=Math.atan2(localShip.x-t.mesh.position.x,localShip.z-t.mesh.position.z);
      }
      if (isActive && d.mesh.position.z > -115) {
        for (const t of d.turrets) {
          if (!t.alive) continue;
          t.fireTimer -= dt;
          if (t.fireTimer <= 0) {
            tmp.set(t.alternate ? -.62 : .62,1.12,3.62);
            t.alternate=!t.alternate;
            this._fireEnemyBolt(t.mesh.localToWorld(tmp), shipPos, 56);
            t.fireTimer = 1.9 + Math.random() * 1.6;
          }
        }
      }
    }

    if(this.dreadnought && !this.dreadnought.alive) {
      const d=this.dreadnought, last=d.breakupAge;
      d.breakupAge+=dt;
      for(const [when,x,y,z,size] of [[.18,-14,2,4,2.6],[.36,12,1,-10,3.1],[.57,0,4,-8,3.5]]){
        if(last<when && d.breakupAge>=when) this.spawnExplosion(d.mesh.localToWorld(tmp.set(x,y,z)),size);
      }
      if(d.breakupAge>.78) this._removeBoss();
    }
    const targets = this.getLockableTargets();

    // 3. Update Player Laser Bolts
    for (let i = this.playerBolts.length - 1; i >= 0; i--) {
      const b = this.playerBolts[i];
      b.life -= dt;
      previous.copy(b.mesh.position);
      b.mesh.position.addScaledVector(b.vel, dt);
      segment.set(previous,b.mesh.position);

      let hit = false;
      for (const t of targets) {
        if (!t.alive) continue;
        this.getTargetWorldPos(t, tmp);
        if (segment.closestPointToPoint(tmp,true,contact).distanceToSquared(tmp) < (t.radius+.72)**2) {
          this._damageTarget(t, b.damage, false, callbacks);
          hit = true;
          break;
        }
      }

      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        this.playerBolts.splice(i, 1);
      }
    }

    // 4. Update Macross Homing Missiles
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.age += dt;
      m.life -= dt;

      // Retarget if original target died mid-flight
      if (!m.target || !m.target.alive) {
        m.target = targets.find((t) => t.alive) || null;
      }

      if (m.target && m.target.alive) {
        this.getTargetWorldPos(m.target, tmp);
        const desired = tmp.clone().sub(m.mesh.position).normalize().multiplyScalar(118);
        const turnRate = m.age < 0.22 ? 2.2 : 9.5;
        m.vel.lerp(desired, Math.min(1, dt * turnRate));
      }

      previous.copy(m.mesh.position);
      m.mesh.position.addScaledVector(m.vel, dt);
      const dir = m.vel.clone().normalize();
      m.mesh.quaternion.setFromUnitVectors(forward, dir);

      tmp.copy(m.mesh.position).addScaledVector(dir,-.58);
      m.trail.update(tmp,dt);
      segment.set(previous,m.mesh.position);

      let hit = false;
      if (m.target && m.target.alive) {
        this.getTargetWorldPos(m.target, tmp);
        if (segment.closestPointToPoint(tmp,true,contact).distanceToSquared(tmp) < (m.target.radius+1.35)**2) {
          this._damageTarget(m.target, m.damage, true, callbacks);
          hit = true;
        }
      }

      if (hit || m.life <= 0) {
        this.scene.remove(m.mesh);
        m.trail.dispose();
        this.missiles.splice(i, 1);
      }
    }

    // 5. Update Enemy Plasma Bolts
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const b = this.enemyBolts[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);

      if (isActive && b.mesh.position.distanceTo(shipPos) < 1.85) {
        if (ship.isRolling()) {
          // Deflected by barrel roll!
          b.vel.negate().multiplyScalar(1.3);
          this.spawnExplosion(b.mesh.position, 0.35, 0x3cf0ff);
        } else {
          this.scene.remove(b.mesh);
          this.enemyBolts.splice(i, 1);
          callbacks.onPlayerHit(14);
          continue;
        }
      }

      if (b.life <= 0 || b.mesh.position.z > 20) {
        this.scene.remove(b.mesh);
        this.enemyBolts.splice(i, 1);
      }
    }

    // 6. Update Explosions & Shockwave Rings
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.age += dt;
      const t = ex.age / ex.dur;
      if (t >= 1) {
        this._removeExplosion(ex);
        this.explosions.splice(i, 1);
        continue;
      }

      const expand=1-(1-t)**3;
      if(ex.spark) {
        ex.spark.scale.setScalar(2.5+expand*3);
        ex.spark.material.opacity=(1-t)**2;
        continue;
      }
      ex.core.scale.setScalar(.62+expand*2.06);
      ex.core.material.uniforms.uAge.value=t;
      ex.ring.scale.setScalar(.72+expand*4.4);
      ex.ring.material.opacity=(1-t)**2*.62;
      const dummy=this.fxDummy;
      for(let j=0;j<ex.debris.length;j++){
        const d=ex.debris[j];
        dummy.position.copy(d.v).multiplyScalar((1-Math.exp(-ex.age*1.8))/.98);
        dummy.rotation.set(j+ex.age*d.spin,j*.8-ex.age*d.spin*1.7,ex.age*d.spin*.6);
        dummy.scale.set(d.size*.62,d.size*.82,d.size*2.6).multiplyScalar(1-.65*t);
        dummy.updateMatrix(); ex.shards.setMatrixAt(j,dummy.matrix);
      }
      ex.shards.instanceMatrix.needsUpdate=true;
      ex.shards.material.opacity=1-t*t;
      ex.shards.material.color.setRGB(1,.94-.72*t,.74-.68*t);
    }
  }
}
