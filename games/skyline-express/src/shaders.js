import * as THREE from 'three';

export function createGhibliSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(0x1e254c) },
      uMid: { value: new THREE.Color(0x884866) },
      uHorizon: { value: new THREE.Color(0xff9e5e) },
      uSunDir: { value: new THREE.Vector3(-0.55, 0.16, -0.82).normalize() },
      uSunColor: { value: new THREE.Color(0xffd282) },
      uSunStrength: { value: 1.2 },
      uStarStrength: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = wp.xyz;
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
      uniform float uSunStrength;
      uniform float uStarStrength;
      varying vec3 vDir;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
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
        vec3 d = vDir / max(length(vDir), 1e-5);
        vec3 sunD = uSunDir / max(length(uSunDir), 1e-5);
        float h = clamp(d.y, -0.3, 1.0);

        vec3 col = mix(uHorizon, uMid, smoothstep(-0.04, 0.28, h));
        col = mix(col, uZenith, smoothstep(0.22, 0.80, max(h, 0.0)));
        if (h < -0.04) {
          col = mix(uHorizon, uMid * 0.52, (1.0 - smoothstep(-0.30, -0.04, h)));
        }

        // Warm sun / moon glow (NaN-safe clamped pow base)
        float sDot = clamp(dot(d, sunD), 0.0, 1.0);
        float sSafe = max(sDot, 1e-5);
        col += uSunColor * pow(sSafe, 7.0) * 0.34 * uSunStrength * step(0.001, sDot);
        col += uSunColor * pow(sSafe, 48.0) * 0.62 * uSunStrength * step(0.001, sDot);
        col += uSunColor * smoothstep(0.9975, 0.9993, sDot) * 1.45 * uSunStrength;

        // Soft Ghibli painted upper sky clouds
        if (d.y > 0.01) {
          vec2 cuv = d.xz / (d.y + 0.22) * 0.5 + vec2(uTime * 0.006, -uTime * 0.004);
          float c = fbm(cuv * 2.2);
          float mask = smoothstep(0.45, 0.78, c) * smoothstep(0.01, 0.14, d.y) * (1.0 - smoothstep(0.22, 0.86, d.y));
          vec3 cloudCol = mix(uMid * 1.12, uSunColor * 1.08, pow(sSafe, 2.5) * 0.75 + 0.22);
          col = mix(col, cloudCol, mask * 0.52);
        }

        // Crisp twinkling stars in night mode
        if (uStarStrength > 0.01 && d.y > 0.04) {
          vec3 sg = floor(d * 190.0);
          float sv = hash3(sg);
          float star = smoothstep(0.996, 0.9995, sv);
          float tw = 0.7 + 0.3 * sin(uTime * 3.0 + sv * 80.0);
          col += vec3(0.92, 0.96, 1.0) * star * tw * uStarStrength * smoothstep(0.04, 0.22, d.y);
        }

        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(8.0)), 1.0);
      }
    `
  });
}

// The sea, its veil and the instanced horizon banks share the same moving air and light.
export const atmosphere = {
  uTime: { value: 0 },
  uCloudTop: { value: new THREE.Color() }, uCloudMid: { value: new THREE.Color() },
  uCloudDeep: { value: new THREE.Color() }, uHorizonCol: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(-0.55, 0.16, -0.82).normalize() }, uSunColor: { value: new THREE.Color(0xffd282) }
};
const cloudUniforms = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCloudTop, uCloudMid, uCloudDeep, uHorizonCol, uSunDir, uSunColor;
`;
const noise = /* glsl */ `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float grain(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f = f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(hash(cell),hash(cell+vec2(1,0)),f.x),
               mix(hash(cell+vec2(0,1)),hash(cell+vec2(1)),f.x),f.y);
  }
  float billows(vec2 p) {
    float sum = 0., weight = .53;
    for (int i=0; i<4; ++i) {
      sum += weight * grain(p);
      p = mat2(1.66,1.17,-1.17,1.66)*p + 8.37;
      weight *= .49;
    }
    return sum;
  }
`;

