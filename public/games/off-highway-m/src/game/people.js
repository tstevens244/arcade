// People: a skinned body with clothes, moved by recorded motion, with arms and legs that can reach for things.
import * as THREE from '../../vendor/three.js';
import { patch, swapIn } from '../engine/chunks.js';
import { stack } from '../world/build.js';

const V = THREE.Vector3, Q = THREE.Quaternion, cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
async function unzip(url) { const r = await fetch(url); if (!r.ok) throw new Error('Could not load ' + url); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
const head = buf => { const n = new DataView(buf).getUint32(0, true); return [JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), 4 + n]; };

// ---- cloth and skin
export function skinMaterial(tc, tn, o = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }); m.defines = { STANDARD: '', NO_SHADE: 1 }; m.shadowSide = THREE.DoubleSide; const skins = o.skins ?? 1;
  m.userData.wet = { value: 0 }; const hide = m.userData.hide = { value: 0 }, neck = m.userData.neck = { value: new THREE.Vector3() };
  return patch(m, 'man' + skins, s => {
    s.uniforms.kC = { value: tc }; s.uniforms.kN = { value: tn }; s.uniforms.uSoak = m.userData.wet; s.uniforms.uHide = hide; s.uniforms.uNeck = neck;
    swapIn(s, 'vertexShader', [['#include <common>', '#include <common>\nattribute vec4 aX; varying vec3 vTint; varying vec2 vKuv; flat varying float vLay; varying float vHgt; uniform float uHide; uniform vec3 uNeck;'], ['#include <project_vertex>', 'if ( uHide > .5 && ( skinIndex.x == 4. || skinIndex.x == 35. || skinIndex.x == 3. && skinWeight.x < .72 && skinIndex.y == 4. ) ) transformed = uNeck;\n#include <project_vertex>'], ['#include <uv_vertex>', '#include <uv_vertex>\nvTint = pow( aX.yzw, vec3( 2.2 ) ); vKuv = uv; vLay = floor( aX.x * 255. + .5 ); vHgt = position.y;']]);
    swapIn(s, 'fragmentShader', [['#include <common>', '#include <common>\nvarying vec3 vTint; varying vec2 vKuv; flat varying float vLay; varying float vHgt; uniform mediump sampler2DArray kC, kN; uniform float uSoak; float skinK = 0.;'],
      ['#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(/reflectedLight\.directDiffuse \+= irradiance \* BRDF_Lambert/g, `vec3 soft = irradiance; if ( skinK > .5 ) { vec3 wr = vec3( .30, .11, .06 ), wd = clamp( ( dot( geometryNormal, directLight.direction ) + wr ) / ( 1. + wr ), 0., 1. ); soft = directLight.color * pow( wd, 1. + wr * 2.6 ) * .94; }
reflectedLight.directDiffuse += soft * BRDF_Lambert`)],
      ['#include <map_fragment>', `vec4 kc = texture( kC, vec3( vKuv, vLay ) ); float far_ = clamp( length( fwidth( vKuv ) ) * 160., 0., 1. ); if ( kc.a < mix( .52, .22, far_ ) ) discard; diffuseColor.rgb *= kc.rgb * vTint; skinK = vLay < ${skins.toFixed(1)} - .5 ? 1. : 0.;`],
      ['#include <roughnessmap_fragment>', 'vec4 kn = texture( kN, vec3( vKuv, vLay ) ); float soak = max( uSoak, uWeather.x * .8 ) * ( 1. - skinK * .6 ); float roughnessFactor = clamp( kn.b * mix( 1., .62, soak ), .05, 1. ); diffuseColor.rgb *= mix( 1., .58, soak ); float matAO = 1.;'],
      ['#include <normal_fragment_maps>', '{ vec3 mapN; mapN.xy = ( kn.rg * 2. - 1. ); mapN.z = sqrt( saturate( 1. - dot( mapN.xy, mapN.xy ) ) ); mat3 fr = tangentFrame( - vViewPosition, normal, vKuv ); normal = normalize( fr * mapN ); }']]);
  });
}
class Bones extends THREE.Skeleton { constructor(n) { super(Array.from({ length: n }, () => new THREE.Bone())); this.computeBoneTexture(); } update() { this.boneTexture.needsUpdate = true; } }

export class People {
  constructor(g) { this.g = g; this.base = g.world.base + 'people/'; this.man = {}; this.mat = {}; this.list = []; }
  async start() { const [h, o] = head(this.buf = await unzip(this.base + 'moves.bin')); this.moves = h; const nb = this.nb = 36; for (const k in h) { const m = h[k]; m.q = new Int16Array(this.buf, o + m.off, m.n * nb * 4); m.h = new Int16Array(this.buf, o + m.off + m.n * nb * 8, m.n * 3); } return this; }
  async pictures(name, files, size, skins) { const s = this.g.stage, U = t => files.map(f => `${this.base}${f}${t}.webp`), [c, n] = await Promise.all([stack(s.r, U('c'), size, true, s.q.aniso), stack(s.r, U('n'), size / 2, false, s.q.aniso)]); return this.mat[name] = skinMaterial(c, n, { skins }); }
  async body(name) {
    if (this.man[name]) return this.man[name]; const b = await unzip(this.base + name + '.man'), [h, o] = head(b), n = h.n, g = new THREE.BufferGeometry(), A = (T, i, k) => new T(b, o + h.off[i], n * k);
    const p = new Float32Array(n * 3), q = A(Int16Array, 0, 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = q[i * 4 + k] / 32767 * h.s + h.c[k];
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(A(Int8Array, 1, 4), 4), 3, 0, true)); g.setAttribute('uv', new THREE.BufferAttribute(A(Uint16Array, 2, 2), 2, true)); g.setAttribute('aX', new THREE.BufferAttribute(A(Uint8Array, 3, 4), 4, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(A(Uint8Array, 4, 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(A(Uint8Array, 5, 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new (h.w === 32 ? Uint32Array : Uint16Array)(b, o + h.off[6], h.i), 1)); g.boundingSphere = new THREE.Sphere(new V(0, .9, 0), 1.4);
    const id = {}; h.bones.forEach((k, i) => id[k] = i); const J = h.j.map(a => new V(...a)), tip = {}; for (const k in h.tip) tip[k] = new V(...h.tip[k]);
    // how each limb lies at rest: along the bone, and the way it bends
    const F = {}, fr = (a, b, hinge) => { const d = b.clone().sub(a).normalize(), k = hinge.clone().addScaledVector(d, -hinge.dot(d)).normalize(); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, k, d.clone().cross(k))).invert(); };
    for (const s of 'LR') { const u = J[id['arm' + s]], f = J[id['fore' + s]], w = J[id['hand' + s]], hA = f.clone().sub(u).cross(w.clone().sub(f)), hK = new V(1, 0, 0); F['arm' + s] = fr(u, f, hA); F['fore' + s] = fr(f, w, hA); F['thigh' + s] = fr(J[id['thigh' + s]], J[id['shin' + s]], hK); F['shin' + s] = fr(J[id['shin' + s]], J[id['foot' + s]], hK);
      const G = h.grip[s], d = new V(...G.d), nn = new V(...G.n), k = new V().crossVectors(nn, d).normalize(), side = new V(...G.s), kn = G.k.map(a => new V(...a)), across = kn[0].clone().sub(kn[3]).normalize();
      // palm frame: x towards the thumb side, y along the fingers, z out of the palm
      const y = d.clone().normalize(), z = nn.clone().addScaledVector(y, -nn.dot(y)).normalize(), x = new V().crossVectors(y, z); const qPalm = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); F['palm' + s] = { q: qPalm, inv: qPalm.clone().invert(), c: new V(...G.c).sub(w), thumb: across.dot(x) > 0 ? 1 : -1 };
      for (const a of ['ia', 'fa', 'ta']) { const nx = J[id[a[0] + 'b' + s]], dir = nx.clone().sub(J[id[a + s]]).normalize(); F[a + s] = a === 'ta' ? new V().crossVectors(dir, across.clone().multiplyScalar(-1).addScaledVector(nn, -.6)).normalize() : new V().crossVectors(dir, nn).normalize(); } }
    return this.man[name] = { name, h, g, id, J, tip, F, par: h.par, eye: new V(...h.eye) };
  }
  make(body, mat) { const f = new Figure(this, this.man[body], this.mat[mat], mat); this.list.push(f); this.g.stage.scene.add(f.root); return f; }
  drop(f) { this.g.stage.scene.remove(f.root); f.sk.dispose(); this.list = this.list.filter(x => x !== f); }
}

const q1 = new Q(), q2 = new Q(), q3 = new Q(), v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), v5 = new V(), m1 = new THREE.Matrix4(), X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1);
const basis = (d, h, out) => { v4.copy(h).addScaledVector(d, -h.dot(d)); if (v4.lengthSq() < 1e-8) v4.set(d.y, d.z, d.x).addScaledVector(d, -(d.y * d.x + d.z * d.y + d.x * d.z)); v4.normalize(); v5.crossVectors(d, v4); return out.setFromRotationMatrix(m1.makeBasis(d, v4, v5)); };
// One person. Everything is worked out in the person's own space: +z ahead, feet at the origin.
export class Figure {
  constructor(P, man, mat) {
    this.P = P; this.man = man; const n = this.n = P.nb; this.id = man.id; this.sk = new Bones(n); const m = this.mesh = new THREE.SkinnedMesh(man.g, mat); m.bindMode = THREE.DetachedBindMode; m.bind(this.sk, new THREE.Matrix4()); m.boundingSphere = man.g.boundingSphere; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.root = new THREE.Group(); this.root.add(m);
    this.l = Array.from({ length: n }, () => new Q()); this.w = Array.from({ length: n }, () => new Q()); this.p = Array.from({ length: n }, () => new V()); this.hip = new V(0, man.J[0].y, 0); this.scale = new Float32Array(n).fill(1); this.sway = new V(); this.swayV = new V(); this.old = new V(); this.t = Math.random() * 9; this.blink = 0;
  }
  // ---- recorded motion
  _at(m, ph, k, out) { const n = m.n - 1, x = ph * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, a = i * this.n * 4 + k * 4, b = a + this.n * 4, q = m.q; let s = q[a] * q[b] + q[a + 1] * q[b + 1] + q[a + 2] * q[b + 2] + q[a + 3] * q[b + 3] < 0 ? -f : f; const g = 1 - f; return out.set(q[a] * g + q[b] * s, q[a + 1] * g + q[b + 1] * s, q[a + 2] * g + q[b + 2] * s, q[a + 3] * g + q[b + 3] * s).normalize(); }
  _hip(m, ph, out) { const n = m.n - 1, x = ph * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, h = m.h, a = i * 3; return out.set(lerp(h[a], h[a + 3], f), lerp(h[a + 1], h[a + 4], f), lerp(h[a + 2], h[a + 5], f)).multiplyScalar(1 / 8000 * this.man.J[0].y / .933); }
  start(name, ph = 0) { const m = this.P.moves[name]; ph = ((ph % 1) + 1) % 1; for (let k = 0; k < this.n; k++) this._at(m, ph, k, this.l[k]); this._hip(m, ph, this.hip); return this; }
  // lay another motion over it; only = first bones it may touch
  mix(name, ph, w, only = null, keepHip = false) { if (w <= .001) return this; const m = this.P.moves[name]; ph = cl(ph, 0, 1); for (let k = 0; k < this.n; k++) { if (only && !only[k]) continue; this.l[k].slerp(this._at(m, ph, k, q1), w); } if (!only && !keepHip) this.hip.lerp(this._hip(m, ph, v1), w); return this; }
  more(name, ph, k, only) { const b = this.P.moves.idle; for (let i = 0; i < this.n; i++) if (only[i]) { this._at(b, 0, i, q1); q2.copy(q1).invert().multiply(this.l[i]); const a = 2 * Math.acos(cl(Math.abs(q2.w), 0, 1)); if (a < 1e-3) continue; if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); const s = Math.sin(a / 2), b2 = a * k / 2, r = Math.sin(b2) / s; q2.set(q2.x * r, q2.y * r, q2.z * r, Math.cos(b2)); this.l[i].copy(q1).multiply(q2); } return this; }
  mask(...from) { const key = from.join(), M = (this.man.masks ||= {}); if (M[key]) return M[key]; const m = new Uint8Array(this.n); for (let i = 0; i < this.n; i++) { let k = i; while (k >= 0) { if (from.includes(this.man.h.bones[k])) { m[i] = 1; break; } k = this.man.par[k]; } } return M[key] = m; }
  turn(b, axis, a) { this.l[this.id[b]].premultiply(q1.setFromAxisAngle(axis, a)); return this; }      // turn a bone about an axis of its parent
  // ---- the chain of bones, worked out from the hips
  solve(from = 0) { const { par, J } = this.man, l = this.l, w = this.w, p = this.p; for (let k = from; k < this.n; k++) { const a = par[k]; if (a < 0) { w[k].copy(l[k]); p[k].copy(this.hip); } else { w[k].multiplyQuaternions(w[a], l[k]); p[k].subVectors(J[k], J[a]).applyQuaternion(w[a]).add(p[a]); } } return this; }
  _kids(k) { const { par, J } = this.man, w = this.w, p = this.p; for (let i = k + 1; i < this.n; i++) if (par[i] >= k && this._under(i, k)) { const a = par[i]; w[i].multiplyQuaternions(w[a], this.l[i]); p[i].subVectors(J[i], J[a]).applyQuaternion(w[a]).add(p[a]); } }
  _under(i, k) { while (i > k) i = this.man.par[i]; return i === k; }
  setW(k, q) { const a = this.man.par[k]; this.w[k].copy(q); if (a >= 0) this.l[k].copy(this.w[a]).invert().multiply(q); else this.l[k].copy(q); this._kids(k); }
  // two bones reaching for a point. hint = the way the elbow or knee should point
  reach(a, b, c, T, hint, k = 1, slide = 0) {
    const id = this.id, A = this.p[id[a]], J = this.man.J, l1 = J[id[b]].distanceTo(J[id[a]]), l2 = J[id[c]].distanceTo(J[id[b]]); v1.subVectors(T, A); let d = v1.length(), max = (l1 + l2) * .999; if (slide && d > max) { A.addScaledVector(v1, Math.min(slide, d - max) / d); v1.subVectors(T, A); d = v1.length(); } v1.multiplyScalar(1 / Math.max(d, 1e-5)); d = cl(d, Math.abs(l1 - l2) + .01, max);
    v2.copy(hint).addScaledVector(v1, -hint.dot(v1)); if (v2.lengthSq() < 1e-6) v2.set(0, 0, 1).addScaledVector(v1, -v1.z); v2.normalize(); const ca = cl((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca), leg = a[0] === 't'; const up = new V().copy(v1).multiplyScalar(ca).addScaledVector(v2, sa), mid = new V().copy(A).addScaledVector(up, l1), low = new V().copy(A).addScaledVector(v1, d).sub(mid).normalize(), hinge = new V().crossVectors(up, low); if (hinge.lengthSq() < 1e-6) hinge.crossVectors(v1, v2).negate(); hinge.normalize(); if (leg && this.man.kneeFlip === undefined) this.man.kneeFlip = 1;
    const F = this.man.F, qa = basis(up, hinge, new Q()).multiply(F[a]), qb = basis(low, hinge, new Q()).multiply(F[b]); if (k < 1) { qa.copy(this.w[id[a]]).slerp(q3.copy(basis(up, hinge, q3)).multiply(F[a]), k); }
    this.w[id[a]].copy(qa); this.l[id[a]].copy(this.w[this.man.par[id[a]]]).invert().multiply(qa); this.p[id[b]].copy(mid); if (k < 1) { this._kids(id[a]); qb.copy(this.w[id[b]]).slerp(basis(low, hinge, q3).multiply(F[b]), k); } this.setW(id[b], qb); return this;
  }
  // put a hand on a grip: q turns the palm frame (x thumb side, y along the fingers, z out of the palm)
  hand(s, pos, q, hint, k = 1, slide = 0) { const id = this.id, f = this.man.F['palm' + s], h = id['hand' + s]; q2.copy(q).multiply(f.inv); const wq = new Q().copy(this.w[h]).slerp(q2, k); v3.copy(f.c).applyQuaternion(wq); const T = new V().copy(pos).sub(v3); if (k < 1) T.lerpVectors(this.p[h], T, k); this.reach('arm' + s, 'fore' + s, 'hand' + s, T, hint, 1, slide); this.setW(h, wq); return this; }
  fingers(s, index, rest, thumb = rest, k = 1) { const id = this.id, F = this.man.F, set = (n, ax, a) => { const i = id[n + s]; q1.setFromAxisAngle(ax, a); this.l[i].slerp(q1, k); }; set('ia', F['ia' + s], index); set('ib', F['ia' + s], index * 1.15); set('fa', F['fa' + s], rest); set('fb', F['fa' + s], rest * 1.15); set('ta', F['ta' + s], thumb * .45); set('tb', F['ta' + s], thumb * .6); this._kids(id['hand' + s]); return this; }
  // the forearm shares the twist of the wrist
  twist() { for (const s of 'LR') { const id = this.id, f = id['fore' + s], h = id['hand' + s], t = id['tw' + s], J = this.man.J; v1.subVectors(J[h], J[f]).normalize(); const r = this.l[h], d = r.x * v1.x + r.y * v1.y + r.z * v1.z; q1.set(v1.x * d, v1.y * d, v1.z * d, r.w).normalize(); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w); q2.identity().slerp(q1, .55); this.w[t].multiplyQuaternions(this.w[f], q2); this.p[t].copy(this.p[f]); } return this; }
  // hair that swings
  tail(dt, at) { if (dt > 0) { v1.copy(at).sub(this.old); this.old.copy(at); const s = this.sway, V_ = this.swayV; if (v1.lengthSq() < 4) { V_.x += (-s.x * 90 - V_.x * 7) * dt - v1.x * 2.2; V_.z += (-s.z * 90 - V_.z * 7) * dt - v1.z * 2.2; V_.y += (-s.y * 90 - V_.y * 7) * dt - v1.y * 3; s.addScaledVector(V_, dt); s.clampLength(0, .7); } } q1.copy(this.root.quaternion).invert(); v1.copy(this.sway).applyQuaternion(q1); const k = this.id.tail; this.l[k].setFromAxisAngle(X, cl(-v1.z - Math.abs(v1.y) * .4, -.9, .25)); q2.setFromAxisAngle(Z, cl(v1.x, -.6, .6)); this.l[k].premultiply(q2); this.w[k].multiplyQuaternions(this.w[this.id.head], this.l[k]); return this; }
  // hand the bones to the graphics card
  done() { const B = this.sk.boneMatrices, J = this.man.J; for (let k = 0; k < this.n; k++) { const s = this.scale[k], q = this.w[k]; v1.copy(J[k]).multiplyScalar(s).applyQuaternion(q); v2.subVectors(this.p[k], v1); v3.set(s, s, s); m1.compose(v2, q, v3).toArray(B, k * 16); } return this; }
  toWorld(p, out) { return out.copy(p).applyMatrix4(this.root.matrixWorld); }
}
