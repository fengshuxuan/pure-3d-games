import * as THREE from 'three';

const uvVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// These closed, periodic folds have no panorama seam at the back of the island.
export function createAuroraCurtainMaterial(colorA, colorB, colorC, seed) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    forceSinglePass: true, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uSeed: { value: seed }, uIntensity: { value: 1 }, uBend: { value: 0 },
      uColorA: { value: new THREE.Color(colorA) }, uColorB: { value: new THREE.Color(colorB) },
      uColorC: { value: new THREE.Color(colorC) }
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uSeed, uBend;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        float a = uv.x * 6.2831853;
        float fold = sin(5.0*a + uSeed + 0.17*uTime + 1.7*sin(3.0*a-uSeed));
        vec3 p = position;
        p.xz *= 1.0 + 0.07*fold + 0.035*sin(11.0*a+uSeed);
        p.y += 3.2*fold + 1.8*sin(9.0*a-uSeed-0.1*uTime) + uv.y*1.6*fold;
        p.y -= uBend*max(length(p.xz)-26.0,0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uSeed, uIntensity;
      uniform vec3 uColorA, uColorB, uColorC;
      varying vec2 vUv;
      void main() {
        float a = 6.2831853*vUv.x, y = vUv.y, t = uTime*0.14;
        float fold = a + 0.13*sin(5.0*a+t+uSeed) + 0.07*sin(8.0*a-t+uSeed)
                       + 0.012*y*sin(3.0*a+t);
        float hem = 0.145 + 0.048*sin(7.0*fold+uSeed+t);
        float h = y-hem;
        float rays = 0.5+0.5*sin(103.0*fold+4.0*sin(39.0*fold+t)+uSeed);
        float threads = 0.5+0.5*cos(251.0*fold-2.0*sin(63.0*fold-t));
        float activity = 0.58+0.42*sin(4.0*fold+uSeed)*sin(4.0*fold+uSeed);
        float edge = exp(-abs(h)*48.0);
        float column = smoothstep(-0.02,0.07,h)*exp(-max(h,0.0)*3.3)
                       * (0.27+0.50*rays+0.23*threads);
        vec3 tint = mix(uColorA,uColorB,smoothstep(0.01,0.39,h));
        tint = mix(tint,uColorC,smoothstep(0.28,0.76,h));
        float alpha = (edge*0.65+column)*activity*uIntensity*(1.0-smoothstep(0.78,1.0,y));
        gl_FragColor = vec4(tint*(0.89+0.33*edge), clamp(alpha,0.0,0.95));
      }
    `
  });
}

export function createPolarSeaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uBend: { value: 0 }, uDeepColor: { value: new THREE.Color() },
      uShallowColor: { value: new THREE.Color() }, uAuroraColor: { value: new THREE.Color() }
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uBend;
      varying vec3 vWorld;
      void main() {
        vec4 p = modelMatrix*vec4(position,1.0);
        p.y += 0.15*sin(p.x*0.35+uTime*0.6)*sin(p.z*0.21-uTime*0.4);
        p.y -= uBend*max(length(p.xz)-26.0,0.0);
        vWorld = p.xyz;
        gl_Position = projectionMatrix*viewMatrix*p;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeepColor, uShallowColor, uAuroraColor;
      varying vec3 vWorld;
      void main() {
        vec2 p = vWorld.xz;
        float t = uTime*0.55;
        float chop = sin(p.x*1.85+p.y*0.47+t)*cos(p.y*1.25-t);
        vec3 n = normalize(vec3(0.055*chop+0.08*cos(0.34*p.x+t),1.0,
                    0.09*sin(0.43*p.y-t)+0.04*chop)+vec3(0.0,0.0001,0.0));
        vec3 view = normalize(cameraPosition-vWorld+vec3(0.0,0.0001,0.0));
        vec3 r = reflect(-view,n);
        float fres = pow(max(1.0-clamp(dot(view,n),0.0,1.0),0.0001),2.3);
        float bearing = atan(r.x,r.z+0.0001);
        float ribbon = exp(-11.0*abs(r.y-0.19-0.10*sin(bearing*5.0+t*0.2)));
        float glints = pow(max(0.5+0.5*chop,0.0001),6.0);
        float hexDist = max(abs(p.y),abs(p.x)*0.8660254+abs(p.y)*0.5);
        float shore = hexDist-18.95+0.35*chop;
        float foam = exp(-abs(shore-0.35)*2.6)*(0.5+0.5*chop)
                   + 0.36*exp(-abs(shore-1.6-0.2*sin(t+p.x))*4.0);
        vec3 water = mix(uShallowColor,uDeepColor,smoothstep(0.0,24.0,shore));
        water += uAuroraColor*(0.12+0.8*fres)*ribbon*(0.33+glints);
        water += vec3(0.45,0.72,0.86)*foam + vec3(0.9,0.26,0.045)
                 *exp(-0.16*length(p-vec2(0.0,15.0)))*(0.2+glints);
        gl_FragColor = vec4(mix(water,uDeepColor,smoothstep(65.0,155.0,length(p))),1.0);
      }
    `
  });
}

