import * as THREE from 'three';

export function canvasMap(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function enamelPlate(label, dark = true, sub = '') {
  return canvasMap(512, 128, (c,w,h) => {
    c.fillStyle = dark ? '#203537' : '#f1ead4';
    c.fillRect(0,0,w,h);
    c.strokeStyle = dark ? '#d2bd86' : '#283237';
    c.lineWidth = 5;
    c.strokeRect(7,7,w-14,h-14);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = c.strokeStyle;
    c.font = 'bold ' + (sub ? 58 : 78) + 'px Georgia, serif';
    c.fillText(label,w/2,sub ? 50 : 66,w-58);
    if (sub) {
      c.font = '20px sans-serif';
      c.fillText(sub,w/2,98);
    }
  });
}

let contactMaterial;
export function contactShadow(width, length) {
  if (!contactMaterial) {
    const map = canvasMap(128,256,(c,w,h) => {
      c.scale(w,h);
      const g = c.createRadialGradient(0.5,0.5,0.1,0.5,0.5,0.5);
      g.addColorStop(0,'rgba(8,7,10,0.84)');
      g.addColorStop(0.6,'rgba(8,7,10,0.69)');
      g.addColorStop(1,'rgba(8,7,10,0)');
      c.fillStyle = g;
      c.fillRect(0,0,1,1);
      for(const x of [.16,.84]) for(const y of [.23,.77]){
        c.save();c.translate(x,y);c.scale(.115,.087);
        const tire=c.createRadialGradient(0,0,0,0,0,1);
        tire.addColorStop(0,'rgba(11,10,10,.70)');tire.addColorStop(1,'rgba(11,10,10,0)');
        c.fillStyle=tire;c.fillRect(-1,-1,2,2);c.restore();
      }
    });
    contactMaterial = new THREE.MeshBasicMaterial({map, transparent:true, depthWrite:false,
      polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1});
  }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width,length).rotateX(-Math.PI/2), contactMaterial);
  shadow.position.y = 0.03;
  shadow.renderOrder = 1;
  return shadow;
}

