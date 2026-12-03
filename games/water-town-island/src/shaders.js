import * as THREE from 'three';

// Tileable four-octave wash, shared by sky, mist and falling water. Generating
// the pigment once keeps the atmospheric passes down to a few filtered reads.
function makeWashTexture() {
  const size = 128,
    pixels = new Uint8Array(size * size * 4);
  let seed = 1931;
  const grids = [4, 8, 16, 32].map((n) => {
    const grid = new Float32Array(n * n);
    for (let i = 0; i < grid.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      grid[i] = seed / 4294967296;
    }
    return { n, grid };
  });
  const smooth = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let sum = 0,
        amp = 0.54;
      for (const { n, grid } of grids) {
        const fx = (x * n) / size,
          fy = (y * n) / size,
          ix = Math.floor(fx),
          iy = Math.floor(fy);
        const at = (i, j) => grid[((iy + j) % n) * n + ((ix + i) % n)];
        sum +=
          amp *
          THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(at(0, 0), at(1, 0), smooth(fx - ix)),
            THREE.MathUtils.lerp(at(0, 1), at(1, 1), smooth(fx - ix)),
            smooth(fy - iy)
          );
        amp *= 0.5;
      }
      const i = (y * size + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.round(255 * sum);
      pixels[i + 3] = 255;
    }
  const tex = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
const washTexture = makeWashTexture();
const uniform = (value) => ({ value });

export function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: uniform(0),
      uWash: uniform(washTexture),
      uZenith: uniform(new THREE.Color()),
      uMid: uniform(new THREE.Color()),
      uHorizon: uniform(new THREE.Color()),
      uSunDir: uniform(new THREE.Vector3(0, 1, 0)),
      uSunColor: uniform(new THREE.Color()),
      uSunStrength: uniform(1),
      uCloudOpacity: uniform(0.4),
      uSea: uniform(new THREE.Color())
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime,uSunStrength,uCloudOpacity;
      uniform vec3 uZenith,uMid,uHorizon,uSunDir,uSunColor,uSea;
      uniform sampler2D uWash;
      varying vec3 vDir;
      void main() {
        vec3 d=normalize(vDir);
        float h=d.y+.13;
        vec3 sky=mix(uHorizon,uMid,smoothstep(-.09,.34,h));
        sky=mix(sky,uZenith,smoothstep(.26,.85,h));
        float sun=max(dot(d,uSunDir),0.);
        sky+=uSunColor*uSunStrength*(.17*pow(sun,10.)+.30*pow(sun,80.)+
          .95*smoothstep(.9983,.9996,sun));
        vec2 drift=vec2(.002*uTime,.0007*uTime);
        vec2 high=d.xz/(max(.0,d.y)+.24);
        float veil=texture2D(uWash,high*.26+drift).r;
        sky=mix(sky,mix(uHorizon,uSunColor,.22),smoothstep(.37,.82,veil)*uCloudOpacity*.49);
        vec2 low=d.xz/max(.09,-d.y);
        float banks=texture2D(uWash,low*.26+drift).r;
        float wisps=texture2D(uWash,low*vec2(.58,1.43)-drift).r;
        vec3 sea=mix(uMid*.68,uSea,clamp(.16+.83*banks+.20*wisps,0.,1.));
        sky=mix(sky,sea,smoothstep(.05,.53,-d.y)*(.57+.37*banks));
        gl_FragColor=vec4(sky,1.);
      }`
  });
}

export function createCanalWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniform(0),
      uMirror: uniform(null),
      uMirrorVP: uniform(new THREE.Matrix4()),
      uShore: uniform(null),
      uShallowCol: uniform(new THREE.Color()),
      uDeepCol: uniform(new THREE.Color()),
      uSunColor: uniform(new THREE.Color()),
      uSunDir: uniform(new THREE.Vector3(0, 1, 0)),
      uRainIntensity: uniform(0),
      uRipples: uniform(Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, 9)))
    },
    vertexShader: /* glsl */ `
      uniform mat4 uMirrorVP;
      varying vec4 vMirror;
      varying vec3 vWorld;
      void main() {
        vec4 world=modelMatrix*vec4(position,1.);
        vWorld=world.xyz;vMirror=uMirrorVP*world;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vMirror;
      varying vec3 vWorld;
      uniform sampler2D uMirror,uShore;
      uniform vec3 uSunColor,uSunDir,uShallowCol,uDeepCol,uRipples[4];
      uniform float uTime,uRainIntensity;
      float hash(vec2 p) {
        vec3 q=fract(vec3(p.xyx)*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      void main() {
        vec2 p=vWorld.xz;
        float shore=texture2D(uShore,p/32.+.5).r;
        float t=uTime;
        vec2 slope=vec2(.016*sin(dot(p,vec2(2.2,1.7))+t*.94)+.009*cos(p.y*5.7-t*1.1),
                       .020*cos(dot(p,vec2(-1.8,2.4))-t*.81)+.008*sin(p.x*4.4+t*.96));
        float crests=0.;
        for(int i=0;i<4;i++) {
          float age=uRipples[i].z;
          vec2 offset=p-uRipples[i].xy;
          float dist=length(offset),wave=dist-age*2.85;
          float fade=(1.-smoothstep(.12,2.25,age))*smoothstep(0.,.13,age);
          float ring=(1.-smoothstep(.018,.087,abs(wave)))+.40*(1.-smoothstep(.02,.067,abs(wave+.19)));
          slope+=offset/max(.02,dist)*ring*fade*.094;
          crests+=ring*fade;
        }
        float rain=0.;
        if(uRainIntensity>.01) {
          vec2 tile=p*1.12,cell=floor(tile);
          float seed=hash(cell);
          vec2 delta=fract(tile)-(.35+.30*vec2(seed,hash(cell+3.4)));
          float age=fract(t*(.53+.26*seed)+hash(cell+7.)*9.);
          float diff=length(delta)-age*.31;
          rain=(1.-smoothstep(.007,.029,abs(diff)))*smoothstep(.03,.16,age)*(1.-age)*(1.-age)*uRainIntensity;
          slope+=delta/max(.02,length(delta))*rain*.045;
        }
        vec3 n=normalize(vec3(slope.x,1.,slope.y)),view=normalize(cameraPosition-vWorld);
        vec2 mirrorUV=.5+.5*vMirror.xy/max(vMirror.w,.001);
        mirrorUV+=slope*(.052+.027*(1.-abs(view.y)));
        vec3 reflection=texture2D(uMirror,clamp(mirrorUV,.001,.999)).rgb;
        float fresnel=pow(1.-clamp(dot(n,view),0.,1.),3.);
        float shoal=clamp(.21+.34*smoothstep(7.,12.4,length(p))+.38*shore+.07*sin(p.x*.8+p.y*.6),0.,1.);
        vec3 jade=mix(uDeepCol,uShallowCol,shoal)*(1.-.41*shore);
        float lace=sin(p.x*3.7+p.y*2.3+.42*sin(p.y*3.+t*.4)+t*.47);
        jade+=uShallowCol*.095*shore*smoothstep(.90,1.,lace);
        vec3 col=mix(jade,reflection*vec3(.83,.94,.90),.38+.46*fresnel);
        float solar=pow(max(dot(reflect(-uSunDir,n),view),0.),145.);
        col+=uSunColor*solar*.28+vec3(.23,.40,.36)*min(1.,crests)+vec3(.11,.17,.16)*rain;
        gl_FragColor=vec4(col,1.);
      }`
  });
}

export function createWaterfallMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: uniform(0), uTint: uniform(new THREE.Color()), uWash: uniform(washTexture) },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D uWash;
      uniform float uTime;
      uniform vec3 uTint;
      void main() {
        vec2 p=vUv;
        float run=texture2D(uWash,vec2(p.x*2.6,p.y*.84+uTime*.42)).r;
        float silk=sin(p.x*95.+4.*run+p.y*1.9);
        float thread=smoothstep(.17,.94,silk)*(.27+.63*run);
        float lip=smoothstep(.83,.96,p.y)*(1.-smoothstep(.973,1.,p.y));
        float edge=smoothstep(.00,.105,min(p.x,1.-p.x));
        float alpha=edge*smoothstep(.0,.125,p.y)*(.48+.32*run+.18*thread+lip*.12);
        gl_FragColor=vec4(mix(uTint*.47,uTint*1.12+vec3(.12),clamp(thread+lip*.42,0.,1.)),alpha);
      }`
  });
}

