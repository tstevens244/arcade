// The woods: full trees close by, simpler ones farther off, and flat pictures of the same trees in the distance.
import * as THREE from '../../vendor/three.js';
import { patch, swapIn, GLSL_GLOBALS, GLSL_AIR } from '../engine/chunks.js';
import { G, useGlobals } from '../engine/globals.js';
import { bitmap } from '../engine/textures.js';
import { unpack, X0, Z0, SIZE } from './land.js';
import { GLOW } from './grass.js';

const VIEWS = 8, TILE = 192, COLS = 16;
// which shapes each kind of tree on the map can take
export const KINDS = [['oak0', 'oak1', 'oak2', 'oak3', 'oak4'], ['map0', 'map1', 'map2', 'map3'], ['syc0', 'syc1'], ['ced0', 'ced1', 'ced2'], ['yng0', 'yng1', 'yng2'], ['ded0', 'ded1'], ['bsh0', 'bsh1', 'bsh2']];
const WOODS_ONLY = { 0: [2, 4, 3, 2, 4], 1: [1, 3, 2, 1, 3] }, OPEN = { 0: [0, 0, 1], 1: [0, 2] };

// half-size numbers, with a fallback for browsers that can't hand them to the graphics card
export function half(buf, n) { return new THREE.BufferAttribute(typeof Float16Array !== 'undefined' ? new Float16Array(buf) : Float32Array.from(new Uint16Array(buf), THREE.DataUtils.fromHalfFloat), n); }
export async function loadTreeArt(base, size, aniso) {
  const n = 10, A = new Uint8Array(size * size * 4 * n), B = new Uint8Array(size * size * 4 * n), px = b => { const c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0, size, size); return g.getImageData(0, 0, size, size).data; };
  const [raw] = await Promise.all([fetch(base + 'land/tree_shapes.bin').then(r => r.arrayBuffer()).then(unpack), ...Array.from({ length: n }, async (_, i) => {
    const [c, m] = (await Promise.all(['c', 'n'].map(t => bitmap(`${base}tex/trees/${i}_${t}.webp`)))).map(px), o = i * size * size * 4;
    for (let j = 0; j < size * size * 4; j += 4) { A[o + j] = c[j]; A[o + j + 1] = c[j + 1]; A[o + j + 2] = c[j + 2]; A[o + j + 3] = i < 4 ? 255 : m[j + 2]; B[o + j] = m[j]; B[o + j + 1] = m[j + 1]; B[o + j + 2] = i < 4 ? m[j + 2] : 190; B[o + j + 3] = 255; }
  })]);
  const mk = (d, srgb) => { const t = new THREE.DataArrayTexture(d, size, size, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const buf = raw.buffer, L = new Uint32Array(buf, raw.byteOffset, 1)[0], meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, raw.byteOffset + 4, L))), o = raw.byteOffset + 4 + L;
  for (const m of meta) m.geo = m.lod.map(l => {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(buf.slice(o + l.p, o + l.p + l.v * 8)), 4)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf.slice(o + l.n, o + l.n + l.v * 4)), 4, true));
    g.setAttribute('uv', half(buf.slice(o + l.u, o + l.u + l.v * 4), 2)); g.setAttribute('aX', new THREE.BufferAttribute(new Uint8Array(buf.slice(o + l.x, o + l.x + l.v * 4)), 4)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(o + l.f, o + l.f + l.i * 2)), 1)); return g;
  });
  // smaller copies of a leafy picture lose their thin parts, so work out how much to lift each one to keep the same share filled
  const lift = new Float32Array(60).fill(1), levels = Math.log2(size); for (let l = 4; l < 10; l++) {
    let w = size, a = new Float32Array(w * w); const o = l * size * size * 4; for (let i = 0; i < w * w; i++) a[i] = A[o + i * 4 + 3] / 255; let want = 0; for (const v of a) want += v > .42; want /= a.length;
    for (let m = 1; m < 10; m++) { if (m > levels) { lift[(l - 4) * 10 + m] = lift[(l - 4) * 10 + m - 1]; continue; } const h = w >> 1, b = new Float32Array(h * h); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) { const i = y * 2 * w + x * 2; b[y * h + x] = (a[i] + a[i + 1] + a[i + w] + a[i + w + 1]) / 4; } a = b; w = h; if (h < 8) { lift[(l - 4) * 10 + m] = lift[(l - 4) * 10 + m - 1]; continue; } const q = Float32Array.from(b).sort(), th = q[Math.min(q.length - 1, Math.floor((1 - want) * q.length))]; lift[(l - 4) * 10 + m] = Math.min(12, Math.max(.6, .42 / Math.max(th, .01))); }
  }
  return { alb: mk(A, true), nra: mk(B, false), shapes: meta, size, lift: Array.from(lift) };
}
export const LIFT = size => /* glsl */`uniform float uLift[60]; float liftA(float l,vec2 uv){ vec2 q=uv*${size}.; float m=clamp(.5*log2(max(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q))),1e-6)),0.,8.99); int i=int(l-4.+.5)*10+int(m); return mix(uLift[i],uLift[i+1],fract(m)); }
`;
const HEAD_V = /* glsl */`
attribute vec4 aX,aT,aR; uniform vec4 uLod; uniform vec3 uEye2; varying vec4 vX; varying vec2 vTuv; varying float vFd,vDist,vTint; varying float vUp;
`;
const BODY_V = /* glsl */`
float ds=distance(uEye2,aT.xyz); vec3 lp=position.xyz*.001; vec3 ln=normal.xyz; float lay=aX.x; vec2 fx=aX.yz/255.; float rn=aX.w/255.;
vFd=min(uLod.x>0.?smoothstep(uLod.x-uLod.z,uLod.x,ds):1.,1.-smoothstep(uLod.y-uLod.z,uLod.y,ds)); vDist=ds; vTint=fract(aR.z);
vec3 wpp=vec3(aR.x*lp.x+aR.y*lp.z,lp.y,-aR.y*lp.x+aR.x*lp.z)*aT.w; vec3 wnn=vec3(aR.x*ln.x+aR.y*ln.z,ln.y,-aR.y*ln.x+aR.x*ln.z);
float ht=wpp.y/16.; float ws=uWind.z; vec2 wd=uWind.xy; float ph=dot(aT.xz,vec2(.13,.17)); float sway=(sin(uTime2*.9+ph)*.5+sin(uTime2*2.1+ph*1.7)*.22+.35)*ws*ht*ht*.55; wpp.xz+=wd*sway;
float fl=fx.x*ws; wpp+=vec3(sin(uTime2*3.1+rn*40.+lp.y*1.3+ph),sin(uTime2*4.3+rn*61.+lp.x*1.7)*.6,cos(uTime2*3.6+rn*23.+lp.z*1.5))*fl*.085;
vec3 transformed=aT.xyz+wpp; if(vFd<=0.) transformed=vec3(0.,-9999.,0.);
vX=vec4(lay,fx.y,rn,ht); vTuv=uv; vUp=lp.y;
`;
const TEX_F = /* glsl */`
uniform highp sampler2DArray tTa,tTn; varying vec4 vX; varying vec2 vTuv; varying float vFd,vDist,vTint,vUp;
float ignT(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;
const CUT = (inv) => /* glsl */`
float lyr=floor(vX.x+.5); vec4 tx=texture(tTa,vec3(vTuv,lyr)); 
if(vFd<.999){ float g=ignT(gl_FragCoord.xy); if(${inv ? 'g<1.-vFd' : 'g>=vFd'}) discard; }
if(lyr>3.5) tx.a*=liftA(lyr,vTuv);
`;
export class Trees {
  constructor(r, scene, land, terrain, art, q) {
    this.land = land; this.q = q; this.art = art; this.group = new THREE.Group(); this.byName = {}; art.shapes.forEach((s, i) => { s.i = i; this.byName[s.name] = s; });
    this.lodU = { a: { value: new THREE.Vector4(0, q.treeNear, 4, 0) }, b: { value: new THREE.Vector4(q.treeNear, q.treeMid, 6, 0) }, near: q.treeNear, mid: q.treeMid };
    this.plant(); this.bake(r); this.mats(); this.makeNear(); this.makeFar(); this.last = new THREE.Vector3(1e9, 0, 0); this.tmp = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.lastSun = new THREE.Vector3();
  }
  plant() {        // every tree on the map with its shape, size and turn; kept in 32 m squares for quick lookups
    const t = this.land.trees, n = t.length >> 2, L = []; let s = 77; const R = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const x = t[i * 4] / 20, z = -t[i * 4 + 1] / 20, k = t[i * 4 + 2]; let sz = t[i * 4 + 3] / 1000; const w = this.land.woods(x, z), names = KINDS[k]; let v; if (k < 2) { const set = (sz > 1.02 && w < .97 || R() < .12 ? OPEN : WOODS_ONLY)[k]; v = set[(R() * set.length) | 0]; } else v = (R() * names.length) | 0; L.push(this.mk(x, z, names[v], sz * (k === 4 ? .8 + R() * .5 : 1), R())); }
    // brush along the creek, the draws, the edges of the woods and the old fence rows
    const G4 = [], K = this.land; for (let i = 0; i < 90000 && L.length < n + 5200; i++) { const x = X0 + 20 + R() * (SIZE - 40), z = Z0 + 20 + R() * (SIZE - 40), w = K.woods(x, z); if (w < .06 && R() > .012) continue; K.kinds(x, z, G4); if (G4[0] + G4[4] + G4[5] + G4[6] + G4[7] > .25) continue; const edge = w > .06 && w < .62 ? 1 : .30; if (R() > edge * .75) continue; const b = this.mk(x, z, KINDS[6][(R() * 3) | 0], .45 + R() * .75, R()); if (x > -50 && x < 72 && z > -40 && z < 72) continue; L.push(b); }     // none in the farm yard, somebody mows it
    this.all = L; this.cells = new Map(); for (const a of L) this.put(a);
  }
  mk(x, z, name, size, rnd) { const y = this.land.y(x, z); return { x, y: y - .12, z, s: size, sh: this.byName[name], a: rnd * 6.2831853, tint: .5 + (Math.sin(x * 12.9898 + z * 78.233) * 43758.5453 % 1 + 1) % 1 * .5, r: this.byName[name].r * size, down: 0 }; }
  put(a) { const k = ((a.x - X0) >> 5) + ((a.z - Z0) >> 5) * 4096; let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(a); }
  around(x, z, r, out = []) { out.length = 0; const a = (x - r - X0) >> 5, b = (x + r - X0) >> 5, c = (z - r - Z0) >> 5, d = (z + r - Z0) >> 5, r2 = r * r; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const l = this.cells.get(i + j * 4096); if (l) for (const t of l) { const e = (t.x - x) ** 2 + (t.z - z) ** 2; if (e < r2 && !t.down) { t.d2 = e; out.push(t); } } } return out; }
  // photograph each shape from eight sides, once, into two sheets: colour and which way each spot faces (both weighted by how much of the spot is filled)
  bake(r) {
    const S = this.art.shapes, rows = Math.ceil(S.length * VIEWS / COLS), W = TILE * COLS, H = TILE * rows, SS = 4, o2 = { count: 2, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, type: THREE.UnsignedByteType, format: THREE.RGBAFormat };
    const rt = this.sheet = new THREE.WebGLRenderTarget(W, H, { ...o2, depthBuffer: false }), big = new THREE.WebGLRenderTarget(TILE * SS, TILE * SS, { ...o2, depthBuffer: true, generateMipmaps: true }); rt.textures.forEach(t => { t.anisotropy = 2; });
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, fog: false, uniforms: { tTa: { value: this.art.alb }, uLift: { value: this.art.lift } }, vertexShader: 'in vec4 aX; out vec2 u; out vec3 n; out vec2 x; void main(){ u=uv; n=normal; x=aX.xz/vec2(1.,255.); gl_Position=projectionMatrix*viewMatrix*vec4(position.xyz*.001,1.); }',
      fragmentShader: 'precision highp float; precision highp sampler2DArray; uniform sampler2DArray tTa; in vec2 u; in vec3 n; in vec2 x; layout(location=0) out vec4 a; layout(location=1) out vec4 b;\n' + LIFT(this.art.size) + 'void main(){ float l=floor(x.x+.5); vec4 t=texture(tTa,vec3(u,l)); if(l>3.5&&t.a*liftA(l,u)<.42) discard; a=vec4(pow(t.rgb,vec3(1./2.2)),1.); b=vec4(normalize(n)*.5+.5,x.y); }' });
    const down = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { p: { value: big.textures[0] }, q: { value: big.textures[1] } }, vertexShader: 'out vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'precision highp float; uniform sampler2D p,q; in vec2 u; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main(){ a=textureLod(p,u,2.); b=textureLod(q,u,2.); }' });
    const sc = new THREE.Scene(), s2 = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100), oc = new THREE.Color(); s2.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), down)); s2.children[0].frustumCulled = false; r.getClearColor(oc); const oa = r.getClearAlpha(), ac = r.autoClear; r.autoClear = false; r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(true, true, true);
    S.forEach((s, i) => {
      const half = Math.max(s.h / 2 + .3, s.w + .25); s.half = half; const m = new THREE.Mesh(s.geo[0], mat); s.geo[0].instanceCount = 1; m.frustumCulled = false; sc.add(m); cam.left = -half; cam.right = half; cam.top = half * 2 - .3; cam.bottom = -.3; cam.updateProjectionMatrix();
      for (let v = 0; v < VIEWS; v++) { const a = v / VIEWS * Math.PI * 2, k = i * VIEWS + v; cam.position.set(Math.sin(a) * 40, 0, Math.cos(a) * 40); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); r.setRenderTarget(big); r.clear(true, true, true); r.render(sc, cam); rt.viewport.set((k % COLS) * TILE, ((k / COLS) | 0) * TILE, TILE, TILE); r.setRenderTarget(rt); r.render(s2, cam); }
      sc.remove(m);
    });
    rt.viewport.set(0, 0, W, H); r.setRenderTarget(null); r.setClearColor(oc, oa); r.autoClear = ac; big.dispose(); mat.dispose(); down.dispose(); this.rows = rows;
  }
  mats() {
    const u = { tTa: { value: this.art.alb }, tTn: { value: this.art.nra }, uLift: { value: this.art.lift } }, eye = this.eye = { value: new THREE.Vector3() }, a2c = this.q.msaa > 0;
    const std = (lod, inv) => { const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }); m.defines.NO_VOL = ''; m.defines.OUTDOOR = ''; m.defines.NO_SHADE = ''; m.alphaToCoverage = a2c;
      return patch(m, 'tree' + (inv ? 1 : 0) + (a2c ? 'c' : ''), s => {
        Object.assign(s.uniforms, u, { uLod: lod, uEye2: eye, uTime2: s.uniforms.uTime });
        swapIn(s, 'vertexShader', [['#include <common>', '#include <common>\nuniform float uTime2; uniform vec4 uWind;\n' + HEAD_V], ['#include <beginnormal_vertex>', BODY_V + 'vec3 objectNormal=wnn;'], ['#include <begin_vertex>', '']]);
        swapIn(s, 'fragmentShader', [['#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + TEX_F + LIFT(this.art.size)], ['#include <map_fragment>', CUT(inv) + (a2c ? 'if(lyr>3.5){ float w=max(fwidth(tx.a),.02); diffuseColor.a=clamp((tx.a-.42)/w+.5,0.,1.); if(diffuseColor.a<.04) discard; }' : 'if(lyr>3.5&&tx.a<.42) discard;') + 'vec3 tc=tx.rgb*(.72+.5*vTint); if(lyr>4.5&&lyr<6.5) tc*=mix(vec3(.92,.86,.80),vec3(1.10,1.02,.86),vX.z); tc=mix(tc,vec3(.13,.15,.085),smoothstep(1.6,.2,vUp)*.35*step(lyr,3.5)); diffuseColor.rgb=tc;'],
          ['#include <roughnessmap_fragment>', 'vec4 nrt=texture(tTn,vec3(vTuv,lyr)); float roughnessFactor=nrt.b; float matAO=vX.y;'],
          ['#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal; { mat3 fr=tangentFrame(-vViewPosition,normal,vTuv); vec2 k=(nrt.rg*2.-1.)*(lyr>3.5?.55:1.25)*(1.-smoothstep(25.,70.,vDist)); normal=normalize(fr*vec3(k,sqrt(max(0.,1.-min(dot(k,k),.9))))); }']]);
        s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('/*AFTER_SUN*/', 'if(lyr>4.5&&lyr<6.5){' + GLOW('.62', 'diffuseColor.rgb') + '}')).replace('#include <lights_fragment_maps>', '#define NRA_MAP\n#include <lights_fragment_maps>\n#undef NRA_MAP\nradiance*=lyr>3.5?.25:.6;').replace('#include <opaque_fragment>', a2c ? 'float keepA=diffuseColor.a;\n#include <opaque_fragment>\ngl_FragColor.a=keepA;' : '#include <opaque_fragment>');
      }); };
    this.mA = std(this.lodU.a, false); this.mB = std(this.lodU.b, true);
    const off = { value: new THREE.Vector4(0, 1e6, 1, 0) }, d = this.mD = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); patch(d, 'treeD', s => { Object.assign(s.uniforms, u, { uLod: off, uEye2: eye, uTime2: s.uniforms.uTime }); swapIn(s, 'vertexShader', [['#include <common>', '#include <common>\nuniform float uTime2; uniform vec4 uWind;\n' + HEAD_V], ['#include <begin_vertex>', BODY_V]]); swapIn(s, 'fragmentShader', [['#include <common>', '#include <common>\n' + TEX_F], ['#include <map_fragment>', 'float lyr=floor(vX.x+.5); if(lyr>3.5&&texture(tTa,vec3(vTuv,lyr)).a<.3) discard;']]); });
    // distant pictures
    const W = this.sheet.width, H = this.sheet.height; this.farU = { tA: { value: this.sheet.textures[0] }, tN: { value: this.sheet.textures[1] }, uEye2: eye, uFar: { value: new THREE.Vector2(this.q.treeMid, 6) }, uCell: { value: new THREE.Vector4(TILE / W, TILE / H, COLS, .6 / TILE) }, uSunW: { value: new THREE.Vector4() } };
    const PIC = /* glsl */`attribute vec4 aT,aR; uniform vec3 uEye2; uniform vec2 uFar; uniform vec4 uCell; varying vec4 vUvs; varying float vMix,vFd,vTint,vS; varying vec2 vRot; varying vec3 vRel; varying float vH;
      vec2 cellUv(float k,vec2 c){ return (vec2(mod(k,uCell.z),floor(k/uCell.z))+clamp(c,uCell.w,1.-uCell.w))*uCell.xy; }`;
    this.mF = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, alphaToCoverage: a2c, uniforms: { ...this.farU },
      vertexShader: PIC + /* glsl */`void main(){ vec3 to=uEye2-aT.xyz; float ds=length(to); vFd=smoothstep(uFar.x-uFar.y,uFar.x,ds); float a=atan(to.x,to.z); float hf=aR.w*aT.w; vec2 c=position.xy; vec3 rt=vec3(cos(a),0.,-sin(a)); vec3 p=aT.xyz+rt*((c.x-.5)*2.*hf)+vec3(0.,(c.y*2.*hf-.3*aT.w),0.); if(vFd<=0.) p=vec3(0.,-9999.,0.);
        float yaw=atan(aR.y,aR.x); float v=mod((a-yaw)/6.2831853*8.+16.,8.); float v0=floor(v); vMix=v-v0; float k=floor(aR.z)*8.; vUvs=vec4(cellUv(k+v0,c),cellUv(k+mod(v0+1.,8.),c)); vRot=aR.xy; vTint=fract(aR.z); vS=aT.w; vH=c.y; vRel=p-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */`precision highp float; varying vec4 vUvs; varying float vMix,vFd,vTint,vS; varying vec2 vRot; varying vec3 vRel; varying float vH; uniform sampler2D tA,tN; ${GLSL_GLOBALS}${GLSL_AIR}
        float ig(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
        void main(){ float g=ig(gl_FragCoord.xy); if(vFd<.999&&g<1.-vFd) discard; float mx=smoothstep(.12,.88,vMix); vec4 a=mix(texture2D(tA,vUvs.xy),texture2D(tA,vUvs.zw),mx); float al=a.a;
          ${a2c ? 'float cov=clamp(smoothstep(.06,.62,al)+(g-.5)*.22*step(al,.6),0.,1.); if(cov<.1) discard;' : 'if(smoothstep(.04,.6,al)<g*.86+.07) discard; float cov=1.;'}
          vec4 b=mix(texture2D(tN,vUvs.xy),texture2D(tN,vUvs.zw),mx); b/=max(al,.02); vec3 n=normalize(b.xyz*2.-1.); n=normalize(vec3(vRot.x*n.x+vRot.y*n.z,n.y,-vRot.y*n.x+vRot.x*n.z)); vec3 c=pow(a.rgb/max(al,.02),vec3(2.2))*(.72+.5*vTint); vec3 dir=normalize(vRel);
          float d=dot(n,uSunDir); float back=pow(max(dot(dir,uSunDir),0.),5.); float cs=texture2D(uCloudTex,(cameraPosition.xz+vRel.xz+uSunDir.xz/max(uSunDir.y,.12)*400.)*uCloudMap.xy+uCloudMap.zw).r; float self=mix(.55,1.,smoothstep(.0,.75,vH));
          vec3 L=uSunCol*cs*(max(d*.72+.28,0.)*.82*self+back*.35*step(.12,c.r-c.b*1.6))*.3183; L+=uAmbAvg*.3183*(.52+.38*n.y)*mix(.45,1.,b.a)*mix(.55,1.,vH); vec3 o=c*L; float fr=uWeather.z*max(n.y,0.)*.35; o=mix(o,vec3(.7)*L,fr); vec3 T,A; airBetween(vRel,T,A); gl_FragColor=vec4(o*T+A,cov); }` });
    useGlobals(this.mF);
    this.mFD = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, uniforms: { ...this.farU }, vertexShader: PIC + /* glsl */`uniform vec4 uSunW; void main(){ float a=uSunW.x; float hf=aR.w*aT.w; vec2 c=position.xy; vec3 rt=vec3(cos(a),0.,-sin(a)); vec3 p=aT.xyz+rt*((c.x-.5)*2.*hf)+vec3(0.,(c.y*2.*hf-.3*aT.w),0.); float yaw=atan(aR.y,aR.x); float v=mod(floor((a-yaw)/6.2831853*8.+16.5),8.); vUvs=vec4(cellUv(floor(aR.z)*8.+v,c),0.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: 'precision highp float; varying vec4 vUvs; uniform sampler2D tA; void main(){ if(texture2D(tA,vUvs.xy).a<.30) discard; gl_FragColor=vec4(1.); }' });
  }
  inst(g, n) { const T = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), R = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); T.setUsage(THREE.DynamicDrawUsage); R.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aT', T); g.setAttribute('aR', R); g.instanceCount = 0; return { T: T.array, R: R.array, T_: T, R_: R, n: 0, cap: n, g }; }
  share(g) { const o = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv', 'aX']) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); return o; }
  makeNear() {
    const add = (g, mat, cap, cast, ring) => { const i = this.inst(g, cap), m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = !cast; m.castShadow = cast; m.matrixAutoUpdate = false; if (cast) { m.layers.set(1); m.customDepthMaterial = mat; m.onBeforeShadow = (r, o, c, sc) => { g.instanceCount = sc.userData.ring === ring ? i.n : 0; }; } this.group.add(m); i.mesh = m; return i; };
    for (const s of this.art.shapes) { s.A = add(this.share(s.geo[0]), this.mA, 48, false); s.B = add(this.share(s.geo[1]), this.mB, 420, false); s.S0 = add(this.share(s.geo[1]), this.mD, 90, true, 0); s.S1 = add(this.share(s.geo[1]), this.mD, 260, true, 1); }
    const q = this.quad = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', q.attributes.position); g.setIndex(q.index); this.S2 = add(g, this.mFD, 5200, true, 2);
  }
  makeFar() {
    const C = 256, m = new Map(); for (const t of this.all) { const k = Math.floor((t.x - X0) / C) + Math.floor((t.z - Z0) / C) * 64; (m.get(k) || m.set(k, []).get(k)).push(t); } this.far = [];
    for (const l of m.values()) this.far.push(this.chunk(l));
  }
  chunk(l) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', this.quad.attributes.position); g.setIndex(this.quad.index); const i = this.inst(g, l.length); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const t of l) { this.set(i, t); x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x); y0 = Math.min(y0, t.y); y1 = Math.max(y1, t.y + 20); z0 = Math.min(z0, t.z); z1 = Math.max(z1, t.z); } g.instanceCount = i.n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 8); const M = new THREE.Mesh(g, this.mF); M.matrixAutoUpdate = false; M.renderOrder = 5; this.group.add(M); i.mesh = M; return i; }
  set(i, t) { if (i.n >= i.cap) return; const k = i.n++ * 4, T = i.T, R = i.R; T[k] = t.x; T[k + 1] = t.y; T[k + 2] = t.z; T[k + 3] = t.s; R[k] = Math.cos(t.a); R[k + 1] = Math.sin(t.a); R[k + 2] = t.sh.i + Math.min(.99, t.tint); R[k + 3] = t.sh.half; }
  // where a line meets the bark that is drawn, which stands a little outside the simple round trunk used for bumping into
  bark(t, o, d, max) {
    const g = t.sh.geo[0], P = g.attributes.position.array, X = g.attributes.aX.array, I = g.index.array, c = Math.cos(t.a), s = Math.sin(t.a), k = 1000 / t.s, x0 = o.x - t.x, z0 = o.z - t.z, ox = (c * x0 - s * z0) * k, oy = (o.y - t.y) * k, oz = (s * x0 + c * z0) * k, dx = c * d.x - s * d.z, dy = d.y, dz = s * d.x + c * d.z; let b = max * k;
    for (let i = 0; i < I.length; i += 3) { const u = I[i] * 4; if (X[u] > 3) continue; const v = I[i + 1] * 4, w = I[i + 2] * 4, ax = P[u], ay = P[u + 1], az = P[u + 2], e1x = P[v] - ax, e1y = P[v + 1] - ay, e1z = P[v + 2] - az, e2x = P[w] - ax, e2y = P[w + 1] - ay, e2z = P[w + 2] - az, px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, D = e1x * px + e1y * py + e1z * pz; if (Math.abs(D) < 1e-6) continue; const tx = ox - ax, ty = oy - ay, tz = oz - az, U = (tx * px + ty * py + tz * pz) / D; if (U < 0 || U > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, W = (dx * qx + dy * qy + dz * qz) / D; if (W < 0 || U + W > 1) continue; const h = (e2x * qx + e2y * qy + e2z * qz) / D; if (h > 1 && h < b) b = h; }
    return b < max * k ? b / k : null;
  }
  flush(i) { i.g.instanceCount = i.n; for (const a of [i.T_, i.R_]) { a.clearUpdateRanges(); a.addUpdateRange(0, i.n * 4); a.needsUpdate = true; } }
  update(cam, sun) {
    const e = this.eye.value.copy(cam.position), s = G.uSunDir.value; if (this.sunCams !== sun) { this.sunCams = sun; sun.shadow._cameras.forEach((c, i) => { c.userData.ring = i; }); sun.shadow.camera.layers.enable(1); }
    this.farU.uSunW.value.x = Math.atan2(s.x, s.z); const mv = this.last.distanceTo(e), turn = this.dir.dot(cam.getWorldDirection(this.tmp)); const sm = this.lastSun.distanceTo(s);
    if (mv < 1.2 && turn > .995 && sm < .01) return; this.last.copy(e); this.lastSun.copy(s); this.dir.copy(this.tmp);
    const N = this.lodU.near, M = this.lodU.mid, L = this.around(e.x, e.z, Math.max(M, sun.shadow.splits[3]) + 70, this.buf || (this.buf = [])); for (const q of this.art.shapes) q.A.n = q.B.n = q.S0.n = q.S1.n = 0; this.S2.n = 0;
    const sp = sun.shadow.splits, hs = Math.hypot(s.x, s.z) || 1e-3, ux = -s.x / hs, uz = -s.z / hs, reach = Math.min(110, hs / Math.max(s.y, .1) * 1), fx = this.dir.x, fz = this.dir.z, fl = Math.hypot(fx, fz) || 1; const F = this.fr || (this.fr = new THREE.Frustum(), this.m4 = new THREE.Matrix4(), this.sph = new THREE.Sphere(), this.fr); F.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    // which trees can throw shade into each ring: slide the tree along its own shadow and look for the ring's middle
    const ring = (i, t) => { const a = i ? sp[i] : 0, b = sp[i + 1], mid = (a + b) / 2, r = (b - a) / 2 + b * .72, cx = e.x + fx / fl * mid, cz = e.z + fz / fl * mid, len = t.sh.h * t.s * reach, X = cx - t.x, Z = cz - t.z, u = Math.max(0, Math.min(len, X * ux + Z * uz)); return Math.hypot(X - ux * u, Z - uz * u) < r + t.sh.w * t.s; };
    for (const t of L) {
      const d = Math.sqrt(t.d2); this.sph.center.set(t.x, t.y + t.sh.h * t.s * .5, t.z); this.sph.radius = t.sh.half * t.s * 1.25 + 2; const seen = F.intersectsSphere(this.sph);
      if (d < M + 2) { if (seen || d < 14) { if (d < N + 1.5) this.set(t.sh.A, t); if (d > N - 5.5) this.set(t.sh.B, t); } }
      if (ring(0, t)) this.set(t.sh.S0, t); if (ring(1, t)) this.set(t.sh.S1, t); if (ring(2, t)) this.set(this.S2, t);
    }
    for (const q of this.art.shapes) { this.flush(q.A); this.flush(q.B); this.flush(q.S0); this.flush(q.S1); q.A.mesh.visible = q.A.n > 0; q.B.mesh.visible = q.B.n > 0; q.S0.mesh.visible = q.S0.n > 0; q.S1.mesh.visible = q.S1.n > 0; } this.flush(this.S2);
  }
}