export function createThermalCoreMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHealth: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal + vec3(0.0, 0.0001, 0.0));
        vViewDir = normalize(cameraPosition - wp.xyz + vec3(0.0, 0.0001, 0.0));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHealth;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        float ndv = max(dot(normalize(vNormal + vec3(0.0, 0.0001, 0.0)), normalize(vViewDir + vec3(0.0, 0.0001, 0.0))), 0.0);
        float fres = pow(max(1.0 - ndv, 0.0001), 2.2);
        float pulse = 0.85 + 0.15 * sin(uTime * 4.2 + vLocalPos.y * 3.0);

        vec3 healthyInner = vec3(0.95, 0.13, 0.012);
        vec3 healthyRim = vec3(1.75, 0.53, 0.045);
        vec3 hurtInner = vec3(1.55, 0.12, 0.18);
        vec3 hurtRim = vec3(1.9, 0.45, 0.25);

        vec3 inner = mix(hurtInner, healthyInner, clamp(uHealth, 0.0, 1.0));
        vec3 rim = mix(hurtRim, healthyRim, clamp(uHealth, 0.0, 1.0));
        vec3 col = mix(inner, rim, fres) * pulse;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

export function createSnowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: 1.0 },
      uTint: { value: new THREE.Color(0xcff6ff) }
    },
    vertexShader: /* glsl */ `
      attribute float aScale;
      attribute float aPhase;
      uniform float uTime;
      uniform float uWind;
      varying float vAlpha;

      void main() {
        vec3 pos = position;
        float h = 34.0;
        pos.y = mod(pos.y - uTime * (1.8 + aScale * 1.1) + aPhase * 10.0, h) - 2.0;
        pos.x += sin(uTime * 0.7 + aPhase * 6.2831) * 1.6 * uWind;
        pos.z += cos(uTime * 0.55 + aPhase * 4.5) * 1.3 * uWind;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float dist = max(-mv.z, 1.0);
        gl_PointSize = clamp((38.0 * aScale) / dist, 1.5, 6.5);
        vAlpha = smoothstep(0.0, 3.0, pos.y + 2.0) * (1.0 - smoothstep(24.0, 32.0, pos.y));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      varying float vAlpha;

      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float r = length(c);
        if (r > 0.5) discard;
        float soft = pow(max(1.0 - r * 2.0, 0.0001), 1.8);
        gl_FragColor = vec4(uTint, soft * vAlpha * 0.68);
      }
    `
  });
}


export function createPathGlowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 p = modelMatrix*vec4(position,1.0);
        vWorld = p.xyz;
        gl_Position = projectionMatrix*viewMatrix*p;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        float x = abs(2.0*vUv.x-1.0);
        float track = vUv.y*36.0 + x*0.68 - uTime*0.92;
        float chevron = 1.0-smoothstep(0.035,0.09+fwidth(track),abs(fract(track)-0.5));
        float pulse = 0.32+0.68*smoothstep(-0.65,0.93,cos(vUv.y*65.0-uTime*2.8));
        float rails = exp(-abs(x-0.95)*83.0);
        vec3 eye = normalize(cameraPosition-vWorld+vec3(0.0,0.0001,0.0));
        float film = pow(max(1.0-abs(eye.y),0.0001),2.0);
        float grain = sin(vWorld.x*12.0+vWorld.z*7.0+2.0*sin(vWorld.z*2.0));
        float joint = smoothstep(0.015,0.06,abs(fract(vUv.y*45.0)-0.5));
        vec3 bed = vec3(0.018,0.055,0.080)*(0.84+0.16*grain) + film*vec3(0.055,0.14,0.17);
        vec3 markings = vec3(1.18,0.36,0.045)*chevron*pulse*(1.0-smoothstep(0.58,0.75,x));
        float coverage = clamp(0.76+film*0.16+chevron*0.14+rails*0.19,0.0,1.0);
        gl_FragColor = vec4((bed+markings)*mix(0.60,1.0,joint)+vec3(0.03,0.78,0.92)*rails,coverage);
      }
    `
  });
}

export function createRiftMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uTime: { value: 0 } }, vertexShader: uvVertex,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = 2.0*vUv-1.0;
        float r = length(p);
        float a = atan(p.y,p.x+0.0001);
        float spiral = 5.0*a + 18.0*r - 1.55*uTime + 1.4*sin(3.0*a+6.0*r-uTime);
        float filament = pow(max(0.5+0.5*sin(spiral),0.0001),6.0);
        float veil = 0.5+0.5*cos(spiral*2.0+5.0*r+uTime*0.7);
        vec3 fog = mix(vec3(0.12,0.009,0.19),vec3(0.95,0.027,0.12),filament)*(.5+.5*veil);
        vec3 col = vec3(.009,.002,.025)+smoothstep(.06,.43,r)*fog
                 + vec3(1.05,.05,.22)*exp(-abs(r-.94)*42.0);
        gl_FragColor = vec4(col,1.0);
      }
    `
  });
}

