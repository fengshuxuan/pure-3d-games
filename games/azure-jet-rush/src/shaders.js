import * as THREE from 'three';

// kx, kz, vertical amplitude, angular velocity, horizontal displacement, phase.
const swells = [
  [0.075, 0.158, 0.34, 1.12, 0.48, 0.25],
  [-0.17, 0.092, 0.23, -1.35, 0.29, 2.3],
  [0.22, 0.31, 0.105, 1.79, 0.13, 1.25],
  [-0.41, 0.19, 0.058, 2.05, 0.065, 4.7]
];
const waves = swells.map(([kx, kz, a, w, q, phase]) => {
  const k = Math.hypot(kx, kz);
  return { kx, kz, a, w, dx: q * kx / k, dz: q * kz / k, phase };
});

export function sampleWaveHeight(x, z, scroll, time) {
  const worldZ = z - scroll;
  let px = x, pz = worldZ;
  // Recover the undisturbed Gerstner coordinate at this exact world X/Z.
  for (let i = 0; i < 3; i++) {
    let dx = 0, dz = 0;
    for (const wave of waves) {
      const c = Math.cos(px * wave.kx + pz * wave.kz + wave.w * time + wave.phase);
      dx += wave.dx * c;
      dz += wave.dz * c;
    }
    px = x - dx;
    pz = worldZ - dz;
  }
  let height = 0;
  for (const wave of waves) height += wave.a * Math.sin(px * wave.kx + pz * wave.kz + wave.w * time + wave.phase);
  return height;
}

const gerstnerGLSL = `
  void swell(vec2 p, float time, vec2 k, float a, float w, vec2 drift, float phase,
             inout vec3 pos, inout vec3 tx, inout vec3 tz) {
    float f = dot(p, k) + time * w + phase;
    vec2 sc = vec2(sin(f), cos(f));
    pos += vec3(drift.x * sc.y, a * sc.x, drift.y * sc.y);
    vec3 slope = vec3(-drift.x * sc.x, a * sc.y, -drift.y * sc.x);
    tx += slope * k.x;
    tz += slope * k.y;
  }
  void waterSurface(inout vec3 pos, float scroll, float time, out vec3 normal) {
    vec2 p = pos.xz - vec2(0.0, scroll);
    vec3 tx = vec3(1,0,0), tz = vec3(0,0,1);
    ${waves.map(v => `swell(p,time,vec2(${v.kx},${v.kz}),${v.a},${v.w},vec2(${v.dx.toFixed(7)},${v.dz.toFixed(7)}),${v.phase},pos,tx,tz);`).join('\n')}
    normal = normalize(cross(tz,tx));
  }`;

const noiseGLSL = `
  float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float waterNoise(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
               mix(hash21(i+vec2(0,1)),hash21(i+1.0),f.x),f.y);
  }`;

export function createTropicalSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(0x0c63c4) },
      uMid: { value: new THREE.Color(0x46b5f0) },
      uHorizon: { value: new THREE.Color(0xbceeff) },
      uSunDir: { value: new THREE.Vector3(0.38, 0.36, -0.85).normalize() },
      uSunColor: { value: new THREE.Color(0xfff4d2) },
      uCloudLight: { value: new THREE.Color(0xffffff) },
      uCloudShade: { value: new THREE.Color(0x88b8d8) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uCloudLight;
      uniform vec3 uCloudShade;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.25, h));
        col = mix(col, uZenith, smoothstep(0.22, 0.78, h));

        // Sun glow & tropical atmospheric scattering
        float sDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sDot, 8.0) * 0.34;
        col += uSunColor * pow(sDot, 64.0) * 0.65;
        col += uSunColor * smoothstep(0.9978, 0.9994, sDot) * 1.65;

        // Towering tropical cumulus clouds
        if (d.y > 0.015) {
          vec2 cuv = d.xz / (d.y + 0.16) * 0.45 + vec2(uTime * 0.008, -uTime * 0.005);
          float c1 = fbm(cuv * 2.4);
          float c2 = fbm(cuv * 5.2 + 2.3);
          float cloud = smoothstep(0.42, 0.75, c1 * 0.72 + c2 * 0.28);
          float fade = smoothstep(0.015, 0.14, d.y) * (1.0 - smoothstep(0.30, 0.91, d.y));
          vec3 cCol = mix(uCloudShade, uCloudLight, smoothstep(0.38, 0.78, c1 + pow(sDot, 3.0) * 0.4));
          col = mix(col, cCol, cloud * fade * 0.78);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}


