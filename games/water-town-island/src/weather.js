import * as THREE from 'three';
import { createSkyMaterial } from './shaders.js';

export const MOODS = {
  morning: {
    label: '朝霞 · 晨雾',
    skyZenith: 0x4b778b,
    skyMid: 0x9ac1bf,
    skyHorizon: 0xf4d2b2,
    sunDir: [0.55, 0.28, -0.78],
    sunColor: 0xffe4b3,
    sunStrength: 1.0,
    cloudOpacity: 0.45,
    fogColor: 0xc9d7cf,
    fogDensity: 0.0085,
    dirColor: 0xfff0d4,
    dirIntensity: 2.3,
    hemiSky: 0xaed2d6,
    hemiGround: 0x4f5a4f,
    hemiIntensity: 1.0,
    lanternLightIntensity: 0.0,
    windowGlow: 0.35,
    cloudColor: 0xf9f3ea,
    waterShallow: 0x5aa69b,
    waterDeep: 0x1e5a63,
    rainIntensity: 0.0,
    waterfallTint: 0xcff3ee,
    bloomStrength: 0.28,
    exposure: 1.02
  },
  rain: {
    label: '烟雨 · 江南',
    skyZenith: 0x22303c,
    skyMid: 0x455a69,
    skyHorizon: 0x7b909a,
    sunDir: [0.25, 0.55, -0.75],
    sunColor: 0xcde0ea,
    sunStrength: 0.25,
    cloudOpacity: 0.68,
    fogColor: 0x627782,
    fogDensity: 0.0135,
    dirColor: 0xb9d0df,
    dirIntensity: 1.2,
    hemiSky: 0x7892a3,
    hemiGround: 0x2c3940,
    hemiIntensity: 0.85,
    lanternLightIntensity: 4.3,
    windowGlow: 0.92,
    cloudColor: 0x99adb8,
    waterShallow: 0x3b6c72,
    waterDeep: 0x16343c,
    rainIntensity: 1.0,
    waterfallTint: 0xa8d4dc,
    bloomStrength: 0.16,
    exposure: 0.96
  },
  sunset: {
    label: '落日 · 熔金',
    skyZenith: 0x2b2442,
    skyMid: 0xb6838b,
    skyHorizon: 0xf5b877,
    sunDir: [-0.62, 0.16, -0.76],
    sunColor: 0xffb35c,
    sunStrength: 1.35,
    cloudOpacity: 0.55,
    fogColor: 0xc29d99,
    fogDensity: 0.008,
    dirColor: 0xffc897,
    dirIntensity: 2.05,
    hemiSky: 0xdce9ee,
    hemiGround: 0x939d98,
    hemiIntensity: 1.24,
    lanternLightIntensity: 5.0,
    windowGlow: 1.02,
    cloudColor: 0xe9cfc0,
    waterShallow: 0x428e83,
    waterDeep: 0x104a52,
    rainIntensity: 0.0,
    waterfallTint: 0xe4eee5,
    bloomStrength: 0.18,
    exposure: 1.0
  },
  snow: {
    label: '雪夜 · 华灯',
    skyZenith: 0x0b1224,
    skyMid: 0x16243d,
    skyHorizon: 0x2c425f,
    sunDir: [0.42, 0.42, -0.8],
    sunColor: 0xcde3ff,
    sunStrength: 0.65,
    cloudOpacity: 0.38,
    fogColor: 0x1c2b42,
    fogDensity: 0.0115,
    dirColor: 0x9ec0e8,
    dirIntensity: 1.45,
    hemiSky: 0x9bb2cd,
    hemiGround: 0x526075,
    hemiIntensity: 0.87,
    lanternLightIntensity: 6.5,
    windowGlow: 1.22,
    cloudColor: 0x5d7491,
    waterShallow: 0x204056,
    waterDeep: 0x0c1b2c,
    rainIntensity: 0.0,
    waterfallTint: 0x9ec6e0,
    bloomStrength: 0.17,
    exposure: 0.95
  }
};

function createSoftCircleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.16)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class WeatherSystem {
  constructor(scene, lights, bloomPass, renderer) {
    this.scene = scene;
    this.lights = lights;
    this.bloomPass = bloomPass;
    this.renderer = renderer;
    this.currentMood = null;

    this.skyMat = createSkyMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), this.skyMat);
    skyDome.frustumCulled = false;
    scene.add(skyDome);
    this.environmentScene = new THREE.Scene();
    this.environmentScene.add(skyDome.clone());
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.environmentTarget = null;

    this.circleTex = createSoftCircleTexture();
    this._buildRain();
    this._buildSnow();
    this._buildAmbienceMotes();
  }

  _buildRain() {
    this.rainCount = 650;
    const pos = new Float32Array(this.rainCount * 2 * 3);
    this.rainSpeed = new Float32Array(this.rainCount);
    for (let i = 0; i < this.rainCount; i++) {
      const x = (Math.random() - 0.5) * 38;
      const y = Math.random() * 24 - 2;
      const z = (Math.random() - 0.5) * 38;
      this.rainSpeed[i] = 16 + Math.random() * 8;
      const idx = i * 6;
      pos[idx] = x;
      pos[idx + 1] = y;
      pos[idx + 2] = z;
      pos[idx + 3] = x - 0.22;
      pos[idx + 4] = y - 1.1;
      pos[idx + 5] = z + 0.12;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xd4e8f2,
      transparent: true,
      opacity: 0.36,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.layers.set(1);
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  _buildSnow() {
    this.snowCount = 460;
    const pos = new Float32Array(this.snowCount * 3);
    this.snowPhase = new Float32Array(this.snowCount);
    for (let i = 0; i < this.snowCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 36;
      pos[i * 3 + 1] = Math.random() * 22 - 2;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 36;
      this.snowPhase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf4f9ff,
      map: this.circleTex,
      size: 0.28,
      transparent: true,
      opacity: 0.85,
      alphaTest: 0.01,
      depthWrite: false
    });
    this.snowPoints = new THREE.Points(geo, mat);
    this.snowPoints.layers.set(1);
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);
  }

  _buildAmbienceMotes() {
    // Drifting blossom petals (morning/sunset) or golden fireflies (snow/rain night)
    this.moteCount = 46;
    const pos = new Float32Array(this.moteCount * 3);
    this.motePhase = new Float32Array(this.moteCount);
    for (let i = 0; i < this.moteCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * 12.5;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.5 + Math.random() * 6.5;
      pos[i * 3 + 2] = Math.sin(a) * r;
      this.motePhase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.moteMat = new THREE.PointsMaterial({
      color: 0xffd7b0,
      map: this.circleTex,
      size: 0.26,
      transparent: true,
      opacity: 0.72,
      alphaTest: 0.01,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.motes = new THREE.Points(geo, this.moteMat);
    this.motes.layers.set(1);
    this.scene.add(this.motes);
  }

  setMood(name, builder) {
    const mood = MOODS[name];
    if (!mood || this.currentMood === name) return;
    this.currentMood = name;

    const sunVec = new THREE.Vector3(...mood.sunDir).normalize();
    this.skyMat.uniforms.uZenith.value.setHex(mood.skyZenith);
    this.skyMat.uniforms.uMid.value.setHex(mood.skyMid);
    this.skyMat.uniforms.uHorizon.value.setHex(mood.skyHorizon);
    this.skyMat.uniforms.uSunDir.value.copy(sunVec);
    this.skyMat.uniforms.uSunColor.value.setHex(mood.sunColor);
    this.skyMat.uniforms.uSunStrength.value = mood.sunStrength;
    this.skyMat.uniforms.uCloudOpacity.value = mood.cloudOpacity;
    this.skyMat.uniforms.uSea.value.setHex(mood.cloudColor);
    const previous = this.environmentTarget;
    this.environmentTarget = this.pmrem.fromScene(this.environmentScene, 0, 0.1, 300);
    this.scene.environment = this.environmentTarget.texture;
    this.scene.environmentIntensity = name === 'snow' ? 0.64 : 0.83;
    if (previous) previous.dispose();

    this.scene.fog.color.setHex(mood.fogColor);
    this.scene.fog.density = mood.fogDensity;

    this.lights.dir.color.setHex(mood.dirColor);
    this.lights.dir.intensity = mood.dirIntensity;
    this.lights.dir.position.copy(sunVec).multiplyScalar(28);

    this.lights.hemi.color.setHex(mood.hemiSky);
    this.lights.hemi.groundColor.setHex(mood.hemiGround);
    this.lights.hemi.intensity = mood.hemiIntensity;

    this.lights.villageGlow.intensity = mood.lanternLightIntensity;

    this.bloomPass.strength = mood.bloomStrength;
    this.renderer.toneMappingExposure = mood.exposure;

    this.rainLines.visible = name === 'rain';
    this.snowPoints.visible = name === 'snow';

    if (name === 'snow' || name === 'sunset') {
      this.moteMat.color.setHex(0xffc966);
      this.moteMat.size = 0.13;
      this.moteMat.opacity = 0.58;
    } else if (name === 'morning') {
      this.moteMat.color.setHex(0xffd0dc);
      this.moteMat.size = 0.15;
      this.moteMat.opacity = 0.62;
    } else {
      this.moteMat.color.setHex(0xffc078);
      this.moteMat.size = 0.22;
      this.moteMat.opacity = 0.45;
    }

    builder.applyMoodMaterials(mood, name === 'snow');
    builder.waterMat.uniforms.uSunDir.value.copy(sunVec);
  }

  update(dt, time) {
    this.skyMat.uniforms.uTime.value = time;

    if (this.rainLines.visible) {
      const pos = this.rainLines.geometry.attributes.position;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        let x = pos.array[idx] - 2.2 * dt;
        let y = pos.array[idx + 1] - this.rainSpeed[i] * dt;
        let z = pos.array[idx + 2] + 0.8 * dt;
        if (y < -4) {
          x = (Math.random() - 0.5) * 36;
          y = 18 + Math.random() * 6;
          z = (Math.random() - 0.5) * 36;
        }
        pos.array[idx] = x;
        pos.array[idx + 1] = y;
        pos.array[idx + 2] = z;
        pos.array[idx + 3] = x - 0.18;
        pos.array[idx + 4] = y - 1.05;
        pos.array[idx + 5] = z + 0.08;
      }
      pos.needsUpdate = true;
    }

    if (this.snowPoints.visible) {
      const pos = this.snowPoints.geometry.attributes.position;
      for (let i = 0; i < this.snowCount; i++) {
        const idx = i * 3;
        const ph = this.snowPhase[i];
        pos.array[idx] += Math.sin(time * 0.9 + ph) * 0.55 * dt;
        pos.array[idx + 1] -= (1.55 + (i % 5) * 0.25) * dt;
        pos.array[idx + 2] += Math.cos(time * 0.8 + ph) * 0.45 * dt;
        if (pos.array[idx + 1] < -5) {
          pos.array[idx] = (Math.random() - 0.5) * 34;
          pos.array[idx + 1] = 17 + Math.random() * 5;
          pos.array[idx + 2] = (Math.random() - 0.5) * 34;
        }
      }
      pos.needsUpdate = true;
    }

    // Gentle firefly / blossom petal drift
    const mpos = this.motes.geometry.attributes.position;
    for (let i = 0; i < this.moteCount; i++) {
      const idx = i * 3;
      const ph = this.motePhase[i];
      mpos.array[idx] += Math.sin(time * 0.6 + ph) * 0.32 * dt;
      mpos.array[idx + 1] += Math.cos(time * 0.85 + ph) * 0.18 * dt;
      mpos.array[idx + 2] += Math.cos(time * 0.5 + ph * 1.3) * 0.32 * dt;
    }
    mpos.needsUpdate = true;
  }
}
