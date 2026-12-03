import * as THREE from 'three';
import { surface, TAU } from './geometry.js';

const basalt=new THREE.Color(0x414859), ochre=new THREE.Color(0x967660);
const ash=new THREE.Color(0xb7a185), moss=new THREE.Color(0x437742);
const jungle=new THREE.Color(0x17583e), sand=new THREE.Color(0xe6bc79);
const c=new THREE.Color();
const {sin,cos,abs,pow,max}=Math;
const saturate=x=>THREE.MathUtils.clamp(x,0,1);
const mix=THREE.MathUtils.lerp;

function rockColor(a,v,seed,green=0) {
  const seam=sin(48*v+1.64*sin(3*a+seed)+.58*sin(9*a-.5*seed));
  const ridge=.5+.5*cos(11*a+seed+v*2);
  c.copy(basalt).lerp(ochre,.17+.42*ridge+.15*sin(v*17+seed));
  c.lerp(ash,.36*pow(max(0,seam),4));
  c.lerp(moss,saturate(green)*(.78+.18*ridge));
  return c.multiplyScalar(.83+.17*ridge+.10*seam);
}

// Build the cliff and sample the same eroded face for its waterfall lip.
export function cliffShape(rx,rz,height,seed) {
  function point(a,v) {
    const flutes=.065*cos(5*a+seed)+.052*cos(11*a+1.5*v+seed)+.043*sin(18*a+2*v-seed);
    const layer=v*8.0+.22*sin(3*a+seed)+.15*sin(7*a-v);
    const ledge=.044*Math.tanh(4*sin(TAU*layer));
    const radius=1-.19*v+flutes+ledge+.04*sin(v*9+seed);
    const rim=height*(1+.08*sin(3*a+seed)+.035*cos(8*a-seed));
    return [rx*radius*cos(a),-2+(rim+2)*v,rz*radius*sin(a)];
  }
  const wall=surface(64,30,(u,v)=>{
    const a=u*TAU, green=saturate((v-.72)*3.4+.18*sin(6*a+seed));
    return [...point(a,v),rockColor(a,v,seed,green)];
  },true);
  const cap=surface(64,9,(u,v)=>{
    const a=u*TAU,p=point(a,1),inset=1-v*.998;
    const h=mix(p[1],height+1.1,Math.min(1,v*2));
    return [p[0]*inset,h,p[2]*inset,c.copy(moss).lerp(jungle,.35+.25*sin(a*6)*inset+.23*v)];
  },true);
  return {wall,cap,point};
}

export function beachShape(rx,rz,seed) {
  return surface(52,12,(u,v)=>{
    const a=u*TAU,r=.003+v*.997;
    const coast=1+.07*sin(3*a+seed)+.033*cos(6*a);
    return [rx*r*coast*cos(a),2.05-3.45*pow(r,2.6)+.09*sin(a*8+r*11)*r,
      rz*r*coast*sin(a),c.copy(sand).lerp(ash,.13*r).multiplyScalar(1+.09*cos(r*28+a))];
  });
}

export function collarShape(rx,rz,width,seed=0) {
  return surface(64,7,(u,v)=>{
    const a=TAU*u, r=1+(v-.40)*width;
    const d=1+.044*sin(3*a+seed)+.027*cos(7*a);
    return [cos(a)*rx*r*d,0,sin(a)*rz*r*d];
  });
}

// One shared crown mesh contains curved trunks, ribbed fronds and individual tapered leaflets.
export function palmGeometry() {
  const trunk=surface(10,16,(u,v)=>{
    const a=TAU*u, r=(.23-.12*v)*(1+.09*cos(v*16*Math.PI));
    return [1.02*v*v+r*cos(a),5.45*v,r*sin(a)-.43*v*v,
      c.setHex(0x947650).multiplyScalar(.80+.20*cos(v*16*Math.PI)+.12*sin(a))];
  },true);
  const pieces=[trunk], crown=[1.02,5.45,-.43];
  for (let nut = 0; nut < 4; nut++) {
    const angle = nut * 2.39996;
    const fruit = new THREE.Color(nut % 2 ? 0x677641 : 0x987644);
    pieces.push(surface(8, 6, (u, v) => {
      const a = TAU * u, b = Math.PI * v, r = .19 * sin(b);
      return [crown[0] + .19 * cos(angle) + r * cos(a), crown[1] - .18 + .25 * cos(b),
        crown[2] + .19 * sin(angle) + r * sin(a), fruit];
    }));
  }
  for(let f=0;f<11;f++){
    const a=f*2.39996,len=3.55+.58*sin(f*4.1);
    const along=t=>[crown[0]+cos(a)*t*len,crown[1]+sin(t*Math.PI)*1.02-(.58+.88*(f%3)/2)*t*t+.32*(f%2)*t,
      crown[2]+sin(a)*t*len];
    const leaf=new THREE.Color(f%3===0?0x86af45:f%3===1?0x33934f:0x227448);
    pieces.push(surface(2,8,(u,t)=>{
      const p=along(t),w=(u-.5)*(.10*(1-t)+.016);
      return [p[0]-sin(a)*w,p[1]+.018*(1-abs(2*u-1)),p[2]+cos(a)*w,leaf];
    }));
    for(let j=0;j<9;j++) for(const s of [-1,1]){
      const t=.075+j*.098, width=(.21+.42*sin(Math.PI*t))*(1-.37*t);
      pieces.push(surface(2,2,(u,v)=>{
        const p=along(Math.min(1,t+v*.116+(u-.5)*.14*(1-.95*v)));
        const w=s*width*v;
        return [p[0]-sin(a)*w,p[1]-.24*v*v+.07*(1-abs(u*2-1))*(1-v),p[2]+cos(a)*w,
          c.copy(leaf).multiplyScalar(.78+.24*v+.13*u)];
      }));
    }
  }
  return pieces;
}

