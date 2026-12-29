// Standing corn and beans. Whole plants near you, pictures of rows farther out, and a solid top far away.
// What has been cut is kept in a map of one-metre squares, so a combine can take it down row by row.
import * as THREE from '../../vendor/three.js';
import { patch, swapIn } from '../engine/chunks.js';
import { G } from '../engine/globals.js';
import { VERT } from './terrain.js';
import { GLOW } from './grass.js';
import { stack } from './build.js';
import { X0, Z0, SIZE } from './land.js';

const ROW = .76, LEVELS = [{ a: 4.56, b: 4.8 }, { a: 9.12, b: 9.6 }, { a: 36.48, b: 38.4 }, { a: 145.92, b: 153.6 }];
export const STANDING = { west: (e, n) => n > 262 && !(e > 14 && n < 306), bottom2: () => true, wedge: () => true, southwest: () => true, bottom1b: () => true };
const VS = /* glsl */`
attribute vec4 aTile; attribute vec4 aK; attribute vec3 aTan; varying vec4 vK; varying vec2 vTuv, vBase; varying vec3 vTan, vNr; varying float vDist, vHue; uniform vec3 uEye2; uniform vec4 uWind,uPlayer; uniform float uTime2; uniform float uTall; uniform vec4 uPush[6];
float h12v(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnv(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12v(i),h12v(i+vec2(1,0)),f.x),mix(h12v(i+vec2(0,1)),h12v(i+vec2(1,1)),f.x),f.y); }
vec3 place(){
  vec2 c=aTile.zw; vec2 l=position.xz; vec2 xz=aTile.xy+vec2(l.x*c.x-l.y*c.y,l.x*c.y+l.y*c.x); vec2 r=aK.zw; vBase=aTile.xy+vec2(r.x*c.x-r.y*c.y,r.x*c.y+r.y*c.x);
  float t=position.y; vHue=vnv(vBase*.021)*.6+vnv(vBase*.4)*.4; float H=uTall*(.90+.20*vnv(vBase*.11)); vec3 p=vec3(xz.x,landY(xz)-.03+t*H,xz.y); vDist=distance(uEye2.xz,vBase);
  float gust=vnv(xz*.045-uWind.xy*uWind.w*.2); float w=(gust*.55+.10*sin(uTime2*3.1+h12v(vBase)*40.+t*2.))*uWind.z*t*t; p.xz+=uWind.xy*w*.42*uTall*.5;
  vec2 pd=xz-uPlayer.xz; float pl=length(pd); float ps=(1.-smoothstep(uPlayer.w*.5,uPlayer.w*1.5,pl))*step(abs(p.y-t*H-uPlayer.y),1.5); p.xz+=pd/max(pl,.05)*ps*t*.55; p.y-=ps*t*.12;
  for(int i=0;i<6;i++){ vec4 k=uPush[i]; if(k.w>0.){ vec2 q=xz-k.xy; float d=length(q); float s=(1.-smoothstep(k.z*.6,k.z,d))*k.w; p.xz+=q/max(d,.05)*s*t*.8; p.y-=s*t*H*.55; } }
  vK=vec4(aK.xy,t,0.); vTuv=uv; vTan=vec3(c.x*aTan.x-c.y*aTan.z,aTan.y,c.y*aTan.x+c.x*aTan.z); vNr=vec3(c.x*normal.x-c.y*normal.z,normal.y,c.y*normal.x+c.x*normal.z); return p; }
`;
const DITHER = 'fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))';
export class Crops {
  constructor(land, terrain, stage, q) {
    this.land = land; this.s = stage; this.q = q; this.group = new THREE.Group(); stage.scene.add(this.group); const S = SIZE, M = this.mask = new Uint8Array(S * S); this.kindOf = new Uint8Array(16); this.occ = new Uint16Array(256 * 256); this.area = {}; this.fields = [];
    for (const c of land.cropList) if (STANDING[c.name]) { this.kindOf[c.id] = c.kind === 'beans' ? 2 : 1; const a = c.rows * Math.PI / 180; this.fields.push({ ...c, c: Math.cos(a), s: Math.sin(a), kind: this.kindOf[c.id], rule: STANDING[c.name], box: c.poly.reduce((b, [e, n]) => [Math.min(b[0], e), Math.min(b[1], -n), Math.max(b[2], e), Math.max(b[3], -n)], [1e9, 1e9, -1e9, -1e9]) }); }
    const by = {}; for (const f of this.fields) by[f.id] = f; let total = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = X0 + i + .5, z = Z0 + j + .5, id = land.crop(x, z), f = by[id]; if (f && f.rule(x, -z)) { M[j * S + i] = 255; this.occ[(j >> 3) * 256 + (i >> 3)]++; total++; } } this.total = total; this.full = M.slice();
    const t = this.tex = new THREE.DataTexture(M, S, S, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; this.dirty = null; this.push = Array.from({ length: 6 }, () => new THREE.Vector4()); this.r = stage.r; this.ter = terrain; this.fr = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.sp = new THREE.Sphere();
  }
  async load(base) {
    const u = k => Array.from({ length: 5 }, (_, i) => `${base}tex/crops/${i}_${k}.webp`), sz = this.q.name === 'low' ? 512 : 1024; const [c, n] = await Promise.all([stack(this.r, u('c'), sz, true, 4), stack(this.r, u('n'), sz, false, 4)]); this.size = sz; this.c = c; this.n = n;
    const near = { low: 8, medium: 13, high: 17, ultra: 24 }[this.q.name], mid = { low: 34, medium: 58, high: 80, ultra: 110 }[this.q.name]; this.R = [[0, near], [near - 1.5, mid], [mid - 8, 330], [300, 1500]]; this.sets = [];
    for (const kind of [1, 2]) for (let l = kind === 1 ? 0 : 1; l < 4; l++) { const r = [...this.R[l]]; if (kind === 2 && l === 1) r[0] = 0; this.sets.push(this.level(kind, l, r)); }
  }
  // one square of field at one level of detail; every square on screen is a copy
  level(kind, l, range) {
    const { a, b } = LEVELS[l], P = [], N = [], T = [], U = [], K = [], I = []; let s = 11 + l; const R = () => (s = (s * 48271) % 2147483647) / 2147483647, rows = Math.round(a / ROW), corn = kind === 1;
    const v = (x, y, z, n, t, u, w, lay, bx, bz, f = 0) => { P.push(x, y, z); N.push(...n); T.push(...t); U.push(u, w); K.push(lay, f, bx, bz); return P.length / 3 - 1; }; const quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
    if (l === 0) for (let i = 0; i < rows; i++) for (let k = 0; k < b / .2; k++) {     // whole corn plants
      const x = (i + .5) * ROW + (R() - .5) * .07, z = (k + .5) * .2 + (R() - .5) * .05, h = .86 + R() * .18, az = Math.PI / 2 * 0 + (R() - .5) * 1.5, lean = [(R() - .5) * .05, (R() - .5) * .05]; const at = t => [x + lean[0] * t, z + lean[1] * t];
      const st = []; for (let j = 0; j < 3; j++) { const t = j / 2 * h, [cx, cz] = at(t); for (let g = 0; g <= 3; g++) { const an = g / 3 * 2 * Math.PI, w = .013 * (1 - .55 * j / 2); st.push(v(cx + Math.cos(an) * w, t, cz + Math.sin(an) * w, [Math.cos(an), 0, Math.sin(an)], [0, 1, 0], .752 + g / 3 * .12, 1 - t, 4, x, z)); } } for (let j = 0; j < 2; j++) for (let g = 0; g < 3; g++) quad(st[j * 4 + g], st[j * 4 + 4 + g], st[j * 4 + 5 + g], st[j * 4 + 1 + g]);
      const n = 9; for (let j = 0; j < n; j++) { if (R() < .08) continue; const t0 = h * (.07 + .86 * (j + R() * .4) / n), an = az + (j % 2) * Math.PI + (R() - .5) * .8, L = (.50 + R() * .30) * (1 - .4 * Math.max(0, j / n - .6)), up = .4 + R() * .9, dr = (.9 + R() * 1.4) * (R() < .25 ? 1.6 : 1), dx = Math.cos(an), dz = Math.sin(an), tw = (R() - .5) * 2.6, k0 = Math.floor(R() * 3) / 4 + .012, q = [], [cx, cz] = at(t0), H = 2.18;
        for (let g = 0; g <= 6; g++) { const e = g / 6, rr = L * e * (1 - .28 * e), y = Math.max(.012, t0 + L * (up * e - (up + dr * .62) * e * e) / H), ca = Math.cos(tw * e), sa = Math.sin(tw * e), w = .037, sx = -dz * ca * w, sy = sa * w / H, sz_ = dx * ca * w, slope = up - 2 * (up + dr * .62) * e, nl = Math.hypot(slope, 1), nx = [-dx * slope / nl, 1 / nl, -dz * slope / nl]; for (const e2 of [-1, 1]) q.push(v(cx + dx * rr + sx * e2, y + sy * e2, cz + dz * rr + sz_ * e2, nx, [-dz, 0, dx], k0 + (e2 + 1) * .1125, 1 - e * .985 - .005, 4, x, z, .5)); } for (let g = 0; g < 6; g++) quad(q[g * 2], q[g * 2 + 1], q[g * 2 + 3], q[g * 2 + 2]); }
      if (R() < .9) { const t0 = .44 * h, an = az + (R() - .5) * .5, a0 = -1.0 + R() * 1.3, dx = Math.cos(an) * Math.cos(a0), dy = Math.sin(a0) / 2.18, dz = Math.sin(an) * Math.cos(a0), q = []; for (let g = 0; g < 3; g++) { const e = g / 2 * .24, w = [.026, .034, .008][g]; for (let c = 0; c <= 4; c++) { const o = c / 4 * 2 * Math.PI, ox = Math.cos(o) * w, oy = Math.sin(o) * w; q.push(v(x + dx * (e + .02) - Math.sin(an) * ox, t0 + dy * e + oy / 2.18, z + dz * (e + .02) + Math.cos(an) * ox, [-Math.sin(an) * Math.cos(o), Math.sin(o), Math.cos(an) * Math.cos(o)], [dx, dy, dz], .885 + c / 4 * .11, .9 - g * .35, 4, x, z)); } } for (let g = 0; g < 2; g++) for (let c = 0; c < 4; c++) quad(q[g * 5 + c], q[g * 5 + 5 + c], q[g * 5 + 6 + c], q[g * 5 + 1 + c]); }
      for (let j = 0; j < 4; j++) { const an = R() * 6.28, e = .1 + R() * .10, [cx, cz] = at(h); const p = v(cx, h, cz, [0, 1, 0], [1, 0, 0], .76, .5, 4, x, z), p2 = v(cx + .006, h, cz + .004, [0, 1, 0], [1, 0, 0], .79, .5, 4, x, z), p3 = v(cx + Math.cos(an) * e, h + .085 + R() * .05, cz + Math.sin(an) * e, [0, 1, 0], [1, 0, 0], .775, .3, 4, x, z); I.push(p, p2, p3); }
    }
    else {
      const lay = corn ? 0 : 2, rep = corn ? 2.4 : .9, step = l === 1 ? 1 : l === 2 ? 1 : 12, segs = l === 1 ? 4 : l === 2 ? 5 : 12, copies = l === 1 ? (corn ? 2 : 3) : 1;
      for (let i = 0; i < rows; i += step) for (let c = 0; c < copies; c++) { const x = (i + .5) * ROW + (copies === 1 ? 0 : (c - (copies - 1) / 2) * (corn ? .16 : .13)), o = Math.floor(R() * 12) / 12 + c * .37, flip = R() < .5 ? -1 : 1; let p = null; for (let g = 0; g <= segs; g++) { const z = g / segs * b, x2 = x + (l === 1 ? (R() - .5) * .10 : 0), e = [v(x2, 0, z, [1, 0, 0], [0, 0, 1], (z / rep + o) * flip, .998, lay, (i + .5) * ROW, z), v(x2, 1, z, [1, 0, 0], [0, 0, 1], (z / rep + o) * flip, .004, lay, (i + .5) * ROW, z)]; if (p) quad(p[0], e[0], e[1], p[1]); p = e; } }
      if (l === 1) { const w = corn ? .8 : .45, n = corn ? 3 : 2, d = corn ? .42 : .34; for (let i = 0; i < rows; i++) for (let k = 0; k < Math.round(b / d); k++) { const z = (k + R() * .8) * d, x = (i + .5) * ROW, u0 = Math.floor(R() * n) / n, f = R() < .5, an = (R() - .5) * .5, cx = Math.cos(an) * w / 2, cz = Math.sin(an) * w / 2, ua = f ? u0 + 1 / n : u0, ub = f ? u0 : u0 + 1 / n, h = .9 + R() * .15, nn = [-Math.sin(an), 0, Math.cos(an)], tt = [Math.cos(an) * (f ? -1 : 1), 0, Math.sin(an) * (f ? -1 : 1)]; quad(v(x - cx, 0, z - cz, nn, tt, ua, .998, lay + 1, x, z), v(x + cx, 0, z + cz, nn, tt, ub, .998, lay + 1, x, z), v(x + cx, h, z + cz, nn, tt, ub, .004, lay + 1, x, z), v(x - cx, h, z - cz, nn, tt, ua, .004, lay + 1, x, z)); } }
      if (l > 1) { const g = l === 2 ? 6 : 16, top = corn ? .74 : .72, q = []; for (let j = 0; j <= g; j++) for (let i = 0; i <= g; i++) q.push(v(i / g * a, top, j / g * b, [0, 1, 0], [1, 0, 0], i / g * a / .8, j / g * b / 2.4, 9, i / g * a, j / g * b)); for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) quad(q[j * (g + 1) + i], q[(j + 1) * (g + 1) + i], q[(j + 1) * (g + 1) + i + 1], q[j * (g + 1) + i + 1]); }
    }
    const g = new THREE.InstancedBufferGeometry(), F = (n, d, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(d, k)); F('position', P, 3); F('normal', N, 3); F('aTan', T, 3); F('uv', U, 2); F('aK', K, 4); g.setIndex(I); const max = [90, 260, 220, 120][l], inst = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aTile', inst); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const tr = this.ter.u, u = { cC: { value: this.c }, cN: { value: this.n }, uMask: { value: this.tex }, uEye2: tr.uEye, uH: tr.uH, uTime2: G.uTime, uTall: { value: corn ? 2.42 : .92 }, uRange: { value: new THREE.Vector2(range[0], range[1]) }, uPush: { value: this.push }, uTrans: { value: corn ? .5 : .15 } };
    const V = '#include <common>\n' + VERT.replace('uniform vec3 uEye; uniform float uR0;', '') + VS, cut = `vec2 mu=(vBase-vec2(${X0}.,${Z0}.))/${SIZE}.; if(texture2D(uMask,mu).r<.5) discard; bool cap=vK.x>8.5; vec4 kc=texture(cC,vec3(vTuv,cap?${corn ? 0 : 2}.:vK.x)), kn=texture(cN,vec3(vTuv,cap?${corn ? 0 : 2}.:vK.x)); if(!cap){ vec2 dq=vTuv*${this.size}.; float ml=max(0.,.5*log2(max(max(dot(dFdx(dq),dFdx(dq)),dot(dFdy(dq),dFdy(dq))),1e-6))); if(kn.b*(1.+ml*.28)<.42) discard; }`;
    const H = `varying vec4 vK; varying vec2 vTuv,vBase; varying vec3 vTan,vNr; varying float vDist,vHue; uniform mediump sampler2DArray cC,cN; uniform sampler2D uMask; uniform vec2 uRange;`;
    const mat = new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide }); mat.defines.NO_VOL = ''; mat.defines.NO_SHADE = '';
    patch(mat, 'crop' + kind + (l > 1 ? 'f' : ''), sh => {
      Object.assign(sh.uniforms, u); swapIn(sh, 'vertexShader', [['#include <common>', V], ['#include <beginnormal_vertex>', 'vec3 pw=place(); vec3 objectNormal=vNr;'], ['#include <begin_vertex>', 'vec3 transformed=pw;']]);
      swapIn(sh, 'fragmentShader', [['#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + H], ['#include <map_fragment>', cut + ` { float dt=${DITHER}; float w=max(1.5,uRange.x*.06); if(uRange.x>0.&&(vDist-uRange.x)/w<dt) discard; if((uRange.y-vDist)/max(1.5,uRange.y*.06)<dt) discard; }
        vec3 cc=cap?texture(cC,vec3(vBase*.41,${corn ? 0 : 2}.)).rgb*(.55+.5*vnoise(vBase*1.3)):kc.rgb; diffuseColor.rgb=cc*mix(vec3(.80,.76,.70),vec3(1.16,1.10,.98),vHue)*(cap?.95:1.);`],
      ['#include <normal_fragment_begin>', 'vec3 nw=normalize(vNr); vec3 tw=normalize(vTan); vec3 bw=normalize(cross(nw,tw)); vec2 nm=kn.rg*2.-1.; vec3 vd=normalize(-vRel); if(dot(nw,vd)<0.) nw=-nw; if(!cap) nw=normalize(tw*nm.x+(vK.x<3.5?vec3(0.,1.,0.):bw)*nm.y+nw*sqrt(max(.05,1.-dot(nm,nm)))); vec3 normal=normalize((viewMatrix*vec4(nw,0.)).xyz); float faceDirection=1.; vec3 nonPerturbedNormal=normal;']]);
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('/*AFTER_SUN*/', GLOW(corn ? '.75*smoothstep(0.,.4,vK.z)' : '.3', 'diffuseColor.rgb'))).replace('#include <lights_fragment_end>', 'irradiance*=mix(.34,1.,smoothstep(.05,.95,vK.z)); radiance*=.35;\n#include <lights_fragment_end>');
    });
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    if (l === 1) { mesh.castShadow = true; const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); patch(d, 'cropd' + kind, sh => { Object.assign(sh.uniforms, u); swapIn(sh, 'vertexShader', [['#include <common>', V], ['#include <begin_vertex>', 'vec3 transformed=place();']]); swapIn(sh, 'fragmentShader', [['#include <common>', '#include <common>\n' + H], ['#include <map_fragment>', cut]]); }); mesh.customDepthMaterial = d; }
    this.group.add(mesh); return { kind, l, a, b, range, g, inst, mesh, max };
  }
  update(cam) {
    if (!this.sets) return; const e = cam.position; this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.flush(); this.count = 0;
    for (const s of this.sets) {
      let n = 0; const A = s.inst.array, R = s.range[1];
      for (const f of this.fields) {
        if (f.kind !== s.kind) continue; const B = f.box; if (e.x < B[0] - R || e.x > B[2] + R || e.z < B[1] - R || e.z > B[3] + R) continue;
        const u = f.c * e.x + f.s * e.z, v = -f.s * e.x + f.c * e.z, rad = Math.hypot(s.a, s.b) / 2;
        for (let j = Math.floor((v - R) / s.b); j <= Math.floor((v + R) / s.b); j++) for (let i = Math.floor((u - R) / s.a); i <= Math.floor((u + R) / s.a); i++) {
          const cu = (i + .5) * s.a, cv = (j + .5) * s.b, x = f.c * cu - f.s * cv, z = f.s * cu + f.c * cv; if (x < B[0] - rad || x > B[2] + rad || z < B[1] - rad || z > B[3] + rad) continue; const d = Math.hypot(x - e.x, z - e.z); if (d - rad > R || d + rad < s.range[0]) continue;
          this.sp.center.set(x, this.land.y(x, z) + 1, z); this.sp.radius = rad + 3 + s.l * 2; const seen = this.fr.intersectsSphere(this.sp); if (!seen && !(s.l === 1 && d < 40)) continue; if (!this.any(x, z, rad)) continue; if (n >= s.max) break; const ou = i * s.a, ov = j * s.b; A[n * 4] = f.c * ou - f.s * ov; A[n * 4 + 1] = f.s * ou + f.c * ov; A[n * 4 + 2] = f.c; A[n * 4 + 3] = f.s; n++;
        }
      }
      s.g.instanceCount = n; s.mesh.visible = n > 0; if (n) { s.inst.clearUpdateRanges(); s.inst.addUpdateRange(0, n * 4); s.inst.needsUpdate = true; } this.count += n;
    }
  }
  any(x, z, r) { const a = Math.max(0, (x - r - X0) >> 3), b = Math.min(255, (x + r - X0) >> 3), c = Math.max(0, (z - r - Z0) >> 3), d = Math.min(255, (z + r - Z0) >> 3); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) if (this.occ[j * 256 + i]) return true; return false; }
  at(x, z) { const i = (x - X0) | 0, j = (z - Z0) | 0; if (i < 0 || j < 0 || i >= SIZE || j >= SIZE || !this.mask[j * SIZE + i]) return 0; return this.kindOf[this.land.crop(x, z)] || 0; }
  // take down what stands in a turned box; gives back square metres of corn and of beans
  cut(x, z, dx, dz, half, len) { const out = [0, 0, 0], r = Math.hypot(half, len) + 1; for (let j = Math.floor(z - r - Z0); j <= z + r - Z0; j++) for (let i = Math.floor(x - r - X0); i <= x + r - X0; i++) { if (i < 0 || j < 0 || i >= SIZE || j >= SIZE || !this.mask[j * SIZE + i]) continue; const px = X0 + i + .5 - x, pz = Z0 + j + .5 - z, f = px * dx + pz * dz, s = px * -dz + pz * dx; if (Math.abs(s) > half || Math.abs(f) > len) continue; out[this.kindOf[this.land.crop(X0 + i + .5, Z0 + j + .5)] || 1]++; this.clear(i, j); } return out; }
  clear(i, j) { this.mask[j * SIZE + i] = 0; const o = (j >> 3) * 256 + (i >> 3); if (this.occ[o]) this.occ[o]--; const d = this.dirty ||= [i, j, i, j]; d[0] = Math.min(d[0], i); d[1] = Math.min(d[1], j); d[2] = Math.max(d[2], i); d[3] = Math.max(d[3], j); }
  // what has been cut, packed small for the save file: runs of cleared square metres
  save() { const m = this.mask, f = this.full; if (!f) return null; const o = []; let k = 0; for (let i = 0; i < m.length; i++) { if (f[i] && !m[i]) { const a = i; while (i < m.length && f[i] && !m[i]) i++; o.push((a - k).toString(36), (i - a).toString(36)); k = i; } } return o.join(' '); }
  restore(s) { if (!s) return; const L = s.split(' '); let k = 0; for (let i = 0; i < L.length; i += 2) { k += parseInt(L[i], 36); const n = parseInt(L[i + 1], 36); for (let j = 0; j < n; j++) if (this.mask[k + j]) this.clear((k + j) % SIZE, ((k + j) / SIZE) | 0); k += n; } }
  flush() {     // send only the changed corner of the map to the graphics card
    if (!this.dirty) return; const [a, b, c, d] = this.dirty, r = this.r, gl = r.getContext(), id = r.properties.get(this.tex).__webglTexture; if (!id) return; this.dirty = null; const w = c - a + 1, h = d - b + 1, o = new Uint8Array(w * h); for (let j = 0; j < h; j++) o.set(this.mask.subarray((b + j) * SIZE + a, (b + j) * SIZE + a + w), j * w);
    r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D, id); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, a, b, w, h, gl.RED, gl.UNSIGNED_BYTE, o); r.state.unbindTexture();
  }
}
