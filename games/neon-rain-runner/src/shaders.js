import * as THREE from 'three';

export function createWetRoadMaterial() {
  const vectors = () => Array.from({ length: 8 }, () => new THREE.Vector3());
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uScroll: { value: 0 }, uOverdrive: { value: 0 },
      uBikePos: { value: new THREE.Vector3() },
      uTrafficPos: { value: vectors() }, uTrafficCol: { value: vectors() },
      uTrafficCount: { value: 0 }, uFogColor: { value: new THREE.Color(0x10182a) },
      uFogDensity: { value: .0068 }
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
      }`,
    fragmentShader: `
      uniform float uTime, uScroll, uOverdrive, uFogDensity;
      uniform vec3 uBikePos, uFogColor;
      uniform vec3 uTrafficPos[8], uTrafficCol[8];
      uniform int uTrafficCount;
      varying vec3 vWorld;

      float hash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f *= f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
                   mix(hash(i+vec2(0,1)), hash(i+1.), f.x), f.y);
      }
      // Signed radial slope, visible only as a brief disturbance of reflected light.
      float dropSlope(vec2 road, float pixel) {
        vec2 cell = floor(road * 4.);
        float seed = hash(cell);
        vec2 d = fract(road * 4.) - .32 - .35 * vec2(seed, hash(cell + 19.));
        float age = fract(uTime * 2.8 + seed * 15.);
        float wave = (length(d) - age * .30) * 31.;
        return wave * exp(-wave * wave) * (1. - age) * (1. - age)
               * (1. - smoothstep(.016,.065,pixel));
      }
      float stripe(float distanceToLine, float width, float aa) {
        return 1. - smoothstep(width, width + aa, distanceToLine);
      }
      // Axial lobe following the projected world-space emitter towards the eye.
      float reflection(vec3 source, float reach, float width, float slope) {
        float z = vWorld.z - source.z;
        float travel = max(z, 0.);
        float toEye = clamp(travel / max(2., cameraPosition.z - source.z), 0., 1.);
        float x = mix(source.x, cameraPosition.x, toEye * .55);
        float dx = (vWorld.x - x + slope) / (width * (1. + travel * .045));
        return exp(-dx*dx - travel/reach + min(0.,z) * 1.8)
             * (1. - smoothstep(reach*2., reach*4., travel));
      }
      void main() {
        vec2 road = vec2(vWorld.x, vWorld.z - uScroll);
        float x = road.x;
        float pixel = max(fwidth(road.x), fwidth(road.y));
        float coarse = noise2(road * vec2(.39,.23));
        float wet = smoothstep(.29,.70,coarse*.69 + noise2(road*1.13)*.31);
        float grit = mix(noise2(road * 43.), .5, smoothstep(.012,.08,pixel));
        float chop = mix(noise2(road * vec2(3.2,9.4)), .52, smoothstep(.04,.33,pixel));
        float flutes = noise2(road * vec2(6.8,.47));
        float slope = (chop-.5)*(.19-.11*wet) + wet*.08*dropSlope(road,pixel);
        float gloss = (.13 + wet*.87) * (.19 + .81*smoothstep(.23,.77,chop*.62+flutes*.38));
        vec3 col = mix(vec3(.016,.020,.026), vec3(.006,.010,.017), wet) * (.64+.72*grit);
        vec3 cyan = vec3(.013,.78,1.05), pink = vec3(1.05,.024,.22), amber = vec3(1.,.44,.065);
        float aa = clamp(fwidth(x), .009, .16);
        float divider = min(abs(x),abs(abs(x)-4.2));
        float dash = smoothstep(.0,.10,mod(road.y,10.5))*(1.-smoothstep(3.2,3.32,mod(road.y,10.5)));
        float edge = stripe(abs(abs(x)-8.53),.048,aa);
        col += (vec3(.27,.32,.34)*stripe(divider,.044,aa)*dash + amber*.46*edge)*(.56+.44*grit);

        // Each bay has separate reflected sign tubes and broken pools of sodium downlight.
        for (int i = 0; i < 4; ++i) {
          float k = float(i), side = mod(k,2.)*2.-1.;
          float phase = road.y+22.-k*4.6;
          float along = mod(phase,42.)-4.;
          float envelope = smoothstep(-4.,-.8,along)*(1.-smoothstep(22.,38.,along));
          float seed = hash(vec2(floor(phase/42.),k));
          vec3 emitter = vec3(side*(4.8+seed*3.6),4.,vWorld.z-along);
          vec3 tint = i==2 ? amber : (side<0. ? pink : cyan);
          col += tint*reflection(emitter,10.5,.090+seed*.23,slope)*gloss*envelope*1.45;
        }
        col += mix(pink,cyan,step(0.,x))*gloss*.42*exp(-abs(abs(x)-8.75)*2.5);

        for (int i = 0; i < 8; ++i) {
          if (i >= uTrafficCount) break;
          vec3 p = uTrafficPos[i];
          float lamp = reflection(p, 5.+p.y*3., .20+p.y*.06, slope);
          col += uTrafficCol[i] * lamp * (.17+1.95*gloss);
        }
        for (int i = 0; i < 2; ++i) {
          vec3 p = uBikePos + vec3((float(i)*2.-1.)*.39,0.,1.38);
          col += mix(pink,cyan,.26+uOverdrive*.52)*reflection(p,2.6,.11,slope)
               * (.12+.93*gloss);
        }

        float joint = abs(mod(road.y+12.,28.)-14.);
        col *= 1.-.74*stripe(joint,.026,clamp(fwidth(road.y),.012,.18));
        col += vec3(.13,.14,.16)*stripe(abs(joint-.066),.012,.014)*gloss;
        float studX = min(divider,abs(abs(x)-8.53));
        vec2 stud = vec2(studX, abs(mod(road.y+4.,7.)-3.5));
        float socket = length(stud/vec2(.115,.17));
        float lens = length(stud/vec2(.06,.102));
        col *= .45+.55*smoothstep(.85,1.13,socket);
        col += mix(cyan,amber,step(7.,abs(x))) * (2.8*exp(-lens*lens*2.)+.12*exp(-socket));
        float dist = length(cameraPosition-vWorld);
        col = mix(uFogColor, col, exp(-dist*dist*uFogDensity*uFogDensity));
        gl_FragColor = vec4(col,1.);
      }`
  });
}

export function createCyberSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uLightning: { value: 0 }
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
      uniform float uLightning;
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
          p *= 2.06;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Deep stormy cyber-night sky with warm magenta/cyan urban light pollution
        vec3 zenith  = vec3(0.014, 0.020, 0.048);
        vec3 mid     = vec3(0.042, 0.045, 0.115);
        vec3 horizon = vec3(0.11, 0.065, 0.175);

        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.24, h));
        col = mix(col, zenith, smoothstep(0.18, 0.72, h));

        // Forward neon city horizon glow (toward -Z)
        float fwd = max(-d.z / max(0.0001, length(d.xz)), 0.0);
        float horizBand = exp(-h * 7.5);
        col += vec3(0.0, 0.34, 0.48) * pow(fwd, 2.5) * horizBand * 0.75;
        col += vec3(0.42, 0.07, 0.26) * pow(max(0.0, -d.x), 1.6) * horizBand * 0.55;

        // Moving storm clouds lit from below by the neon megacity
        if (d.y > 0.01) {
          vec2 cuv = d.xz / (d.y + 0.18) * 0.65 + vec2(uTime * 0.015, uTime * 0.025);
          float c = fbm(cuv * 2.4);
          float cloudMask = smoothstep(0.38, 0.78, c) * smoothstep(0.01, 0.14, d.y) * (1.0 - smoothstep(0.18, 0.85, d.y));
          vec3 cloudGlow = mix(vec3(0.05, 0.09, 0.18), vec3(0.24, 0.12, 0.28), pow(fwd, 2.0));
          cloudGlow += vec3(0.65, 0.82, 1.0) * uLightning * 0.65;
          col = mix(col, cloudGlow, cloudMask * 0.75);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}
