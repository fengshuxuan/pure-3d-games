import * as THREE from 'three';

const valueNoise = /* glsl */ `
  float hash3(vec3 p) {
    p = fract(p * vec3(.1031,.11369,.13787));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }
  float valueNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    vec2 e = vec2(0.0,1.0);
    return mix(mix(mix(hash3(i), hash3(i+e.yxx), f.x),
                   mix(hash3(i+e.xyx), hash3(i+e.yyx), f.x), f.y),
               mix(mix(hash3(i+e.xxy), hash3(i+e.yxy), f.x),
                   mix(hash3(i+e.xyy), hash3(i+e.yyy), f.x), f.y), f.z);
  }
`;

export function createSpaceSkyMaterial(sunDir) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {uSunDir: {value: sunDir.clone()}},
    // Evaluate the broad dust layers on the sky dome, leaving only the sun per pixel.
    vertexShader: /* glsl */ `
      varying vec3 vDir, vDust;
      ${valueNoise}
      void main() {
        vec3 d = normalize(position);
        float cloud = valueNoise(d*4.0+5.0);
        float lace = valueNoise(d*13.0+cloud*2.5);
        float grain = valueNoise(d*34.0+lace);
        float latitude = d.y + d.x*.48 + .14 + (cloud-.5)*.33;
        float lane = exp(-latitude*latitude*15.0);
        float cleft = smoothstep(.018,.115,abs(latitude+(lace-.5)*.14));
        vDust = vec3(.0017,.003,.009)
          + lane*(.17+.83*cleft) * (
            vec3(.012,.112,.144)*smoothstep(.16,.84,cloud*.5+lace*.36+grain*.14)
            + vec3(.155,.063,.021)*smoothstep(.36,.78,1.0-cloud*.66-lace*.34));
        vDir = d;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      varying vec3 vDir, vDust;
      void main(){
        float s = max(dot(normalize(vDir),uSunDir),0.0);
        gl_FragColor = vec4(vDust + vec3(.6,.32,.1)*pow(s,26.0)
          + vec3(1.6,1.15,.62)*pow(s,420.0) + vec3(4.0)*smoothstep(.9990,.9996,s),1.0);
      }
    `
  });
}

export function createStarMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {uPixelRatio: {value: 1}},
    vertexShader: /* glsl */ `
      attribute vec2 star;
      uniform float uPixelRatio;
      varying vec2 vStar;
      void main() {
        vStar = star;
        gl_PointSize = (2.1 + star.x*2.8 + step(.96,star.x)*7.0)*uPixelRatio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vStar;
      void main() {
        vec2 p = abs(gl_PointCoord*2.0-1.0);
        float bright = step(.96,vStar.x);
        float core = exp(-dot(p,p)*mix(5.0,44.0,bright));
        float rays = exp(-min(p.x,p.y)*25.0)*pow(max(0.0,1.0-max(p.x,p.y)),2.0);
        vec3 tint = mix(vec3(.61,.8,1.0),vec3(1.0,.79,.58),vStar.y);
        gl_FragColor = vec4(tint*(.45+vStar.x*1.65), core + bright*rays*.43);
      }
    `
  });
}