export function createCloudSeaMaterial(veil = false) {
  return new THREE.ShaderMaterial({
    uniforms: atmosphere, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld;
      void main() {
        vec3 p = position;
        p.y += .85*sin(p.x*.057 + uTime*.06)*cos(p.z*.06-uTime*.05);
        vWorld = (modelMatrix * vec4(p,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld,1.);
      }`,
    fragmentShader: cloudUniforms + noise + /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec2 p = vWorld.xz*.079 + vec2(.012,-.007)*uTime;
        p += vec2(grain(p*.61), grain(p*.67+12.)) * 1.8;
        float n = billows(p);
        float edge = 1. - smoothstep(220.,320.,length(vWorld.xz));
        ${veil ? `
          float silk = billows(p*vec2(.54,2.6)+vec2(7., uTime*.014));
          vec3 tint = mix(uCloudMid,uCloudTop,.66+n*.24);
          gl_FragColor = vec4(clamp(tint, vec3(0.0), vec3(4.0)), clamp(smoothstep(.44,.81,silk)*edge*.24, 0.0, 1.0));
        ` : `
          float neighbor = billows(p + uSunDir.xz*.24);
          float light = clamp(.52 + (n-neighbor)*2.9,0.,1.);
          float crest = smoothstep(.42,.74,n);
          vec3 col = mix(uCloudDeep,uCloudMid,smoothstep(.14,.59,n)*.76 + light*.23);
          col = mix(col,uCloudTop,crest*(.44+.47*light));
          col += uSunColor*max(light-.54,0.)*crest*.18;
          col = mix(col,uHorizonCol,smoothstep(70.,295.,length(vWorld.xz))*.89);
          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(4.0)), clamp(edge, 0.0, 1.0));
        `}
      }`
  });
}

export function createCumulusMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: atmosphere,
    vertexShader: /* glsl */ `
      varying vec3 vWorld, vNorm;
      void main() {
        mat4 transform = modelMatrix * instanceMatrix;
        vWorld = (transform * vec4(position,1.)).xyz;
        mat3 m = mat3(transform);
        vec3 scaleSq = max(vec3(dot(m[0],m[0]), dot(m[1],m[1]), dot(m[2],m[2])), vec3(1e-5));
        vec3 rawNorm = m * (normal / scaleSq);
        vNorm = rawNorm / max(length(rawNorm), 1e-5);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld,1.);
      }`,
    fragmentShader: cloudUniforms + noise + /* glsl */ `
      varying vec3 vWorld, vNorm;
      void main() {
        vec3 n = vNorm / max(length(vNorm), 1e-5);
        vec3 toCam = cameraPosition - vWorld;
        vec3 eye = toCam / max(length(toCam), 1e-5);
        vec3 sunD = uSunDir / max(length(uSunDir), 1e-5);
        float brush = billows(vWorld.xz*.28 + vWorld.y*.17 + uTime*.009)-.48;
        float diffuse = dot(n, sunD)*.38 + n.y*.27 + .48 + brush*.25;
        float ndote = clamp(dot(n, eye), 0.0, 1.0);
        float rimBase = clamp(1.0 - ndote, 1e-5, 1.0);
        float rim = pow(rimBase, 2.4) * step(0.001, 1.0 - ndote);
        float scatter = rim * (.3 + .7 * max(dot(eye, -sunD), 0.0));
        vec3 col = mix(uCloudDeep,uCloudMid,smoothstep(-.12,.54,diffuse));
        col = mix(col,uCloudTop,smoothstep(.28,.99,diffuse+scatter*.28));
        col += uSunColor*scatter*.1;
        col = mix(col,uHorizonCol,.12+.39*smoothstep(68.,175.,length(vWorld.xz)));
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(4.0)), 1.0);
      }`
  });
}