export const WAKE_SAMPLES = 12;
export const WAKE_STEP = 3;

export function createTropicalOceanMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: {value: 0}, uScroll: {value: 0}, uTurbo: {value: 0},
      uSunDir: {value: new THREE.Vector3()}, uSunColor: {value: new THREE.Color()},
      uDeepCol: {value: new THREE.Color()}, uShallowCol: {value: new THREE.Color()},
      uSssCol: {value: new THREE.Color()}, uSkyHorizon: {value: new THREE.Color()},
      uFogColor: {value: new THREE.Color()}, uFogDensity: {value: 0.003},
      uWake: {value: Array.from({length: WAKE_SAMPLES}, () => new THREE.Vector2())},
      uRivals: {value: [new THREE.Vector3(), new THREE.Vector3()]},
      uLanding: {value: new THREE.Vector4(0,0,-20,0)}
    },
    vertexShader: `
      uniform float uTime, uScroll;
      varying vec3 vWorld, vWaveNormal;
      ${gerstnerGLSL}
      void main() {
        vec3 p=(modelMatrix*vec4(position,1)).xyz;
        waterSurface(p,uScroll,uTime,vWaveNormal);
        vWorld=p;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1);
      }`,
    fragmentShader: `
      uniform float uTime, uScroll, uTurbo, uFogDensity;
      uniform vec3 uSunDir, uSunColor, uSkyHorizon, uDeepCol, uShallowCol, uSssCol, uFogColor;
      uniform vec2 uWake[${WAKE_SAMPLES}];
      uniform vec3 uRivals[2];
      uniform vec4 uLanding;
      varying vec3 vWorld, vWaveNormal;
      ${noiseGLSL}
      float kelvin(vec2 rel,float grain) {
        if(rel.y<0.0 || rel.y>32.0) return 0.0;
        float d=rel.y, x=abs(rel.x);
        float arm=x-0.65-d*0.355;
        float edge=abs(arm+(grain-.5)*(.19+.022*d));
        float ridge=exp(-edge*edge/(.027+.009*d));
        float cusp=.5+.5*cos(5.2*x-2.6*d+grain*4.5);
        float inside=(1.0-smoothstep(-.8,.13,arm))*exp(-.12*d);
        return (ridge*(.48+.52*cusp)+inside*pow(cusp,5.0)*.66)
          *(1.0-smoothstep(13.0,32.0,d))*smoothstep(0.0,1.0,d);
      }
      void main() {
        vec2 p=vWorld.xz-vec2(0,uScroll);
        float t=uTime;
        vec3 V=normalize(cameraPosition-vWorld);
        float dist=distance(cameraPosition,vWorld);
        float fine=1.0-smoothstep(25.0,135.0,dist);
        float broad=waterNoise(p*.39+vec2(t*.24,-t*.21));
        float grain=waterNoise(p*2.1+vec2(-t*.58,t*.36));
        vec2 rip=vec2(cos(dot(p,vec2(1.4,2.9))+t*2.1+broad*3.0),
                      sin(dot(p,vec2(-2.6,1.65))-t*2.4+broad*4.0))*.053;
        rip+=fine*.032*vec2(sin(dot(p,vec2(5.6,4.3))+grain*5.0+t*3.6),
                             cos(dot(p,vec2(3.2,-7.4))+grain*3.0-t*3.2));
        vec3 N=normalize(vWaveNormal+vec3(rip.x,0,rip.y));
        float bank=smoothstep(9.0,36.0,abs(p.x)+4.5*sin(p.y*.068));
        float depth=mix(12.0,1.25,bank)+1.3*broad;
        vec3 trans=exp(-depth*vec3(.30,.145,.072));
        vec3 water=mix(uDeepCol,uShallowCol,trans);
        float folds=.5+.5*sin(2.6*p.x+1.08*p.y+3.0*broad+t*.7);
        float veins=1.0-smoothstep(.018,.14,abs(folds-(.5+.46*sin(p.y*1.45-p.x*1.1+grain+t*.6))));
        water+=uShallowCol*veins*bank*.26*fine;
        float backlight=.28+.72*max(dot(-V,uSunDir),0.0);
        float crest=smoothstep(.03,.64,vWorld.y);
        water+=uSssCol*(crest*.29+.028)*backlight;
        float fres=.045+.64*pow(1.0-max(dot(N,V),0.0),4.3);
        vec3 sky=mix(uDeepCol*.85,uSkyHorizon,.34+.28*broad);
        vec3 col=mix(water,sky,fres);
        float ndh=max(dot(N,normalize(V+uSunDir)),0.0);
        col+=uSunColor*(.19*pow(ndh,42.0)+1.75*pow(ndh,mix(135.0,400.0,fine)));
        float foam=0.0;
        float tail=vWorld.z-1.05;
        if(tail>0.0 && tail<32.0) {
          float f=tail/${WAKE_STEP.toFixed(1)};
          int j=int(floor(f));
          vec2 track=mix(uWake[j],uWake[j+1],fract(f));
          foam=kelvin(vec2(vWorld.x-track.x,tail),grain)*track.y;
          float core=exp(-abs(vWorld.x-track.x)*3.2-tail*.36);
          col+=vec3(.012,.19,.22)*uTurbo*track.y*core;
        }
        for(int i=0;i<2;i++){
          vec2 rel=vWorld.xz-uRivals[i].xy-vec2(0,1.0);
          rel.x-=rel.y*uRivals[i].z;
          foam=max(foam,.62*kelvin(rel*1.15,grain));
        }
        float lace=.35+.65*smoothstep(.12,.58,abs(sin(10.0*broad+grain*7.0)));
        float age=t-uLanding.z;
        if(age>=0.0 && age<1.1) {
          float r=length((p-uLanding.xy)*vec2(1,.84));
          float front=r-.6-age*(5.2+uLanding.w);
          foam=max(foam,(exp(-14.0*abs(front))+.48*exp(-11.0*abs(front+.46)))
                *(1.0-smoothstep(.12,1.1,age))*lace);
        }
        foam=max(foam*lace,.19*smoothstep(.51,.72,vWorld.y)*smoothstep(.52,.84,grain));
        col=mix(col,vec3(.69,.91,.92),clamp(foam,0.0,.88));
        float fog=1.0-exp(-pow(dist*uFogDensity,2.0));
        gl_FragColor=vec4(mix(col,uFogColor,min(.95,fog)),1);
      }`
  });
}