export function createGasGiantMaterial(sunDir) {
  return new THREE.ShaderMaterial({
    uniforms: {uSunDir: {value: sunDir.clone()}, uTime: {value: 0}},
    vertexShader: /* glsl */ `
      varying vec3 vLocal, vNormal, vWorld;
      void main() {
        vLocal = normalize(position);
        vNormal = mat3(modelMatrix)*normal;
        vec4 w = modelMatrix*vec4(position,1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vLocal, vNormal, vWorld;
      ${valueNoise}
      // Local tangent coordinates keep each oval continuous across longitude seams.
      vec2 storm(vec3 p, vec3 center, vec2 axes) {
        vec3 east = normalize(cross(vec3(0,1,0),center));
        vec3 north = cross(center,east);
        vec2 q = vec2(dot(p,east),dot(p,north))/axes;
        float r = length(q);
        float envelope = (1.0-smoothstep(.35,1.8,r))*smoothstep(.3,.8,dot(p,center));
        float spin = envelope*3.9;
        vec2 rolled = mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*q;
        return vec2((rolled.y-q.y)*axes.y*envelope, envelope*(.5+.5*cos(r*14.0+rolled.x)));
      }
      void main() {
        vec3 p = normalize(vLocal), n = normalize(vNormal);
        vec2 a = storm(p,normalize(vec3(.44,-.17,.88)),vec2(.31,.098));
        vec2 b = storm(p,normalize(vec3(-.37,.28,.88)),vec2(.17,.062));
        float y = p.y+a.x+b.x;
        vec3 flow = vec3(p.x*4.0,y*13.0,p.z*4.0);
        float drift = uTime*.013;
        float broad = valueNoise(flow + vec3(drift,0,0));
        float wisps = valueNoise(flow*3.8 + broad*1.7);
        float lat = y + (broad-.5)*.043 + (wisps-.5)*.009;
        float belts = sin(lat*32.0+.8*sin(lat*13.0))*.5+.5;
        float filament = sin(lat*153.0+wisps*4.0)*.5+.5;
        vec3 cloud = mix(vec3(.31,.155,.088),vec3(.96,.77,.48),
                         smoothstep(.04,.87,belts*.67+broad*.33));
        cloud = mix(cloud,vec3(.48,.62,.68), smoothstep(.32,.85,abs(lat))*.72);
        cloud = mix(cloud,vec3(.94,.47,.20),a.y*.42);
        cloud *= .81 + .17*filament + .22*wisps + .12*b.y;
        float day = dot(n,uSunDir);
        float rim = pow(1.0-clamp(dot(n,normalize(cameraPosition-vWorld)),0.0,1.0),3.1);
        float dawn = exp(-abs(day)*8.5);
        vec3 lit = cloud*(vec3(.09,.104,.14)+vec3(1.24,1.05,.84)*smoothstep(-.19,.88,day));
        lit += vec3(.17,.071,.027)*dawn*(.35+rim);
        lit += rim*mix(vec3(.065,.24,.36),vec3(.91,.59,.30),smoothstep(-.31,.45,day));
        gl_FragColor = vec4(lit,1.0);
      }
    `
  });
}

export function createPlanetaryRingMaterial(sunDir, planetCenter, planetRadius) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
    uniforms: {uSunDir: {value: sunDir.clone()}, uPlanetCenter: {value: planetCenter.clone()},
      uPlanetRadius: {value: planetRadius}, uTime: {value: 0}},
    vertexShader: /* glsl */ `
      varying vec2 vRing;
      varying vec3 vWorld;
      void main() {
        vRing = position.xy;
        vec4 w = modelMatrix*vec4(position,1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir, uPlanetCenter;
      uniform float uPlanetRadius, uTime;
      varying vec2 vRing;
      varying vec3 vWorld;
      float ringlet(float r,float frequency) {
        return sin(r*frequency)*(1.0-smoothstep(.6,3.0,fwidth(r)*frequency));
      }
      void main() {
        float r = (length(vRing)-118.0)/127.0;
        float aa = max(fwidth(r),.0006);
        float gaps = smoothstep(.019,.019+aa,abs(r-.565))*smoothstep(.004,.004+aa,abs(r-.862));
        float edges = smoothstep(0.0,.016,r)*(1.0-smoothstep(.983,1.0,r));
        float density = .61 + .16*ringlet(r,75.0) + .11*ringlet(r,280.0) + .08*ringlet(r,680.0);
        vec3 rel = vWorld-uPlanetCenter;
        float along = dot(rel,uSunDir);
        float clearance = length(rel-uSunDir*along);
        float light = mix(1.0,smoothstep(.976,1.025,clearance/uPlanetRadius),1.0-step(0.0,along));
        float grain = sin(dot(vRing,vec2(.76,1.31))+uTime*.45)*ringlet(r,510.0);
        vec3 ice = mix(vec3(.40,.53,.64),vec3(.96,.80,.58),.52+.38*sin(r*29.0));
        ice += vec3(.52,.69,.8)*smoothstep(.72,.97,grain);
        gl_FragColor = vec4(ice*(.065+.94*light),density*edges*gaps);
      }
    `
  });
}