export function cabinFinish(kind) {
  const map = canvasMap(256,256,(c,w,h) => {
    c.fillStyle = kind === 'carbon' ? '#30363a' : '#393638';
    c.fillRect(0,0,w,h);
    if (kind === 'carbon') {
      for (let y=0;y<h;y+=4) for (let x=0;x<w;x+=8) {
        c.fillStyle = ((x/8 + y/4)%4<2) ? '#45484a' : '#202528';
        c.fillRect(x,y,7,3);
      }
    } else {
      for (let i=0;i<13000;i++) {
        c.fillStyle = i%2 ? '#423f40' : '#302d30';
        c.fillRect(hash2D(i,1)*w,hash2D(i,2)*h,1.3,1);
      }
      if (kind === 'grip') {
        c.fillStyle='#18191b';
        for (let y=4;y<h;y+=12) for (let x=4;x<w;x+=12) {
          c.beginPath(); c.arc(x+(y%24?3:0),y,1.9,0,Math.PI*2); c.fill();
        }
      } else {
        c.strokeStyle='#a54f44'; c.lineWidth=2; c.setLineDash([6,4]);
        for (const y of [26,32]) {c.beginPath(); c.moveTo(0,y); c.lineTo(w,y); c.stroke();}
      }
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

function hash2D(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Realistic sunlit coastal highway asphalt texture (albedo + roughness/bump)
 * with micro-aggregate stone grain, tire wear tracks, crisp double-yellow centerlines,
 * dashed lane dividers, and weathered white shoulder stripes.
 */
export function createAsphaltTextures() {
  const w = 1024;
  const h = 1024;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const ctx = albedoCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext('2d');

  // Base warm dark charcoal asphalt
  ctx.fillStyle = '#44413e';
  ctx.fillRect(0, 0, w, h);

  rctx.fillStyle = '#fafafa';
  rctx.fillRect(0, 0, w, h);

  // Subtle tire wear lanes (darker & slightly smoother where wheels roll)
  const wearLanes = [0.13, 0.23, 0.32, 0.42, 0.58, 0.68, 0.77, 0.87];
  for (const laneU of wearLanes) {
    const grad = ctx.createLinearGradient((laneU - 0.08) * w, 0, (laneU + 0.08) * w, 0);
    grad.addColorStop(0, 'rgba(20,22,26,0)');
    grad.addColorStop(0.5, 'rgba(24,22,20,0.24)');
    grad.addColorStop(1, 'rgba(20,22,26,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const rgrad = rctx.createLinearGradient((laneU - 0.08) * w, 0, (laneU + 0.08) * w, 0);
    rgrad.addColorStop(0, 'rgba(130,130,130,0)');
    rgrad.addColorStop(0.5, 'rgba(225,225,225,0.65)');
    rgrad.addColorStop(1, 'rgba(130,130,130,0)');
    rctx.fillStyle = rgrad;
    rctx.fillRect(0, 0, w, h);
  }

  // Fine mineral aggregate speckle
  const img = ctx.getImageData(0, 0, w, h);
  const rimg = rctx.getImageData(0, 0, w, h);
  const d = img.data;
  const rd = rimg.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const n1 = hash2D(x * 0.85, y * 0.85);
      const n2 = hash2D(Math.floor(x * 0.25), Math.floor(y * 0.25));
      const grain = (n1 - 0.5) * 26 + (n2 - 0.5) * 14;
      d[idx] = Math.max(18, Math.min(240, d[idx] + grain));
      d[idx + 1] = Math.max(18, Math.min(240, d[idx + 1] + grain));
      d[idx + 2] = Math.max(20, Math.min(245, d[idx + 2] + grain * 0.95));

      const rg = (n1 - 0.5) * 17;
      const rv = Math.max(216, Math.min(255, rd[idx] + rg));
      rd[idx] = rd[idx + 1] = rd[idx + 2] = rv;
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  // Subtle tar expansion seams across road
  ctx.strokeStyle = 'rgba(24, 22, 20, 0.24)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 2; i++) {
    const sy = Math.floor((i + 0.35) * (h / 6));
    ctx.beginPath();
    ctx.moveTo(w * 0.08, sy);
    for (let sx = w * 0.12; sx <= w * 0.92; sx += 48) {
      ctx.lineTo(sx, sy + (hash2D(sx, sy) - 0.5) * 8);
    }
    ctx.stroke();
  }

  // Coastal dust along outer shoulder edges
  const dustL = ctx.createLinearGradient(0, 0, w * 0.085, 0);
  dustL.addColorStop(0, 'rgba(176, 152, 122, 0.45)');
  dustL.addColorStop(1, 'rgba(176, 152, 122, 0)');
  ctx.fillStyle = dustL;
  ctx.fillRect(0, 0, w * 0.085, h);

  const dustR = ctx.createLinearGradient(w, 0, w * 0.915, 0);
  dustR.addColorStop(0, 'rgba(176, 152, 122, 0.42)');
  dustR.addColorStop(1, 'rgba(176, 152, 122, 0)');
  ctx.fillStyle = dustR;
  ctx.fillRect(w * 0.915, 0, w * 0.085, h);

  // Crisp solid white shoulder lines
  ctx.fillStyle = 'rgba(238, 234, 224, 0.86)';
  ctx.fillRect(w * 0.072, 0, w * 0.015, h);
  ctx.fillRect(w * 0.913, 0, w * 0.015, h);

  // Center double-yellow coastal highway lines (California Hwy 1 / Mediterranean scenic vibe)
  ctx.fillStyle = 'rgba(232, 174, 52, 0.92)';
  ctx.fillRect(w * 0.483, 0, w * 0.012, h);
  ctx.fillRect(w * 0.505, 0, w * 0.012, h);

  // Subtle dashed lane divider within each direction (2+2 wide scenic highway: 2 oncoming, 2 forward)
  ctx.fillStyle = 'rgba(234, 232, 224, 0.74)';
  const dashCount = 4;
  const dashStep = h / dashCount;
  for (let i = 0; i < dashCount; i++) {
    const dy = i * dashStep + dashStep * 0.18;
    const dh = dashStep * 0.46;
    ctx.fillRect(w * 0.278, dy, w * 0.01, dh);
    ctx.fillRect(w * 0.712, dy, w * 0.01, dh);
  }

  // Chipped aggregate breaks the paint edge at sub-stripe scale.
  ctx.fillStyle = 'rgba(45,45,46,0.46)';
  for (let i = 0; i < 4300; i++) {
    ctx.fillRect(hash2D(i, 61) * w, hash2D(i, 17) * h, 1 + hash2D(i, 21) * 3, 1.5);
  }
  const relief = rctx.createImageData(w,h);
  for (let i = 0; i < w * h; i++) {
    const k = i * 4;
    const stone = THREE.MathUtils.clamp(128 + (d[k]-57)*4,0,255);
    relief.data[k]=relief.data[k+1]=relief.data[k+2]=stone;
    relief.data[k+3]=255;
  }
  const bumpMap=canvasMap(w,h,c=>c.putImageData(relief,0,0));
  bumpMap.colorSpace=THREE.NoColorSpace;
  bumpMap.wrapT=THREE.RepeatWrapping;
  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap, bumpMap };
}

/**
 * Stratified Mediterranean limestone / sandstone coastal cliff texture
 */
export function createCliffRockTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Seamless low-frequency fissures break into fine calcite inclusions.
  const grid = Float32Array.from({length: 64 * 64}, (_, i) => hash2D(i, 41));
  function noise(x, y, period) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx *= fx * (3 - 2 * fx);
    fy *= fy * (3 - 2 * fy);
    const at = (a, b) => grid[((b & (period - 1)) * 64) + (a & (period - 1))];
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(ix,iy), at(ix+1,iy), fx),
      THREE.MathUtils.lerp(at(ix,iy+1), at(ix+1,iy+1), fx), fy);
  }
  const pixels = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const warp = noise(u*4,v*4,4);
      const n = noise(8*u+warp*2,8*v-warp,8);
      const vein = Math.abs(noise(u*16+warp, v*16+n,16) - 0.51);
      const bedding = v*9 + warp*.84 + .18*n;
      const seam = Math.abs(bedding-Math.round(bedding));
      const joint = Math.abs(noise(u*16+warp, v*8, 16)-.49);
      const relief = (n-.5)*53 + (warp-.5)*34 + (noise(64*u,64*v,64)-.5)*30
        - 36*Math.exp(-vein*62) - 48*Math.exp(-seam*22) - 34*Math.exp(-joint*70)
        + 14*Math.exp(-Math.abs(seam-.09)*28) + (hash2D(x,y)-.5)*16;
      const k = (y*size+x)*4;
      pixels.data[k]=200+relief; pixels.data[k+1]=194+relief;
      pixels.data[k+2]=182+relief; pixels.data[k+3]=255;
    }
  }
  ctx.putImageData(pixels,0,0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Weathered cut-stone masonry texture for coastal arch tunnels & viaduct bridges
 */
export function createStoneMasonryTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#5c544b';
  ctx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const shade = 84 + Math.floor(hash2D(c + r * 13, r * 7) * 42);
      const warm = Math.floor(hash2D(c * 5, r * 19) * 18);
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.6)}, ${shade - 4})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
    }
  }

  // Subtle exhaust soot darkening bands
  const soot = ctx.createLinearGradient(0, 0, 0, size);
  soot.addColorStop(0, 'rgba(18, 16, 14, 0.34)');
  soot.addColorStop(0.5, 'rgba(18, 16, 14, 0.08)');
  soot.addColorStop(1, 'rgba(18, 16, 14, 0.28)');
  ctx.fillStyle = soot;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Identical UVs on the plaster and lamp mask keep twilight light inside the panes.