export function createSurfMaterial(clock, scroll) {
  return new THREE.ShaderMaterial({
    uniforms: {uTime: clock, uScroll: scroll}, transparent:true, depthWrite:false,
    side:THREE.DoubleSide, forceSinglePass:true,
    vertexShader:`
      uniform float uTime,uScroll;
      varying vec2 vUv;
      ${gerstnerGLSL}
      void main(){
        vUv=uv;
        vec3 p=(modelMatrix*vec4(position,1)).xyz;
        p.y=.047;
        vec3 n; waterSurface(p,uScroll,uTime,n);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1);
      }`,
    fragmentShader:`
      uniform float uTime;
      varying vec2 vUv;
      ${noiseGLSL}
      void main(){
        float a=vUv.x*6.2831853;
        vec2 circle=vec2(cos(a),sin(a));
        float n=waterNoise(circle*10.0+vUv.y*2.0-uTime*.42);
        float band=abs(fract(vUv.y*2.3+n*.8-uTime*.44)-.45);
        float froth=(1.0-smoothstep(.045,.23,band))*smoothstep(.12,.62,n);
        float alpha=froth*sin(vUv.y*3.14159)*.76;
        gl_FragColor=vec4(.71,.92,.91,alpha);
      }`
  });
}

export function createWaterfallShaderMaterial(clock) {
  return new THREE.ShaderMaterial({
    uniforms:{uTime:clock}, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    vertexShader:`
      varying vec2 vUv; varying float vDepth;
      void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1);
        vDepth=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader:`
      uniform float uTime;
      varying vec2 vUv; varying float vDepth;
      ${noiseGLSL}
      void main(){
        float t=uTime, x=vUv.x, y=vUv.y;
        float r=waterNoise(vec2(x*17.0,y*3.5+t*2.7));
        float strands=waterNoise(vec2(x*48.0+r,y*6.0+t*4.8));
        float edge=smoothstep(.01,.19,min(x,1.0-x)+.055*r);
        float opacity=edge*(.36+.40*r+.22*strands)*(1.0-smoothstep(110.0,300.0,vDepth)*.52);
        gl_FragColor=vec4(mix(vec3(.17,.62,.68),vec3(.86,.96,.94),r*.6+strands*.48),opacity);
      }`
  });
}