export function archShape(seed) {
  function point(a,b) {
    const reach=22.6+1.1*sin(2*a+seed);
    const axisY=-3.1+26.8*pow(max(0,sin(a)),.69)+1.2*sin(a*3+seed)*sin(a);
    const lumps=.60*sin(11*a+seed+.55*cos(b))+.41*cos(19*a+2*b)+.28*sin(b*7+2*a);
    const shoulder=1.35*pow(abs(cos(a)),3);
    const r=2.65+lumps+shoulder+.4*sin(5*a);
    return [(reach+r*cos(b))*cos(a)+1.5*sin(a*2),axisY+r*cos(b)*sin(a),
      2.1*sin(2*a+seed)+(.95*r+1.55)*sin(b)];
  }
  const geo=surface(22,80,(u,v)=>{
    const a=v*Math.PI,b=u*TAU;
    const veg=saturate((cos(b)*sin(a)-.52)*2.9+.15*sin(12*a));
    return [...point(a,b),rockColor(b,a/Math.PI,seed,veg)];
  });
  return {geo,point};
}

export function volcanoGeometry() {
  const profile=[[113,-4],[91,4],[72,12],[55,19],[40,29],[29,42],[20,55],[13,66],[9.5,68],[6.2,59],[.08,56]];
  return surface(84,profile.length-1,(u,v)=>{
    const a=u*TAU, j=Math.round(v*(profile.length-1)),[r,y]=profile[j];
    const flute=.068*cos(8*a+.35*j)+.049*cos(15*a-.18*j)+.045*cos(3*a+.1*j);
    const x=r*(1+flute)*cos(a)-v*9;
    const elev=y+.043*r*sin(6*a+.13*j)+saturate((j-5)/2)*(1.6*sin(4*a)+.95*cos(9*a));
    const green=1-saturate((y-16)/29+.25*sin(8*a+.3*j));
    return [x,elev,r*(1+flute)*sin(a)*.72,rockColor(a,y/69,.7,green)];
  },true);
}

export function seaStack(seed) {
  const shelves=[1.1,1,.84,.94,.67,.61,.42,.36,.055];
  return surface(15,8,(u,v)=>{
    const a=u*TAU, j=Math.round(v*8);
    const r=shelves[j]*(.88+.15*cos(3*a+seed)+.14*sin(7*a-v*3));
    return [r*cos(a)+.26*v*v,v-.13+.08*v*sin(a*3+seed),
      r*sin(a)*.82+.15*v,rockColor(a,v,seed,.14*v)];
  },true);
}

export function mineralMaterial() {
  // A small tiling mineral grain gives the rock visible bedding between the modeled ledges.
  const canvas=document.createElement('canvas'); canvas.width=256; canvas.height=128;
  const ctx=canvas.getContext('2d'), im=ctx.createImageData(256,128);
  for(let y=0;y<128;y++) for(let x=0;x<256;x++) {
    const a=x/256*TAU,b=y/128*TAU;
    const beds=Math.cos(7*b+1.55*sin(2*a)+.6*sin(5*a+b));
    const value=220+18*beds+13*Math.random()+5*cos(37*a+4*b);
    const i=4*(y*256+x);
    im.data[i]=im.data[i+1]=im.data[i+2]=value; im.data[i+3]=255;
  }
  ctx.putImageData(im,0,0);
  const tex=new THREE.CanvasTexture(canvas); tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({map:tex,vertexColors:true,roughness:.88,side:THREE.DoubleSide});
}

