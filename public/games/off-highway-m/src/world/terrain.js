// Draws the ground: a grid that gets finer near the eye, eight kinds of ground blended together, and the road painted on.
import * as THREE from '../../vendor/three.js';
import { patch, swapIn } from '../engine/chunks.js';
import { X0, Z0, SIZE, alongLine } from './land.js';

const N = 32;                                          // squares along one side of a patch
export const LAYERS = 10;                              // lawn, pasture, rough, leaves, dirt, mud, gravel, corn stubble, asphalt, bean stubble
export const VERT = /* glsl */`
uniform highp sampler2D uH; uniform vec3 uEye; uniform float uR0;
float hAt(vec2 p){ p=clamp(p,0.,${SIZE}.); vec2 i=floor(p),f=p-i; ivec2 a=ivec2(i),b=min(a+1,ivec2(${SIZE}));
  return mix(mix(texelFetch(uH,a,0).r,texelFetch(uH,ivec2(b.x,a.y),0).r,f.x),mix(texelFetch(uH,ivec2(a.x,b.y),0).r,texelFetch(uH,b,0).r,f.x),f.y); }
float landY(vec2 xz){ return hAt(xz-vec2(${X0}.,${Z0}.)); }
`;
const PLACE = /* glsl */`
vec2 gp=position.xz; float stp=aPatch.z/${N}.; vec2 wp0=aPatch.xy+gp*stp; float hh=landY(wp0);
float dist=distance(uEye,vec3(wp0.x,hh,wp0.y)); float rng=uR0*exp2(aPatch.w); float mk=clamp((dist/rng-.72)/.24,0.,1.);
vec2 odd=fract(gp*.5)*2.; vec2 wxz=wp0-odd*stp*mk; vec3 transformed=vec3(wxz.x,landY(wxz),wxz.y);
`;
const FRAG_HEAD = /* glsl */`
uniform sampler2D tNor,tW0,tW1; uniform sampler2D tRoad; uniform highp sampler2DArray tAlb,tNra; uniform sampler2D tCrop;
uniform float uRow[16]; uniform float uKind[16]; uniform float uPaved;
varying vec2 vXZ;
vec4 lay; vec3 nLay;
const float SC[${LAYERS}]=float[](1.9,2.6,2.8,2.4,3.0,3.2,1.7,3.05,2.6,3.05);
const float SMOOTHK[${LAYERS}]=float[](.7,.7,.7,.75,.6,.5,.55,.65,.5,.65);
`;
const FRAG_COL = /* glsl */`
if(cutAt(vXZ)) discard;
vec2 lu=(vXZ-vec2(${X0}.,${Z0}.))/${SIZE}.; vec2 dX=dFdx(vXZ),dY=dFdy(vXZ); float px=max(length(dX),length(dY));
float n1=vnoise(vXZ*.9),n2=vnoise(vXZ*.13+7.),n3=vnoise(vXZ*.021+3.),n4=vnoise(vXZ*3.7);
vec2 wob=(vec2(vnoise(vXZ*.8+31.),vnoise(vXZ*.8+57.))-.5)*1.5+(vec2(vnoise(vXZ*3.1+11.),vnoise(vXZ*3.1+77.))-.5)*.7;
float eyeD=length(vRel); wob*=1.-smoothstep(120.,400.,eyeD);
vec4 a0=texture2D(tW0,lu+wob/${SIZE}.),a1=texture2D(tW1,lu+wob/${SIZE}.);
float W[${LAYERS}]; W[0]=a0.r;W[1]=a0.g;W[2]=a0.b;W[3]=a0.a;W[4]=a1.r;W[5]=a1.g;W[6]=a1.b;W[7]=a1.a;W[8]=0.;W[9]=0.;
vec4 rd=texture2D(tRoad,lu); float lat=abs(rd.x),alo=rd.y,lane=abs(rd.z); bool isRoad=lat<9.;
float aa=max(fwidth(rd.x),.0005);
int cid=int(texelFetch(tCrop,ivec2(lu*1024.),0).r*255.+.5); float rowA=cid<16?uRow[cid]:0.;
if(cid>0&&cid<16&&uKind[cid]>.5){ W[9]=W[7]; W[7]=0.; }
// two worn tracks with grass between on the lanes
float trk=exp(-pow((lane-.80+(n1-.5)*.12)/.27,2.));
if(rd.w>.5&&rd.w<1.5){ float t=trk*(.55+.45*n1)*smoothstep(3.2,2.,lane); for(int i=0;i<8;i++) W[i]*=1.-t; W[4]+=t*(.55+.45*n2); W[5]+=t*(.45-.45*n2); }
if(rd.w>1.5){ float mid=exp(-pow(lane/.34,2.))*smoothstep(.35,.7,n1*.6+n2*.4); W[1]+=mid*.5*W[6]; W[6]*=1.-mid*.5; }
float paved=isRoad?smoothstep(uPaved-1.5,uPaved+1.5,vXZ.y+(n1-.5)*3.):0.;
float edge=3.42+(n4-.5)*.16+(n1-.5)*.14; float asp=(1.-smoothstep(edge-.03,edge+.05+aa,lat))*paved;
float grv=isRoad?(1.-smoothstep(4.1,5.0,lat+(n4-.5)*.5))*(1.-asp):0.;
for(int i=0;i<8;i++) W[i]*=(1.-asp)*(1.-grv); W[9]*=(1.-asp)*(1.-grv); W[6]+=grv*(1.-asp); W[8]=asp;
vec3 col=vec3(0.),nt=vec3(0.); float rou=0.,aoc=0.,ws=0.,hs=0.;
float farK=smoothstep(35.,160.,eyeD);
for(int i=0;i<${LAYERS};i++){
  float w=W[i]; if(w<.012) continue;
  float s=1./SC[i]; vec2 uv=vXZ*s,gx=dX*s,gy=dY*s;
  if(i==7||i==9){ float c=cos(rowA),q=sin(rowA); mat2 m=mat2(c,-q,q,c); uv=m*uv; gx=m*gx; gy=m*gy; }
  if(i==8){ uv=vec2(rd.x,alo)*s; gx=dFdx(vec2(rd.x,0.))*s+vec2(0.,length(dX)*s*.5); gy=dFdy(vec2(rd.x,0.))*s+vec2(0.,length(dY)*s*.5); }
  vec4 a=textureGrad(tAlb,vec3(uv,float(i)),gx,gy); vec4 b=textureGrad(tNra,vec3(uv,float(i)),gx,gy);
  #ifdef HQ
  if(i!=7&&i!=9&&i!=8){ // a second, turned copy hides the repeat
    mat2 m=mat2(.7986,-.6018,.6018,.7986); vec2 u2=m*uv*.613+vec2(.37,.71); vec4 a2=textureGrad(tAlb,vec3(u2,float(i)),m*gx*.613,m*gy*.613); vec4 b2=textureGrad(tNra,vec3(u2,float(i)),m*gx*.613,m*gy*.613);
    vec2 q=(b2.rg*2.-1.)*m; b2.rg=q*.5+.5; float t=smoothstep(.32,.68,vnoise(vXZ*.37+float(i)*13.)*.6+n1*.4); a=mix(a,a2,t); b=mix(b,b2,t); }
  #endif
  float h=mix(a.a,.5,farK); float k=w*(.06+pow(h,1.6)*1.6); k*=k/(k+.02);
  col+=a.rgb*k; nt.xy+=(b.rg*2.-1.)*k; rou+=b.b*k; aoc+=b.a*k; ws+=k; hs+=h*k;
}
ws=max(ws,1e-4); col/=ws; nt.xy/=ws; rou/=ws; aoc/=ws; hs/=ws;
// slow changes of colour over the fields, as in any real pasture
float grass=W[0]+W[1]+W[2]; col*=mix(vec3(1.),mix(vec3(.80,.84,.72),vec3(1.16,1.08,.98),n3*.55+n2*.45),clamp(grass+.35*W[7]+.35*W[9],0.,1.));
col*=mix(1.,.86+.28*n2,.6);
if(asp>.01){ // paint, tar and wear
  float wear=smoothstep(.18,.62,n1*.45+n4*.4+n2*.25); float y=1.-smoothstep(.052,.052+aa,abs(lat-.135)); float dash=1.;
  float wl=1.-smoothstep(.055,.055+aa,abs(lat-3.08)); float fd=1.-smoothstep(.25,.9,aa);
  col=mix(col,vec3(.62,.40,.045)*(.75+.25*n4),y*asp*(.35+.55*wear)*fd); col=mix(col,vec3(.60,.60,.57)*(.75+.25*n4),wl*asp*(.30+.55*wear)*fd);
  float tar=smoothstep(.985,1.,1.-abs(vnoise(vec2(alo*.11,rd.x*.35))-.5)*2.)*smoothstep(.3,.6,n2); col*=1.-.55*tar*asp; rou=mix(rou,.45,tar*asp*.7);
  float wt=exp(-pow((lat-1.05)/.42,2.))+exp(-pow((lat-2.6)/.38,2.)); col*=1.-.10*wt*asp; rou-=.07*wt*asp;
}
if(grv>.01){ float wt=exp(-pow((lat-.95)/.46,2.))+exp(-pow((lat-2.55)/.42,2.)); col*=1.+.10*wt*grv; nt.xy*=1.-.55*wt*grv; float ridge=exp(-pow((lat-1.75)/.3,2.))+exp(-pow(lat/.28,2.)); aoc*=1.-.12*ridge*grv; }
// puddles where it is low and muddy
float pud=uWeather.y*smoothstep(.62,.30,hs+n1*.25)*clamp(W[5]*1.4+W[4]*.8+trk*step(.5,rd.w)*.9+W[7]*.25+asp*.10,0.,1.); pud=smoothstep(.25,.5,pud);
col=mix(col,col*.38,pud); rou=mix(rou,.04,pud); nt.xy*=1.-pud;
diffuseColor.rgb=col;
`;
export class Terrain {
  constructor(land, tex, q) {
    this.land = land; this.q = q; const V = SIZE + 1;
    const h = new THREE.DataTexture(land.h, V, V, THREE.RedFormat, THREE.FloatType); h.minFilter = h.magFilter = THREE.NearestFilter; h.needsUpdate = true; this.hTex = h;
    this.norTex = normals(land); this.w = land.w.map(a => mipTex(a, SIZE)); this.roadTex = roadField(land);
    const crop = new THREE.DataTexture(land.crops, 1024, 1024, THREE.RedFormat, THREE.UnsignedByteType); crop.minFilter = crop.magFilter = THREE.NearestFilter; crop.unpackAlignment = 1; crop.needsUpdate = true; this.cropTex = crop;
    const row = new Array(16).fill(0), kind = new Array(16).fill(0); for (const c of land.cropList) { row[c.id] = c.rows * Math.PI / 180; kind[c.id] = c.kind === 'beans' ? 1 : 0; }
    const u = this.u = { uH: { value: h }, uEye: { value: new THREE.Vector3() }, uR0: { value: q.terrainRange || 78 }, tNor: { value: this.norTex }, tW0: { value: this.w[0] }, tW1: { value: this.w[1] }, tRoad: { value: this.roadTex }, tAlb: { value: tex.alb }, tNra: { value: tex.nra }, tCrop: { value: crop }, uRow: { value: row }, uKind: { value: kind }, uPaved: { value: land.pavedZ } };
    const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) pos.push(i, 0, j);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.max = 700; this.patches = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.patches.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aPatch', this.patches); g.instanceCount = 0;
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); mat.defines.NO_VOL = ''; mat.defines.OUTDOOR = ''; if (q.hq) mat.defines.HQ = '';
    patch(mat, 'terrain' + (q.hq ? 1 : 0), s => {
      Object.assign(s.uniforms, u);
      swapIn(s, 'vertexShader', [['#include <common>', '#include <common>\nattribute vec4 aPatch; varying vec2 vXZ;\n' + VERT], ['#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);'], ['#include <begin_vertex>', PLACE + 'vXZ=transformed.xz;']]);
      swapIn(s, 'fragmentShader', [['#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + FRAG_HEAD], ['#include <map_fragment>', FRAG_COL], ['#include <roughnessmap_fragment>', 'float roughnessFactor=rou; float matAO=aoc;'],
        ['#include <normal_fragment_begin>', `float faceDirection=1.; vec2 gS=texture2D(tNor,lu).rg; vec3 gN=normalize(vec3(gS.x,1.,gS.y)); vec3 gT=normalize(vec3(1.,0.,0.)-gN*gN.x),gB=cross(gT,gN);
          float nk=1.-.75*smoothstep(30.,140.,eyeD); nt.xy*=nk; nt.z=sqrt(max(0.,1.-dot(nt.xy,nt.xy))); vec3 nW=normalize(gT*nt.x+gB*nt.y+gN*nt.z);
          vec3 normal=normalize((viewMatrix*vec4(nW,0.)).xyz); vec3 nonPerturbedNormal=normalize((viewMatrix*vec4(gN,0.)).xyz);`]]);
      s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', '#define NRA_MAP\n#include <lights_fragment_maps>\n#undef NRA_MAP');
    });
    const dm = this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    patch(dm, 'terrainDepth', s => { Object.assign(s.uniforms, u); swapIn(s, 'vertexShader', [['#include <common>', '#include <common>\nattribute vec4 aPatch;\n' + VERT], ['#include <begin_vertex>', PLACE]]); });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = !!q.landShadow; this.mesh.customDepthMaterial = dm; this.mesh.matrixAutoUpdate = false;
    this.fr = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.box = new THREE.Box3(); this.levels = Math.log2(SIZE / N) | 0; this.minmax();
  }
  minmax() {   // lowest and highest ground in every square, for skipping what is out of view
    const { h } = this.land, V = SIZE + 1; this.mm = [];
    let n = SIZE / N, lo = new Float32Array(n * n).fill(1e9), hi = new Float32Array(n * n).fill(-1e9);
    for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) { const v = h[y * V + x], a = Math.min(n - 1, (y / N) | 0) * n + Math.min(n - 1, (x / N) | 0); if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    this.mm.push({ n, lo, hi });
    while (n > 1) { const m = n >> 1, l2 = new Float32Array(m * m).fill(1e9), h2 = new Float32Array(m * m).fill(-1e9); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (y >> 1) * m + (x >> 1), b = y * n + x; l2[a] = Math.min(l2[a], lo[b]); h2[a] = Math.max(h2[a], hi[b]); } lo = l2; hi = h2; n = m; this.mm.push({ n, lo, hi }); }
  }
  update(cam) {
    const e = this.u.uEye.value.copy(cam.position), P = this.patches.array; let c = 0; const R0 = this.u.uR0.value;
    this.fr.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const reach = (x, z, s, l, L, R) => { const m = this.mm[L], i = Math.round((x - X0) / s) + Math.round((z - Z0) / s) * m.n, dx = Math.max(x - e.x, 0, e.x - x - s), dz = Math.max(z - e.z, 0, e.z - z - s), dy = Math.max(m.lo[i] - e.y, 0, e.y - m.hi[i]); return dx * dx + dy * dy + dz * dz < R * R; };
    const go = (x, z, L) => {
      const s = N << L, m = this.mm[L], i = Math.round((x - X0) / s) + Math.round((z - Z0) / s) * m.n;
      this.box.min.set(x, m.lo[i] - 1, z); this.box.max.set(x + s, m.hi[i] + 1, z + s);
      if (!this.q.landShadow && !this.fr.intersectsBox(this.box)) return;
      if (L > 0 && reach(x, z, s, 0, L, R0 * 2 ** (L - 1))) { const k = s / 2; go(x, z, L - 1); go(x + k, z, L - 1); go(x, z + k, L - 1); go(x + k, z + k, L - 1); return; }
      if (c < this.max) { P[c * 4] = x; P[c * 4 + 1] = z; P[c * 4 + 2] = s; P[c * 4 + 3] = L; c++; }
    };
    go(X0, Z0, this.levels); this.mesh.geometry.instanceCount = c; this.patches.needsUpdate = true; this.patches.clearUpdateRanges(); this.patches.addUpdateRange(0, c * 4); this.count = c;
  }
}
function mipTex(a, s) { const t = new THREE.DataTexture(a, s, s, THREE.RGBAFormat, THREE.UnsignedByteType); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; }
function normals(land) {
  const V = SIZE + 1, S = SIZE, o = new Uint16Array(S * S * 2), hf = THREE.DataUtils.toHalfFloat, H = new Float32Array(V * V), h = land.h, t = new Float32Array(V * V);
  // even out the tiny height steps first, or low sun shows them as stripes
  for (let y = 0; y < V; y++) for (let x = 0, a = y * V; x < V; x++, a++) t[a] = x > 1 && x < V - 2 ? (h[a - 2] + h[a + 2] + 4 * (h[a - 1] + h[a + 1]) + 6 * h[a]) / 16 : h[a];
  for (let y = 0; y < V; y++) for (let x = 0, a = y * V; x < V; x++, a++) H[a] = y > 1 && y < V - 2 ? (t[a - 2 * V] + t[a + 2 * V] + 4 * (t[a - V] + t[a + V]) + 6 * t[a]) / 16 : t[a];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {   // cell centres
    const a = y * V + x, p = H[a], q = H[a + 1], r = H[a + V], s = H[a + V + 1], gx = (q + s - p - r) * .5, gz = (r + s - p - q) * .5, i = (y * S + x) * 2;
    o[i] = hf(-gx); o[i + 1] = hf(-gz);
  }
  const T = new THREE.DataTexture(o, S, S, THREE.RGFormat, THREE.HalfFloatType); T.generateMipmaps = true; T.minFilter = THREE.LinearMipmapLinearFilter; T.magFilter = THREE.LinearFilter; T.anisotropy = 4; T.needsUpdate = true; return T;
}
// for every 2 m of land near a road or lane: how far from the middle, and how far along
function roadField(land) {
  const n = 1024, a = new Float32Array(n * n * 4); for (let i = 0; i < n * n; i++) a[i * 4] = a[i * 4 + 2] = 3e4;   // so far off that blending from -24 to it never lingers near 0, which would paint a second thin road
  const mark = (pts, half, fn) => {
    let run = 0; const best = new Map();
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6, dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L;
      const x0 = Math.max(0, Math.floor((Math.min(p[0], q[0]) - half - X0) / 2)), x1 = Math.min(n - 1, Math.ceil((Math.max(p[0], q[0]) + half - X0) / 2)), z0 = Math.max(0, Math.floor((Math.min(p[1], q[1]) - half - Z0) / 2)), z1 = Math.min(n - 1, Math.ceil((Math.max(p[1], q[1]) + half - Z0) / 2));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const X = x * 2 + 1 + X0 - p[0], Z = z * 2 + 1 + Z0 - p[1], t = Math.max(0, Math.min(L, X * dx + Z * dz)), ex = X - dx * t, ez = Z - dz * t, d = Math.hypot(ex, ez); if (d > half) continue;
        const k = z * n + x, b = best.get(k); if (b !== undefined && b <= d) continue; best.set(k, d); fn(k * 4, d * (dx * Z - dz * X < 0 ? -1 : 1), run + X * dx + Z * dz);
      } run += L;
    }
  };
  for (const l of land.lanes) { const pts = smoothLine(l.pts, 2); mark(pts, 4.6, (i, s) => { if (Math.abs(s) < Math.abs(a[i + 2])) { a[i + 2] = s; a[i + 3] = l.w < 1.1 ? 0 : l.kind === 'gravel' ? 2 : 1; } }); }
  mark(land.road.map(p => [p.x, p.z]), 24, (i, s, r) => { a[i] = s; a[i + 1] = r; });
  const hf = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(a[i]);
  const t = new THREE.DataTexture(hf, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export function smoothLine(pts, step = 2) {   // even points along a gently rounded line
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), n = Math.max(2, Math.round(c.getLength() / step));
  return c.getSpacedPoints(n).map(p => [p.x, p.z]);
}
export { alongLine };