export function createVillaTextures() {
  const w=768, h=512;
  const lamps=document.createElement('canvas');
  lamps.width=w; lamps.height=h;
  const glow=lamps.getContext('2d');
  glow.fillStyle='#000';
  glow.fillRect(0,0,w,h);
  const relief=document.createElement('canvas');
  relief.width=w; relief.height=h;
  const finish=relief.getContext('2d');
  // Red is relief, green is roughness. The recessed panes catch sky reflections.
  finish.fillStyle='rgb(143,248,0)';
  finish.fillRect(0,0,w,h);
  const facade=canvasMap(w,h,c=>{
    const plaster=c.createImageData(w,h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const age=11*Math.cos(y*.024+1.4*Math.sin(x*.027)) + (hash2D(x,y)-.5)*16;
      const k=(y*w+x)*4;
      plaster.data[k]=228+age; plaster.data[k+1]=222+age;
      plaster.data[k+2]=208+age; plaster.data[k+3]=255;
    }
    c.putImageData(plaster,0,0);
    for(let floor=0;floor<2;floor++) for(let bay=0;bay<3;bay++){
      const x=128+256*bay, y=54+236*floor;
      finish.fillStyle='rgb(92,233,0)';finish.fillRect(x-36,y-4,72,109);
      finish.fillStyle='rgb(73,75,0)';
      const cast=c.createLinearGradient(0,y-9,0,y+165);
      cast.addColorStop(0,'rgba(49,39,25,.32)');cast.addColorStop(1,'rgba(63,50,37,0)');
      c.fillStyle=cast;c.fillRect(x-79,y-4,164,168);
      c.fillStyle='#b8aa8f';c.fillRect(x-42,y-10,84,119);
      c.fillStyle='#524d41';c.fillRect(x-36,y-4,72,109);
      const glass=c.createLinearGradient(0,y,0,y+97);
      glass.addColorStop(0,'#283c45');glass.addColorStop(.55,'#546a6e');
      glass.addColorStop(.58,'#314441');glass.addColorStop(1,'#293635');
      glow.fillStyle=(floor+bay)%3===1?'#434343':'#d9d9d9';
      for(let j=0;j<3;j++) for(let i=0;i<2;i++){
        c.fillStyle=glass;c.fillRect(x-31+i*32,y+j*33,29,30);
        glow.fillRect(x-31+i*32,y+j*33,29,30);
        finish.fillRect(x-31+i*32,y+j*33,29,30);
      }
      for(const left of [x-75,x+40]){
        finish.fillStyle='rgb(181,230,0)';finish.fillRect(left,y-3,34,106);
        c.fillStyle='#32493e';c.fillRect(left,y-3,34,106);
        for(let l=0;l<14;l++){
          c.fillStyle='#586859';c.fillRect(left+3,y+l*7,28,2);
          c.fillStyle='#233c32';c.fillRect(left+3,y+l*7+2,28,3);
          finish.fillStyle='rgb(153,220,0)';finish.fillRect(left+3,y+l*7+2,28,3);
        }
      }
      c.fillStyle='#d2c3a9';c.fillRect(x-46,y-12,92,7);
      c.fillStyle='#918571';c.fillRect(x-47,y+103,94,8);
      c.fillStyle='#e7d8bd';c.fillRect(x-49,y+101,98,4);
      finish.fillStyle='rgb(212,236,0)';finish.fillRect(x-49,y+101,98,8);
      finish.fillRect(x-46,y-12,92,7);
    }
  });
  const windowMask=new THREE.CanvasTexture(lamps);
  const facadeFinish=new THREE.CanvasTexture(relief);
  facadeFinish.anisotropy=4;
  const tiles=canvasMap(256,256,(c,w,h)=>{
    for(let row=0;row<8;row++) for(let col=0;col<8;col++){
      const x=col*32,y=row*32, variation=Math.round(22*hash2D(col,row));
      const roll=c.createLinearGradient(x,0,x+32,0);
      roll.addColorStop(0,'#784333');
      roll.addColorStop(.26,'rgb('+(177+variation)+',104,73)');
      roll.addColorStop(.52,'#d39061');roll.addColorStop(.79,'#a05c40');roll.addColorStop(1,'#653e30');
      c.fillStyle=roll;c.fillRect(x,y,32,32);
      c.strokeStyle='#724334';c.lineWidth=2;
      c.beginPath();c.moveTo(x,y+29);c.quadraticCurveTo(x+14,y+35,x+32,y+29);c.stroke();
    }
    c.fillStyle='rgba(84,58,43,.18)';
    for(let i=0;i<3200;i++) c.fillRect(hash2D(i,11)*w,hash2D(i,29)*h,1.4,1);
  });
  tiles.wrapS=tiles.wrapT=THREE.RepeatWrapping;
  return {facade,facadeFinish,windowMask,tiles};
}

