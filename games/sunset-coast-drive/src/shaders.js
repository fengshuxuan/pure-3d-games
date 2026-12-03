import * as THREE from 'three';
import { canvasMap } from './textures.js';

export const MOODS = {
  sunset: {
    id: 'sunset',
    label: '黄金落日',
    sunDir: new THREE.Vector3(0.68, 0.145, -0.71).normalize(),
    skyZenith: new THREE.Color('#253767'),
    skyMid: new THREE.Color('#8c6985'),
    skyHorizon: new THREE.Color('#f6ae7d'),
    sunColor: new THREE.Color('#fff2cf'),
    sunGlow: new THREE.Color('#ff7b29'),
    fogColor: new THREE.Color('#d9865b'),
    fogDensity: 0.00105,
    sunLightColor: new THREE.Color('#ffb978'),
    sunLightIntensity: 3.1,
    hemiSky: new THREE.Color('#b6c3df'),
    hemiGround: new THREE.Color('#655044'),
    hemiIntensity: 1.15,
    oceanDeep: new THREE.Color('#0b243b'),
    oceanShallow: new THREE.Color('#1b6d7c'),
    oceanSkyReflect: new THREE.Color('#708797'),
    exposure: 1.12,
    tunnelExposure: 1.48,
    headlightsAuto: false,
    envZenith: '#1a3663',
    envMid: '#7d4d68',
    envHorizon: '#ff9652',
    envSea: '#2d475e',
    envGround: '#1a1b24',
    envSunY: 0.43,
    envSunGlow: 'rgba(255, 146, 72, 0.85)'
  },
  noon: {
    id: 'noon',
    label: '湛蓝晴海',
    sunDir: new THREE.Vector3(0.42, 0.62, -0.66).normalize(),
    skyZenith: new THREE.Color('#1257a8'),
    skyMid: new THREE.Color('#4aa3df'),
    skyHorizon: new THREE.Color('#c8e8fa'),
    sunColor: new THREE.Color('#fffdf2'),
    sunGlow: new THREE.Color('#ffe9b8'),
    fogColor: new THREE.Color('#a8d6ee'),
    fogDensity: 0.00072,
    sunLightColor: new THREE.Color('#fff6e5'),
    sunLightIntensity: 3.3,
    hemiSky: new THREE.Color('#9bd3ff'),
    hemiGround: new THREE.Color('#5a5449'),
    hemiIntensity: 1.25,
    oceanDeep: new THREE.Color('#084168'),
    oceanShallow: new THREE.Color('#29ab9c'),
    oceanSkyReflect: new THREE.Color('#8cd2fa'),
    exposure: 1.06,
    tunnelExposure: 1.42,
    headlightsAuto: false,
    envZenith: '#1357a8',
    envMid: '#52ace4',
    envHorizon: '#d6eefb',
    envSea: '#186d94',
    envGround: '#3d3a34',
    envSunY: 0.25,
    envSunGlow: 'rgba(255, 244, 210, 0.78)'
  },
  twilight: {
    id: 'twilight',
    label: '暮色微醺',
    sunDir: new THREE.Vector3(0.72, 0.045, -0.69).normalize(),
    skyZenith: new THREE.Color('#090f24'),
    skyMid: new THREE.Color('#28254c'),
    skyHorizon: new THREE.Color('#c8545c'),
    sunColor: new THREE.Color('#ffd3a8'),
    sunGlow: new THREE.Color('#e84852'),
    fogColor: new THREE.Color('#342a46'),
    fogDensity: 0.00125,
    sunLightColor: new THREE.Color('#ff8466'),
    sunLightIntensity: 1.75,
    hemiSky: new THREE.Color('#6a649e'),
    hemiGround: new THREE.Color('#191a28'),
    hemiIntensity: 0.85,
    oceanDeep: new THREE.Color('#061224'),
    oceanShallow: new THREE.Color('#133552'),
    oceanSkyReflect: new THREE.Color('#534867'),
    exposure: 1.18,
    tunnelExposure: 1.46,
    headlightsAuto: true,
    envZenith: '#0a1026',
    envMid: '#2d2952',
    envHorizon: '#c95760',
    envSea: '#162138',
    envGround: '#0d0f18',
    envSunY: 0.48,
    envSunGlow: 'rgba(236, 86, 86, 0.78)'
  }
};

export const MOOD_ORDER = ['sunset', 'noon', 'twilight'];