export function createBeamMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vN, vEye;
      void main() {
        vec4 p = modelViewMatrix*vec4(position,1.0);
        vN = normalMatrix*normal;
        vEye = -p.xyz;
        gl_Position = projectionMatrix*p;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vEye;
      void main() {
        vec3 n = normalize(vN+vec3(0.0,0.0001,0.0));
        vec3 eye = normalize(vEye+vec3(0.0,0.0001,0.0));
        float rim = pow(max(1.0-abs(dot(n,eye)),0.0001),1.5);
        gl_FragColor = vec4(vec3(1.30,0.23+0.16*rim,0.018),0.24+0.32*rim);
      }
    `
  });
}

export function createOrbitalMaterial(pillar) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    forceSinglePass: true, blending: THREE.AdditiveBlending, vertexShader: uvVertex,
    fragmentShader: pillar ? /* glsl */ `
      uniform float uTime, uOpacity;
      varying vec2 vUv;
      void main() {
        float twist = cos(6.2831853*(vUv.x*3.0-vUv.y*5.0+uTime*1.7));
        float filament = smoothstep(0.76,0.99,twist);
        gl_FragColor=vec4(mix(vec3(0.95,0.16,0.025),vec3(2.2,0.72,0.12),filament),
          (0.055+filament*0.68)*uOpacity);
      }
    ` : /* glsl */ `
      uniform float uTime, uOpacity;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv*2.0-1.0;
        float r=length(p), a=atan(p.y,p.x+0.0001);
        float aa=max(fwidth(r),0.002);
        float outer=1.0-smoothstep(0.006,0.006+aa,abs(r-0.91));
        float middle=(1.0-smoothstep(0.014,0.014+aa,abs(r-0.78)))
                     *smoothstep(-0.2,0.1,cos(6.0*a-8.0*uTime));
        float inner=(1.0-smoothstep(0.007,0.007+aa,abs(r-0.51)))
                    *smoothstep(-0.4,0.0,cos(3.0*a+4.0*uTime));
        float ticks=smoothstep(0.97,0.997,cos(32.0*a+uTime*3.0))
                  *smoothstep(0.82,0.83,r)*(1.0-smoothstep(0.89,0.90,r));
        gl_FragColor=vec4(1.6,0.61+inner*0.18,0.11,min(1.0,outer+middle+inner+ticks)*uOpacity);
      }
    `
  });
}

export function createFireballMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uAge: { value: 0 }, uTint: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `
      uniform float uAge;
      varying vec3 vP, vRay;
      void main() {
        vP = position;
        float puff = sin(5.0*vP.x+uAge*3.0)*sin(7.0*vP.y-uAge*4.0)*cos(6.0*vP.z);
        vec4 mv = modelViewMatrix*vec4(position*(1.0+0.14*puff),1.0);
        vRay = vec3(dot(mv.xyz,modelViewMatrix[0].xyz),dot(mv.xyz,modelViewMatrix[1].xyz),
                    dot(mv.xyz,modelViewMatrix[2].xyz));
        gl_Position = projectionMatrix*mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAge;
      uniform vec3 uTint;
      varying vec3 vP, vRay;
      float turbulence(vec3 p) {
        float f = 0.0;
        for (int i=0; i<3; i++) {
          f += abs(dot(sin(p),cos(p.yzx)))*0.28/float(i+1);
          p = p.yzx*2.19+vec3(0.7,1.2,0.4);
        }
        return f;
      }
      void main() {
        vec3 ray = normalize(vRay+vec3(0.0,0.0001,0.0));
        float chord = max(0.0,-2.0*dot(vP,ray));
        vec3 emission=vec3(0.0);
        float alpha=0.0;
        for(int i=0;i<4;i++) {
          vec3 samplePos=vP+ray*chord*(float(i)+0.5)*0.25;
          vec3 p=samplePos*3.5+vec3(0.0,-2.5*uAge,uAge);
          float gas=turbulence(p+0.65*sin(p.zxy));
          float heat=clamp(0.64+gas*0.71+0.23*(1.0-length(samplePos))-uAge*1.31,0.0,1.0);
          float density=smoothstep(0.02,0.45,gas+0.64-uAge*1.42)*chord*0.40;
          vec3 soot=mix(vec3(0.045,0.014,0.019),uTint*0.85,smoothstep(0.17,0.68,heat));
          vec3 plasma=mix(soot,vec3(2.8,0.82,0.095),smoothstep(0.66,1.0,heat));
          emission+=(1.0-alpha)*density*plasma;
          alpha+=(1.0-alpha)*density;
        }
        gl_FragColor=vec4(emission/max(alpha,0.0001),alpha*(1.0-uAge*uAge));
      }
    `
  });
}