export function createCloudMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: uniform(0),
      uWash: uniform(washTexture),
      uCloud: uniform(new THREE.Color()),
      uFoam: uniform(new THREE.Color())
    },
    vertexShader: /* glsl */ `
      attribute vec4 wash;
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase,vSpray,vLife;
      void main(){
        vUv=uv;vPhase=wash.z;vSpray=wash.w;
        float age=fract(uTime*.28+wash.z*.15915);
        vec3 p=position;
        p.x+=mix(1.45*sin(uTime*.046+wash.z),.39*age*sin(wash.z),wash.w);
        p.y+=mix(.26*sin(uTime*.09+wash.z),1.25*age,wash.w);
        vLife=mix(1.,sin(age*3.14159),wash.w);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        eye.xy+=(uv-.5)*wash.xy*mix(1.,.74+.61*age,wash.w);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vPhase,vSpray,vLife;
      uniform float uTime;
      uniform sampler2D uWash;
      uniform vec3 uCloud,uFoam;
      void main(){
        vec2 q=vUv*2.-1.;
        float grain=texture2D(uWash,vUv*vec2(1.7,.86)+vec2(vPhase,uTime*.012)).r;
        float dist=dot(q,q)+.65*(grain-.5);
        float edge=(1.-smoothstep(.14,1.,dist))*(1.-smoothstep(.76,1.,max(abs(q.x),abs(q.y))));
        float alpha=edge*(.30+.22*grain)*mix(.87,1.15,vSpray)*vLife;
        gl_FragColor=vec4(mix(uCloud,uFoam,vSpray)*(.87+.21*grain+.06*q.y),alpha);
      }`
  });
}