// Bake periodic FBM once. Cloud lighting then needs only two volume reads per slab.
let weatherMaps;
function getWeatherMaps() {
  if (weatherMaps) return weatherMaps;
  let seed = 12745219;
  const random = () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const grids = [4,8,16,32].map(n => Float32Array.from({length:n*n*n},random));
  function noise(x,y,z,octave) {
    const n = 4 << octave, mask = n-1, grid = grids[octave];
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const ease = f => f*f*(3-2*f);
    const fx=ease(x-ix), fy=ease(y-iy), fz=ease(z-iz);
    let sum=0;
    for(let k=0;k<2;k++) for(let j=0;j<2;j++) {
      const row = (((iz+k)&mask)*n + ((iy+j)&mask))*n;
      const v = grid[row+(ix&mask)]*(1-fx) + grid[row+((ix+1)&mask)]*fx;
      sum += v * (j ? fy : 1-fy) * (k ? fz : 1-fz);
    }
    return sum;
  }
  function fbm(x,y,z) {
    let v=0;
    for(let o=0;o<4;o++) {
      const n=4<<o;
      v+=noise(x*n,y*n,z*n,o)*(.55/(2**o));
    }
    return v;
  }
  const n=64, volume=new Uint8Array(n*n*n);
  for(let z=0;z<n;z++) for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    volume[(z*n+y)*n+x]=Math.round(255*Math.min(1,fbm(x/n,y/n,z/n)));
  }
  const cloud=new THREE.Data3DTexture(volume,n,n,n);
  cloud.format=THREE.RedFormat;
  cloud.wrapS=cloud.wrapT=cloud.wrapR=THREE.RepeatWrapping;
  cloud.magFilter=cloud.minFilter=THREE.LinearFilter;
  cloud.needsUpdate=true;

  const size=256, field=new Float32Array(size*size), pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) field[y*size+x]=fbm(x/size,y/size,.37);
  // R stores height. GB store its periodic gradient, so both normals and density mip cleanly.
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const k=y*size+x;
    const dx=field[y*size+((x+1)%size)]-field[y*size+((x+size-1)%size)];
    const dy=field[((y+1)%size)*size+x]-field[((y+size-1)%size)*size+x];
    pixels[4*k]=Math.min(255,255*field[k]);
    pixels[4*k+1]=THREE.MathUtils.clamp(128+dx*2000,0,255);
    pixels[4*k+2]=THREE.MathUtils.clamp(128+dy*2000,0,255);
    pixels[4*k+3]=255;
  }
  const noiseMap=new THREE.DataTexture(pixels,size,size);
  noiseMap.wrapS=noiseMap.wrapT=THREE.RepeatWrapping;
  noiseMap.minFilter=THREE.LinearMipmapLinearFilter;
  noiseMap.magFilter=THREE.LinearFilter;
  noiseMap.generateMipmaps=true;
  noiseMap.needsUpdate=true;
  weatherMaps={cloud,noiseMap};
  return weatherMaps;
}

const safeDirection = /* glsl */ `
  vec3 unitDir(vec3 v) { return v * inversesqrt(max(dot(v,v), 0.00000001)); }
`;
const atmosphere = /* glsl */ `
  uniform vec3 uZenith, uMid, uHorizon, uSunDir, uSunColor;
  uniform sampler2D uNoise;
  uniform highp sampler3D uCloud;
  uniform float uTime;
  vec3 clearSky(vec3 ray) {
    float h=max(ray.y,0.0), mu=clamp(dot(ray,uSunDir),-1.0,1.0);
    float airMass=1.0/(h+.09);
    float rayleigh=.75*(1.0+mu*mu);
    float horizon=1.0-exp(-.17*airMass);
    vec3 air=mix(uZenith,uMid,exp(-3.7*h));
    air=mix(air,uHorizon,clamp(horizon*horizon*(.88+.12*rayleigh),0.0,1.0));
    // Henyey–Greenstein forward lobe, g = 0.76.
    float mie=.4224/pow(max(1.5776-1.52*mu,.0001),1.5);
    return air+uSunColor*min(.68,mie*.024)*(.6+.4*horizon);
  }
  vec3 cloudPoint(vec3 ray,float layer) {
    vec2 wind=vec2(.00041,-.00015)*uTime;
    vec2 p=ray.xz*(.40+.085*layer)/max(.08,ray.y+.045)+wind;
    return vec3(p.x,.29+layer*.23,p.y);
  }
  float billows(vec3 p,float layer) {
    float profile=.085*abs(2.0*layer-1.0);
    return smoothstep(.47+profile,.68+profile,texture(uCloud,p).r);
  }
`;