// Local +Z is the optical axis. The open frustum has no end faces and UV.y
// runs from the lens to the far end, independent of the object's rotation.
export function lightShaft(length, radius, strength) {
  const geo = new THREE.CylinderGeometry(radius, radius*.035, length, 48, 1, true);
  geo.translate(0,length/2,0);
  geo.rotateX(Math.PI/2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: atmosphere.uTime, uStrength: { value: strength } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal, vViewDir, vLocal;
      void main() {
        vUv = uv; vLocal = position;
        vec4 mv = modelViewMatrix*vec4(position,1.);
        vNormal = normalMatrix*normal; vViewDir = -mv.xyz;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal, vViewDir, vLocal;
      uniform float uTime, uStrength;
      void main() {
        vec3 n = vNormal / max(length(vNormal), 1e-5);
        vec3 v = vViewDir / max(length(vViewDir), 1e-5);
        float facing = clamp(abs(dot(n, v)), 0.0, 1.0);
        float edge = facing * facing;
        float uvY = clamp(vUv.y, 0.0, 1.0);
        float invUv = clamp(1.0 - uvY, 1e-5, 1.0);
        float axial = smoothstep(0.0, 0.14, uvY) * pow(invUv, 1.7) * step(0.001, 1.0 - uvY);
        float dust = .93 + .07*sin(dot(vLocal,vec3(7.2,4.1,6.3))-uTime*1.1);
        float alpha = clamp(edge * axial * dust * uStrength, 0.0, 1.0);
        gl_FragColor = vec4(1.0, 0.73, 0.34, alpha);
      }`
  });
  return new THREE.Mesh(geo,mat);
}

export function createWaterfallMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: atmosphere, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv=uv;
        vec3 p=position;
        p.x+=sin(uv.y*10.-uTime*1.4)*uv.y*.12;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: cloudUniforms + noise + /* glsl */ `
      varying vec2 vUv;
      void main() {
        float ribbon = grain(vec2(vUv.x*19., vUv.y*4.-uTime*1.6));
        float edges = smoothstep(0.,.19,vUv.x)*(1.-smoothstep(.8,1.,vUv.x));
        float mist = (1.-smoothstep(.44,1.,vUv.y))*(.26+.58*ribbon);
        vec3 water=mix(uCloudMid, mix(vec3(.49,.84,.84),uCloudTop,.5),.48+ribbon*.48);
        float alpha = clamp(edges*mist*smoothstep(0.,.034,vUv.y), 0.0, 1.0);
        gl_FragColor=vec4(clamp(water, vec3(0.0), vec3(4.0)), alpha);
      }`
  });
}

export function createCrystalMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: atmosphere,
    vertexShader: /* glsl */ `
      varying vec3 vNormal, vEye, vLocal;
      void main() {
        vec4 p=modelViewMatrix*vec4(position,1.);
        vNormal=normalMatrix*normal; vEye=-p.xyz; vLocal=position;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: cloudUniforms + /* glsl */ `
      varying vec3 vNormal, vEye, vLocal;
      void main() {
        vec3 n = vNormal / max(length(vNormal), 1e-5);
        vec3 eye = vEye / max(length(vEye), 1e-5);
        vec3 sunV = mat3(viewMatrix) * uSunDir;
        sunV /= max(length(sunV), 1e-5);
        float rimT = clamp(1.0 - abs(dot(n, eye)), 0.0, 1.0);
        float rim = rimT * rimT;
        float face = .5 + .5 * dot(n, sunV);
        vec3 col = mix(vec3(.018,.20,.27), vec3(.27,.91,.84), face*.66 + rim*.34);
        float shimmerBase = clamp(.5 + .5 * sin(vLocal.y*6. + vLocal.x*3. + uTime*.65), 1e-5, 1.0);
        col += vec3(.14,.40,.38) * pow(shimmerBase, 9.0) * .25;
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(4.0)), 1.0);
      }`
  });
}

export function createRainbowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0.28 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float t = clamp(vUv.y, 0.0, 1.0);
        vec3 r = vec3(1.0, 0.35, 0.35);
        vec3 y = vec3(1.0, 0.88, 0.35);
        vec3 g = vec3(0.35, 0.95, 0.65);
        vec3 b = vec3(0.4, 0.72, 1.0);
        vec3 v = vec3(0.72, 0.45, 1.0);
        vec3 col = mix(v, b, smoothstep(0.0, 0.25, t));
        col = mix(col, g, smoothstep(0.25, 0.5, t));
        col = mix(col, y, smoothstep(0.5, 0.75, t));
        col = mix(col, r, smoothstep(0.75, 1.0, t));
        float sVal = clamp(sin(t * 3.14159265), 0.0, 1.0);
        float band = pow(max(sVal, 1e-5), 1.9) * step(0.001, sVal);
        float arcFade = smoothstep(0.025, 0.29, vUv.x) * (1.0 - smoothstep(0.71, 0.975, vUv.x));
        gl_FragColor = vec4(col, clamp(band * arcFade * uOpacity, 0.0, 1.0));
      }
    `
  });
}