/**
 * Procedural golden-hour / noon / twilight environment PMREM for photorealistic car clearcoat reflections
 */
export function createCoastalEnvMap(renderer, moodConfig) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0.0, moodConfig.envZenith);
  skyGrad.addColorStop(0.38, moodConfig.envMid);
  skyGrad.addColorStop(0.50, moodConfig.envHorizon);
  skyGrad.addColorStop(0.54, moodConfig.envSea);
  skyGrad.addColorStop(1.0, moodConfig.envGround);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Bright sun lobe for crisp clearcoat highlights across car hood & fenders
  const sunX = w * (0.5 + Math.atan2(moodConfig.sunDir.z, moodConfig.sunDir.x) / (Math.PI * 2));
  const sunY = h * (0.5 - Math.asin(moodConfig.sunDir.y) / Math.PI);
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 96);
  sunGrad.addColorStop(0, 'rgba(255, 252, 240, 1.0)');
  sunGrad.addColorStop(0.22, moodConfig.envSunGlow);
  sunGrad.addColorStop(1, 'rgba(255, 160, 80, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle reflected bright horizon strip for glossy automotive body-line highlights
  const strip = ctx.createLinearGradient(0, h * 0.45, 0, h * 0.55);
  strip.addColorStop(0, 'rgba(255, 235, 200, 0)');
  strip.addColorStop(0.5, 'rgba(255, 232, 195, 0.55)');
  strip.addColorStop(1, 'rgba(255, 235, 200, 0)');
  ctx.fillStyle = strip;
  ctx.fillRect(0, h * 0.45, w, h * 0.1);

  // Break the inland reflection into terraces. The seaward half retains a clean bright horizon.
  ctx.fillStyle = moodConfig.envGround;
  ctx.beginPath();
  ctx.moveTo(0,h);
  for (let x = 0; x <= w; x++) {
    const a = (x/w-0.5)*Math.PI*2;
    const relief = Math.max(0, -Math.cos(a)) * (0.14+0.04*Math.sin(5*a)+0.018*Math.cos(17*a));
    ctx.lineTo(x,h*(0.62-relief));
  }
  ctx.lineTo(w,h);
  ctx.fill();
  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return rt;
}