export function createSkyDome(mood) {
  const geo = new THREE.SphereGeometry(2800, 48, 32);
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: mood.sunDir.clone() },
    uNoise: { value: getWeatherMaps().noiseMap },
    uCloud: { value: getWeatherMaps().cloud },
    uZenith: { value: mood.skyZenith.clone() },
    uMid: { value: mood.skyMid.clone() },
    uHorizon: { value: mood.skyHorizon.clone() },
    uSunColor: { value: mood.sunColor.clone() },
    uSunGlow: { value: mood.sunGlow.clone() }
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = position;
        vec4 clip = projectionMatrix * viewMatrix * wp;
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunGlow;
      varying vec3 vWorldDir;
      ${safeDirection}
      ${atmosphere}
      void main() {
        vec3 dir=unitDir(vWorldDir);
        float h=dir.y, mu=clamp(dot(dir,uSunDir),0.0,1.0);
        vec3 col=clearSky(dir);
        col+=uSunGlow*(.28*pow(max(mu,.0001),110.0));
        float sunDisc=smoothstep(.999966,.999991,mu);
        col+=uSunColor*(sunDisc*5.0+.54*pow(max(mu,.0001),1550.0));
        if(h>.025) {
          vec2 sheet=dir.xz/(h+.12);
          vec2 wind=mat2(.89,.46,-.46,.89)*sheet;
          vec2 uv=wind*vec2(.26,1.35)+vec2(.0001*uTime,.32);
          float strands=texture2D(uNoise,uv+vec2(0.0,.11*texture2D(uNoise,uv*.43).r)).r;
          float veil=smoothstep(.51,.76,strands)*smoothstep(.15,.55,h);
          col=mix(col,uHorizon*.35+uSunColor*.65,veil*.24);
          float band=smoothstep(.025,.105,h)*(1.0-smoothstep(.43,.80,h));
          if(band>.001) {
            vec3 cloudLight=vec3(0.0);
            float transmit=1.0;
            for(int i=0;i<5;i++){
              float layer=(float(i)+.5)/5.0;
              vec3 p=cloudPoint(dir,layer);
              float density=billows(p,layer);
              float ahead=billows(p+uSunDir*.075,layer+uSunDir.y*.3);
              float lit=clamp(.17+.52*layer+.90*(density-ahead),0.0,1.0);
              vec3 shadow=.34*uMid+.24*uHorizon;
              vec3 light=mix(uHorizon,uSunColor,.72)*(.96+.15*mu);
              float alpha=(1.0-exp(-1.25*density))*band;
              cloudLight+=transmit*alpha*mix(shadow,light,lit);
              transmit*=1.0-alpha;
            }
            col=col*transmit+cloudLight;
          }
        }
        // Detached volcanic ridgelines merge into marine haze at their base.
        float a=dot(dir.xz,dir.xz)>.000001 ? atan(dir.z,dir.x) : 0.0;
        float island=max(0.0,cos(a-1.42)-.84)*.24+max(0.0,cos(a+.74)-.95)*.45;
        float ridge=island*(.66+.16*sin(17.0*a)+.11*sin(39.0*a)+.055*cos(81.0*a));
        float relief=smoothstep(.0008,.003,ridge)*(1.0-smoothstep(ridge-.001,ridge+.001,h));
        vec3 distant=mix(uHorizon,uMid*.58,.40+.16*smoothstep(0.0,.03,h));
        col=mix(col,distant,relief*smoothstep(-.012,.003,h)*.79);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  // Shade the sky only where the opaque landscape and water leave sky pixels.
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/**
 * Realistic golden-hour coastal ocean with multi-directional swells,
 * Fresnel sky reflection, sparkling solar specular path, and shallow turquoise coastal tint.
 */
function coastMask(track){
  // UV (0,0) is the canvas top left with flipY disabled. World Z increases downward.
  const extent=1536, size=1024;
  const tex=canvasMap(size,size,(c)=>{
    c.fillStyle='#000'; c.fillRect(0,0,size,size);
    c.scale(size/extent,size/extent);
    c.translate(extent/2,extent/2);
    c.lineJoin='round';
    c.beginPath();
    track.coastline.forEach((p,i)=> i ? c.lineTo(p.x,p.z) : c.moveTo(p.x,p.z));
    c.closePath();
    for(const footprint of track.surfRocks){
      footprint.forEach((p,i)=> i ? c.lineTo(p.x,p.z) : c.moveTo(p.x,p.z));
      c.closePath();
    }
    for(let i=48;i>=1;i--){
      const v=Math.round(255*(1-i/49)**1.5);
      c.lineWidth=i*2.35;
      c.strokeStyle='rgb('+v+','+v+','+v+')'; c.stroke();
    }
    c.fillStyle='#fff'; c.fill();
  });
  tex.flipY=false;
  tex.colorSpace=THREE.NoColorSpace;
  return tex;
}

export function createCoastalOcean(mood, track) {
  const geo = new THREE.PlaneGeometry(5200, 5200, 128, 128);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: mood.sunDir.clone() },
    uSunColor: { value: mood.sunColor.clone() },
    uCoastMask: { value: coastMask(track) },
    uNoise: { value: getWeatherMaps().noiseMap },
    uCloud: { value: getWeatherMaps().cloud },
    uZenith: { value: mood.skyZenith.clone() },
    uMid: { value: mood.skyMid.clone() },
    uHorizon: { value: mood.skyHorizon.clone() },
    uDeepColor: { value: mood.oceanDeep.clone() },
    uShallowColor: { value: mood.oceanShallow.clone() },
    uSkyReflect: { value: mood.oceanSkyReflect.clone() },
    uFogColor: { value: mood.fogColor.clone() },
    uFogDensity: { value: mood.fogDensity }
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        vec3 p = position;
        // Only long swells displace the coarse offshore mesh.
        float w1=.32*sin(dot(p.xz,vec2(.026,.017))+.62*uTime);
        float w2=.15*sin(dot(p.xz,vec2(-.019,.038))-.83*uTime+.7*sin(.013*p.x));
        vWaveH=w1+w2;
        p.y+=vWaveH;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDeepColor, uShallowColor, uSkyReflect, uFogColor;
      uniform float uFogDensity;
      uniform sampler2D uCoastMask;
      varying vec3 vWorldPos;
      varying float vWaveH;
      ${safeDirection}
      ${atmosphere}
      vec2 swell(vec2 p,vec2 k,float steepness,float phase,float footprint,float distanceFade) {
        float pass=(1.0-smoothstep(.55,2.1,footprint*length(k)))*distanceFade;
        return k*inversesqrt(max(dot(k,k),.000001))*steepness*pass*cos(dot(p,k)+phase);
      }
      void main() {
        vec2 p=vWorldPos.xz;
        vec3 V=unitDir(cameraPosition-vWorldPos);
        float dist=length(cameraPosition-vWorldPos);
        float footprint=max(length(dFdx(p)),length(dFdy(p)));
        float broad=1.0-smoothstep(110.0,720.0,dist);
        float fine=(1.0-smoothstep(32.0,170.0,dist))*(1.0-smoothstep(.16,1.3,footprint));
        float t=uTime;
        vec2 current=texture2D(uNoise,p*.007+vec2(.0009*t,0.0)).gb-.5;
        vec2 warped=p+current*3.1;
        vec2 slope=swell(warped,vec2(.026,.017),.029,.62*t,footprint,broad);
        slope+=swell(warped,vec2(-.019,.038),.023,-.83*t,footprint,broad);
        slope+=swell(warped,vec2(.19,-.12),.046,1.16*t,footprint,broad);
        slope+=swell(warped,vec2(.093,.41),.035,-1.47*t,footprint,broad);
        slope+=swell(warped,vec2(-.73,-.13),.033,1.92*t,footprint,broad);
        vec2 uv=warped*.105+vec2(.013,-.009)*t;
        vec3 micro=texture2D(uNoise,uv+current*.30).rgb;
        slope+=(micro.gb-vec2(.502))*.23*fine;
        vec3 N=unitDir(vec3(-slope.x,1.0,-slope.y));
        vec3 refl=reflect(-V,N);
        refl.y=max(refl.y,0.0);
        float shore=texture2D(uCoastMask,p/1536.0+.5).r;
        vec3 body=mix(uDeepColor,uShallowColor,smoothstep(.03,.93,shore));
        body*=.92+.14*texture2D(uNoise,p*.018).r*shore;
        float fresnel=.022+.978*pow(max(1.0-clamp(dot(N,V),0.0,1.0),.0001),5.0);
        vec3 sky=mix(clearSky(refl),uSkyReflect,.14);
        float clouds=billows(cloudPoint(refl,.5),.5)*smoothstep(.035,.18,refl.y)*
                     (1.0-smoothstep(.43,.75,refl.y));
        sky=mix(sky,.64*uHorizon+.30*uSunColor,.47*clouds);
        vec3 col=mix(body,sky,fresnel*.87);
        vec3 H=unitDir(V+uSunDir);
        float spec=clamp(dot(N,H),0.0,1.0);
        float sparkle=pow(max(spec,.0001),mix(155.0,1050.0,fine));
        col+=uSunColor*sparkle*(.45+2.6*fine)*broad;
        float churn=texture2D(uNoise,p*.052+vec2(t*.012,-.004*t)).r;
        float breaker=sin(21.0*shore-1.42*t+churn*5.2+.65*vWaveH);
        float foam=smoothstep(.66,.97,shore)*smoothstep(.06,.91,breaker+.8*(churn-.4));
        foam*=smoothstep(.21,.60,micro.r+.24*shore);
        col=mix(col,mix(uHorizon,vec3(.86,.95,.90),.62),foam*.92);
        float air=1.0-exp(-dist*uFogDensity*.44);
        col=mix(col,uFogColor,min(.90,air));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return { mesh, uniforms };
}