// Use the near surface for depth testing against hulls. The far surface also
// supports views from inside the volume. Integrate the chord in object space.
const volumeVertex = /* glsl */ `
  varying vec3 vLocal, vEye;
  void main() {
    vLocal = position;
    vEye = inverse(modelViewMatrix)[3].xyz;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);
  }
`;
const volumeRay = /* glsl */ `
  vec3 delta = vLocal-vEye;
  vec3 ray = delta/max(length(delta),.0001);
  bool insideVolume = dot(vEye,vEye) < 1.0;
  if (insideVolume == gl_FrontFacing) discard;
  float along = dot(vLocal,ray);
  float halfChord = sqrt(max(0.0,along*along+1.0-dot(vLocal,vLocal)));
  vec3 exitPoint = vLocal+ray*max(0.0,halfChord-along);
  float chord = min(2.0*halfChord,length(exitPoint-vEye));
`;

export function createPlumeMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {uTime: {value: 0}, uBoost: {value: 0}},
    vertexShader: volumeVertex,
    fragmentShader: /* glsl */ `
      uniform float uTime, uBoost;
      varying vec3 vLocal, vEye;
      void main() {
        ${volumeRay}
        vec3 emission = vec3(0.0);
        for (int i=0;i<8;i++) {
          vec3 p = exitPoint-ray*chord*((float(i)+.5)/8.0);
          float t = clamp(p.z*.5+.5,0.0,1.0);
          float cell = abs(fract(t*4.0-uTime*.65)-.5)*2.0;
          float radius = (.15+.75*(1.0-t))*(.68+.32*cell);
          float density = exp(-dot(p.xy,p.xy)/(radius*radius)*2.7)*(1.0-t);
          vec3 flame = mix(vec3(.025,.89,1.65),vec3(2.25,.54,.045),
                           uBoost*smoothstep(.12,.57,t));
          emission += density*(flame+vec3(1.7)*pow(cell,5.0));
        }
        gl_FragColor = vec4(emission*chord*.36,1.0);
      }
    `
  });
}

export function createShieldMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {uPulse: {value: 0}, uTime: {value: 0}},
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN, vView;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix*vec4(position,1.0);
        vN = normalMatrix*normal; vView = -mv.xyz;
        gl_Position = projectionMatrix*mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uPulse, uTime;
      varying vec2 vUv;
      varying vec3 vN, vView;
      void main() {
        vec2 cell = vec2(1.7320508,1.0);
        vec2 p = vUv*vec2(16.0*cell.x,12.0);
        vec2 a = mod(p,cell)-.5*cell, b = mod(p+.5*cell,cell)-.5*cell;
        vec2 q = abs(dot(a,a)<dot(b,b) ? a : b);
        float edge = .5-max(q.y,dot(q,vec2(.8660254,.5)));
        float line = 1.0-smoothstep(.014,.033+min(fwidth(edge),.06),edge);
        float rim = pow(1.0-clamp(dot(normalize(vN),normalize(vView)),0.0,1.0),2.0);
        float wave = .78+.22*sin(vUv.y*27.0-uTime*19.0);
        gl_FragColor = vec4(mix(vec3(.025,.73,1.25),vec3(.52,1.6,2.1),rim),
                            uPulse*wave*(.05+.31*rim+line*(.22+.65*rim)));
      }
    `
  });
}

export function createFireballMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false,
    uniforms: {uAge: {value: 0}, uSeed: {value: 0}},
    vertexShader: volumeVertex,
    fragmentShader: /* glsl */ `
      varying vec3 vLocal, vEye;
      uniform float uAge, uSeed;
      ${valueNoise}
      void main() {
        ${volumeRay}
        vec3 sum = vec3(0.0);
        float opacity = 0.0;
        for (int i=0;i<7;i++) {
          vec3 p = exitPoint-ray*chord*((float(i)+.5)/7.0);
          vec3 field = p*3.4 + vec3(uSeed,uAge*1.8,0);
          float billow = valueNoise(field)*.68+valueNoise(field*2.35)*.32;
          float heat = 1.1-length(p)+(.56-billow)*.96-uAge*.55;
          float density = smoothstep(.03,.47,heat)*chord*.39;
          vec3 fire = mix(vec3(.45,.018,.006),vec3(2.1,.31,.025),smoothstep(.12,.55,heat));
          fire = mix(fire,vec3(3.4,2.45,1.35),smoothstep(.48,.86,heat));
          sum = mix(sum,fire,density);
          opacity += (1.0-opacity)*density;
        }
        gl_FragColor = vec4(sum/max(opacity,.001),opacity*(1.0-smoothstep(.57,1.0,uAge)));
      }
    `
  });
}