/**
 * Live-updating Cockpit Dashboard Instrument Cluster CanvasTexture
 * Renders an authentic luxury Italian GT analog tachometer + digital speedometer + gear display
 */
export function createCockpitCluster() {
  const w = 512, h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  let lastDraw = -1;

  function label(text, x, y, size, color, align = 'left') {
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px "Segoe UI", sans-serif';
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
  }

  function update(state, nowSec) {
    if (nowSec - lastDraw < 1 / 24) return;
    lastDraw = nowSec;
    ctx.fillStyle = '#09121a';
    ctx.fillRect(0, 0, w, h);
    const start = .78 * Math.PI, span = 1.44 * Math.PI;
    const cx = 157, cy = 98, r = 83;
    const angle = rpm => start + span * THREE.MathUtils.clamp(rpm / 8500, 0, 1);
    function arc(from, to, ink, width) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cx, cy, r, angle(from), angle(to));
      ctx.stroke();
    }
    arc(0, 8500, '#394859', 12);
    arc(7000, 8500, '#e74235', 12);
    arc(0, state.rpm, state.rpm > 7000 ? '#ff7954' : '#f8cc77', 6);
    for (let i = 0; i <= 16; i++) {
      const a = angle(i * 500), dx = Math.cos(a), dy = Math.sin(a);
      const major = i % 2 === 0;
      ctx.strokeStyle = i >= 14 ? '#ff715a' : '#cdd5dc';
      ctx.lineWidth = major ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + dx * (r - 8), cy + dy * (r - 8));
      ctx.lineTo(cx + dx * (r - (major ? 15 : 12)), cy + dy * (r - (major ? 15 : 12)));
      ctx.stroke();
      if (major) label(String(i/2), cx+dx*57, cy+dy*57+5, 15, ctx.strokeStyle, 'center');
    }
    label(String(state.gear), cx, cy + 14, 54, '#ffffff', 'center');
    label('GEAR', cx, cy + 33, 14, '#f2c276', 'center');
    label('RPM × 1000', cx, 180, 15, '#c2ced5', 'center');

    label(String(Math.round(state.speedKmh)), 264, 94, 78, '#ffffff');
    label('KM/H', 423, 93, 18, '#e6ecef');
    const charge = THREE.MathUtils.clamp(state.boost, 0, 1);
    label('N₂O', 271, 132, 22, '#79e9ff');
    const lineBar=state.boostPressure*(48+6*charge);
    label(lineBar.toFixed(1) + ' BAR', 475, 130, 19, '#ddf7ff', 'right');
    ctx.fillStyle = '#344651';
    ctx.fillRect(272, 141, 203, 10);
    ctx.fillStyle = state.boosting ? '#a7faff' : '#38cce5';
    ctx.fillRect(272, 141, 203 * charge, 10);
    label(Math.round(charge*100) + '%', 475, 176, 17, '#e1eff4', 'right');
    texture.needsUpdate = true;
  }
  return { texture, update };
}
