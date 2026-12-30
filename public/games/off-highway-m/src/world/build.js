// Buildings and everything in them. One material reads a stack of wall, wood, cloth and paper pictures, so a whole house is a few draws.
import * as THREE from '../../vendor/three.js';
import { patch, swapIn, GLSL_AIR, GLSL_GLOBALS } from '../engine/chunks.js';
import { G, BLANK, useGlobals, LAMPS, LAMP_VECS } from '../engine/globals.js';
import { LATE, GLSL_LATE } from '../engine/late.js';

const deg = Math.PI / 180;
// ---- picture stacks, sent to the graphics card one layer at a time
// for browsers that do not resize a picture while they decode it
const redraw = (b, size) => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, size, size); b.close?.(); return c; };
export async function stack(r, urls, size, srgb, aniso, onPart = () => {}) {
  const t = new THREE.DataArrayTexture(null, size, size, urls.length), gl = r.getContext(); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.source.dataReady = false; t.needsUpdate = true; r.initTexture(t);
  const id = r.properties.get(t).__webglTexture; let next = 0;
  const work = async () => { while (next < urls.length) { const i = next++, res = await fetch(urls[i]); if (!res.ok) throw new Error('Could not load ' + urls[i]); let b = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: size, resizeHeight: size, resizeQuality: 'high' }); if (b.width !== size || b.height !== size) b = redraw(b, size); r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D_ARRAY, id); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close?.(); onPart(); } };
  await Promise.all([0, 1, 2, 3, 4, 5].map(work)); r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D_ARRAY, id); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); r.state.unbindTexture(); t.source.dataReady = false; return t;
}
export const GLOW = { value: new Float32Array(24) };
function kitMaterial(tc, tn, metal, o) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: o.two ? THREE.DoubleSide : THREE.FrontSide }); m.defines = { STANDARD: '' }; for (const d of o.def || []) m.defines[d] = 1; if (m.defines.OUTDOOR) m.defines.REVEAL = 1; m.defines.NO_SHADE = 1; m.envMapIntensity = 1; m.shadowSide = THREE.DoubleSide; const glow = o.glow || GLOW;
  return patch(m, 'kit' + JSON.stringify([o.def, o.prop, o.two, metal.length]), s => {
    s.uniforms.kC = { value: tc }; s.uniforms.kN = { value: tn }; s.uniforms.kMet = { value: metal }; s.uniforms.uGlow = glow; s.uniforms.uDirt = o.dirt || { value: 0 };
    swapIn(s, 'vertexShader', [['#include <common>', '#include <common>\nattribute vec4 aX; attribute float aGlow; varying vec3 vTint; varying vec2 vKuv; flat varying float vLay; varying float vGlow; uniform float uGlow[ 24 ];'],
      ['#include <uv_vertex>', '#include <uv_vertex>\nvTint = pow( aX.yzw, vec3( 2.2 ) ); vKuv = uv; vLay = floor( aX.x * 255. + .5 ); vGlow = aGlow > .5 ? uGlow[ int( aGlow + .5 ) - 1 ] : 0.;']]);
    swapIn(s, 'fragmentShader', [['#include <common>', `#include <common>\nvarying vec3 vTint; varying vec2 vKuv; flat varying float vLay; varying float vGlow; uniform mediump sampler2DArray kC, kN; uniform float kMet[ ${metal.length} ];`],
      ['#include <map_fragment>', 'vec4 kc = texture( kC, vec3( vKuv, vLay ) );' + (o.prop ? ' if ( vLay > 20.5 && vLay < 21.5 && kc.a < .45 ) discard;' : '') + ' diffuseColor.rgb *= kc.rgb * vTint;'],
      ['#include <roughnessmap_fragment>', o.prop ? 'vec4 kn = texture( kN, vec3( vKuv, vLay ) ); float roughnessFactor = clamp( fract( min( kn.b, .998 ) * 2. ), .06, 1. ); float matAO = 1.;' : 'vec4 kn = texture( kN, vec3( vKuv, vLay ) ); float roughnessFactor = clamp( kn.b, .05, 1. ); float matAO = 1.;'],
      ['#include <metalnessmap_fragment>', o.prop ? 'float metalnessFactor = step( .5, kn.b );' : 'float metalnessFactor = kMet[ int( vLay + .5 ) ];'],
      ['#include <normal_fragment_maps>', `{ vec3 mapN; mapN.xy = ( kn.rg * 2. - 1. ); mapN.z = sqrt( saturate( 1. - dot( mapN.xy, mapN.xy ) ) ); mat3 fr = tangentFrame( - vViewPosition, normal, vKuv ); normal = normalize( fr * mapN ); }
#ifdef OUTDOOR
weatherSurface( diffuseColor.rgb, roughnessFactor, normalize( normal * mat3( viewMatrix ) ), cameraPosition + vRel );
#endif`],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow * diffuseColor.rgb * vec3( 1., .86, .62 );']]);
  });
}
const depthMat = () => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); return m; };

// ---- glass: drawn after everything else, over the finished picture
export function glassMaterial(far) {
  return new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...LATE, uFar: far, tEnvK: { value: 1 } }, vertexShader: /* glsl */`
attribute vec3 aN; attribute float aKind; attribute vec2 aQ; varying vec3 vRel, vN; varying vec2 vQ; flat varying float vK; varying float vZ; varying vec4 vC;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vRel=w.xyz-cameraPosition; vN=mat3(modelMatrix)*aN; vQ=aQ; vK=aKind; vec4 mv=viewMatrix*w; vZ=-mv.z; gl_Position=vC=projectionMatrix*mv; }`, fragmentShader: /* glsl */`
varying vec3 vRel, vN; varying vec2 vQ; flat varying float vK; varying float vZ; varying vec4 vC; uniform vec2 uFar;
${GLSL_GLOBALS} ${GLSL_AIR} ${GLSL_LATE}
void main(){
  vec2 uv=gl_FragCoord.xy*uResL.xy; float sz=sceneZ(uv); if(vZ>sz+.004+vZ*.0006) discard;
  vec3 v=normalize(vRel), n=normalize(vN); if(dot(n,v)>0.) n=-n; float c=max(-dot(n,v),0.);
  vec2 wv=vec2(vnoise(vQ*3.1+7.),vnoise(vQ*3.1+31.))-.5; vec3 nn=normalize(n+vec3(wv.x,wv.y,wv.x)*.012); vec3 r=reflect(v,nn); vec3 sky=skyLow(normalize(vec3(r.x,abs(r.y)*.9+.02,r.z)));
  float in_=clamp((uVolD.x-1.)/1.6,0.,1.); float land=smoothstep(.10,.0,r.y+(vnoise(vec2(atan(r.x,r.z)*9.,1.))-.5)*.08); sky=mix(sky,sky*vec3(.16,.14,.10),land*.9);
  float f=.045+.955*pow(1.-c,5.); float dirt=(.25+.75*vnoise(vQ*5.))*(.3+.7*vnoise(vQ*21.+3.)); float s=pow(max(dot(r,uSunDir),0.),900.)*14.;
  sky=mix(sky,uAmbAvg*.012,in_); s*=1.-in_; vec3 col; float a;
  if(vK<.5){ a=min(1.,f*1.25); col=sky*(f*1.25)+uSunCol*s*f; float d=dirt*.045; col+=(uAmbAvg*.10+uSunCol*.03*max(dot(uSunDir,-n),0.))*d*3.; a+=d; if(uFar.x>0.){ float k=uFar.x; col+=mix(vec3(.004),vec3(1.,.62,.26)*.55,uFar.y)*k*(1.-a); a=mix(a,1.,k);} }
  else if(vK<1.5){ float g=.30+.10*sin(vQ.x*900.)*sin(vQ.y*900.)*step(vZ,1.2); a=g/mix(1.,max(c,.25),.6); a=min(a,.85); col=vec3(.012)*a+uAmbAvg*.012*a+uSunCol*max(dot(uSunDir,-n),0.)*.008*a; if(uFar.x>0.){ a=mix(a,1.,uFar.x);} }
  else if(vK<2.5){ a=min(1.,f*1.5)+.02; col=sky*f*uFar.y+vec3(.02)*f; }
  else if(vK>4.5){ a=f*.8+.015; col=mix(uAmbAvg*.02,uAmbAvg*.05,vnoise(vQ*3.))*a+vec3(1.,.8,.5)*uVolD.yzw*.10*a; }
  else if(vK>3.5){ a=.86; float t=max(dot(uSunDir,n),0.)+max(dot(uSunDir,-n),0.)*.8; col=(uAmbAvg*.16+uSunCol*t*.07)*vec3(1.,.97,.88)*(.85+.3*dirt); a=.9; }
  else { a=1.; vec3 q=reflect(v,n); float hz=.02+.05*vnoise(vec2(atan(q.x,q.z)*14.,2.)); vec3 up_=skyLow(normalize(vec3(q.x,max(q.y,.0)+.01,q.z))), gr=(uAmbAvg*.30+uSunCol*max(uSunDir.y,.05)*.30)*mix(vec3(.13,.11,.05),vec3(.20,.17,.10),vnoise(q.xz/max(-q.y,.03)*2.)); vec3 out_=mix(gr,mix(gr*.35,up_,smoothstep(hz,hz+.02,q.y)),smoothstep(-.02,.0,q.y)); col=mix(out_*.86,uAmbAvg*.035*(.8+.4*vnoise(q.xy*2.+q.z)),in_); }
  vec3 tr,ad; airBetween(vRel,tr,ad); gl_FragColor=vec4(col*tr+ad*a,a);
}`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
}
// where the loose pieces of the old house end up: sideways, down, sideways, and how they lie
const REST = { weak0: [-.62, 2.64, .22, 7, -12, 14], weak1: [.10, 2.60, -.42, -9, 8, 24], weak2: [-.22, 2.70, .30, 6, 9, -20], weak3: [.28, 2.52, -.15, 13, -10, 35], weak4: [.10, 2.70, .22, -5, 8, 12], fall0: [.12, 2.90, .22, 9, -7, 18], fall1: [.22, 2.78, .10, -11, 8, -16], fall2: [-.10, 2.50, .22, 8, 12, 30], fall3: [-.30, 2.22, .34, -8, 9, 22] };
const KIND = { clear: 0, screen: 1, lamp: 2, mirror: 3, frost: 4, case: 5 };
export function glassGeometry(list) {
  const P = [], N = [], K = [], Q = [], F = [], L = []; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const [kind, , p] of list) { const n = p.length / 3, s = P.length / 3; L.push({ kind, s, n }); a.fromArray(p, 0); b.fromArray(p, 3).sub(a); c.fromArray(p, (n - 1) * 3).sub(a); const nn = b.clone().cross(c).normalize(), u = b.clone().normalize(), v = nn.clone().cross(u); for (let i = 0; i < n; i++) { P.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); N.push(nn.x, nn.y, nn.z); K.push(KIND[kind] ?? 0); c.fromArray(p, i * 3); Q.push(c.dot(u), c.dot(v)); } for (let i = 1; i < n - 1; i++) F.push(s, s + i, s + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(F); g.userData.panes = L; return g;
}

async function unzip(url) { const r = await fetch(url); if (!r.ok) throw new Error('Could not load ' + url); const s = r.body.pipeThrough(new DecompressionStream('gzip')); return new Response(s).arrayBuffer(); }
export function parse(buf) { const n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n; return { meta, buf, o }; }
export function meshGeometry(e, buf, o) {
  const g = new THREE.BufferGeometry(), p = new THREE.InterleavedBuffer(new Int16Array(buf, o + e.p, e.v * 4), 4), f = new Float32Array(e.v); const gl = new Int16Array(buf, o + e.p, e.v * 4); for (let i = 0; i < e.v; i++) f[i] = gl[i * 4 + 3];
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(p, 3, 0, true)); g.setAttribute('aGlow', new THREE.InterleavedBufferAttribute(p, 1, 3, false)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(buf, o + e.n, e.v * 4), 4), 3, 0, true));
  const h = new Uint16Array(buf, o + e.u, e.v * 2), F16 = typeof Float16Array !== 'undefined'; g.setAttribute('uv', F16 ? new THREE.BufferAttribute(new Float16Array(buf, o + e.u, e.v * 2), 2) : new THREE.BufferAttribute(Float32Array.from(h, v => THREE.DataUtils.fromHalfFloat(v)), 2));
  g.setAttribute('aX', new THREE.BufferAttribute(new Uint8Array(buf, o + e.x, e.v * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(e.w === 32 ? new Uint32Array(buf, o + e.f, e.i) : new Uint16Array(buf, o + e.f, e.i), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.75); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1)); return g;
}
const volTex = (d, n, f) => { const t = new THREE.Data3DTexture(d, n[0], n[1], n[2]); t.format = f; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };

export class Kit {
  static async load(r, base, q, onPart) {
    const info = await (await fetch(base + 'tex/kit/kit.json')).json(), sz = q.name === 'low' || q.name === 'medium' ? 512 : 1024, k = new Kit(); k.info = info;
    const U = (d, n, t) => n.map(v => `${base}tex/${d}/${v}_${t}.webp`), pr = Array.from({ length: info.props }, (_, i) => i);
    const [a, b, c, d] = await Promise.all([stack(r, U('kit', info.names, 'c'), q.kitSize || sz, true, q.aniso, onPart), stack(r, U('kit', info.names, 'n'), 512, false, q.aniso, onPart), stack(r, U('props', pr, 'c'), 512, true, q.aniso, onPart), stack(r, U('props', pr, 'n'), q.name === 'low' ? 256 : 512, false, q.aniso, onPart)]);
    k.tex = { a, b, c, d }; k.metal = new Float32Array(info.metal); return k;
  }
  make(o) { return o.prop ? kitMaterial(this.tex.c, this.tex.d, new Float32Array(1), o) : kitMaterial(this.tex.a, this.tex.b, this.metal, o); }
}
export class Building {
  static hour = 9;
  static async load(url, kit) { const b = new Building(); Object.assign(b, parse(await unzip(url))); b.kit = kit; return b; }
  place(x, y, z, ry = 0, o = {}) {
    const m = this.meta, root = this.root = new THREE.Group(); root.position.set(x, y, z); root.rotation.y = ry * deg; root.updateMatrixWorld(true); this.opt = o; this.name = m.name; this.ry = ry * deg; this.glow = { value: new Float32Array(24) }; this.parts = {}; this.small = []; this.inside = []; const k = this.kit, G_ = this.glow;
    const M = this.mats = { ext: k.make({ def: ['OUTDOOR', 'NO_VOL'], glow: G_ }), int: k.make({ def: ['INDOOR'], glow: G_ }), node: k.make({ def: [], glow: G_ }), extp: k.make({ def: ['OUTDOOR', 'NO_VOL'], prop: 1, glow: G_ }), intp: k.make({ def: ['INDOOR'], prop: 1, glow: G_ }), nodep: k.make({ def: [], prop: 1, glow: G_ }) };
    for (const [n, v] of Object.entries(m.nodes)) { const g = new THREE.Group(); g.position.fromArray(v.pivot); g.name = n; root.add(g); const ax = v.axis ? new THREE.Vector3().fromArray(v.axis) : null; this.parts[n] = { name: n, ...v, axis: ax, g, home: g.position.clone(), t: 0, to: 0, box: new THREE.Box3(), kids: [], b: this }; }
    for (const e of m.meshes) {
      const node = this.parts[e.g], out = e.g === 'ext', sm_ = e.g === 'sml', mesh = new THREE.Mesh(meshGeometry(e, this.buf, this.o), M[(node ? 'node' : out ? 'ext' : 'int') + (e.kind === 'p' ? 'p' : '')]); mesh.position.fromArray(e.c); mesh.scale.setScalar(e.s); mesh.castShadow = !sm_; mesh.receiveShadow = true; mesh.name = e.g; (node ? node.g : root).add(mesh);
      if (node) { const h = new THREE.Vector3(e.s, e.s, e.s), P = mesh.geometry.attributes.position; const bb = new THREE.Box3(), t = new THREE.Vector3(); for (let i = 0; i < e.v; i++) bb.expandByPoint(t.fromBufferAttribute(P, i).multiplyScalar(e.s).add(mesh.position)); node.box.union(bb); }
      if (sm_) this.small.push(mesh); else if (!out && !node) this.inside.push(mesh);
    }
    this.live = Object.values(this.parts).filter(p => /hand|pend|spin|weak|fall/.test(p.kind)); for (const n in this.parts) { const p = this.parts[n]; p.t0 = p.t = p.to = /^(door|lid)$/.test(p.kind) ? Math.min(1, Math.abs((p.ajar || 0) / (p.open || 90))) : +p.ajar || 0; if (p.t) { p.dirty = 1; this.pose(p); } }
    this.lamps = m.lamps.map((l, i) => ({ ...l, i, on: l.on ? 1 : 0, now: l.on ? 1 : 0, pos: new THREE.Vector3().fromArray(l.p).applyMatrix4(root.matrixWorld), b: this })); this.rooms = m.rooms.map(r => ({ ...r })); this.inv = root.matrixWorld.clone().invert();
    this.far = { value: new THREE.Vector2(0, 0) }; const gm = glassMaterial(this.far); this.glass = []; const by = {}; for (const g of m.glass) (by[g[1]] ||= []).push(g); for (const [n, l] of Object.entries(by)) { const g = new THREE.Mesh(glassGeometry(l), gm); g.matrixAutoUpdate = false; g.renderOrder = 5; g.onNode = n ? this.parts[n].g : root; this.glass.push(g); }
    if (m.vol) { const v = m.vol; this.vol = { t: volTex(new Uint8Array(this.buf, this.o + v.d, v.n[0] * v.n[1] * v.n[2] * 4), v.n, THREE.RGBAFormat), m: volTex(new Uint8Array(this.buf, this.o + v.m, v.n[0] * v.n[1] * v.n[2]), v.n, THREE.RedFormat), o: v.o, s: v.s }; }
    this.pos = root.position.clone(); const bb = new THREE.Box3(), t = new THREE.Vector3(); for (const e of m.meshes) if (e.g === 'ext') { t.fromArray(e.c); bb.expandByPoint(t.clone().addScalar(-e.s)); bb.expandByPoint(t.clone().addScalar(e.s)); } this.centre = bb.getCenter(new THREE.Vector3()).applyMatrix4(root.matrixWorld); this.rad = bb.getSize(t).length() / 2; for (const n in this.parts) this.parts[n].g.updateMatrixWorld(true); return this;
  }
  local(p, t = new THREE.Vector3()) { return t.copy(p).applyMatrix4(this.inv); }
  roomAt(p) { const q = this.local(p); let best = null, bv = 1e9; for (const r of this.rooms) if (q.x > r.a[0] && q.y > r.a[1] - .1 && q.z > r.a[2] && q.x < r.b[0] && q.y < r.b[1] && q.z < r.b[2]) { const v = (r.b[0] - r.a[0]) * (r.b[1] - r.a[1]) * (r.b[2] - r.a[2]); if (v < bv) { bv = v; best = r; } } return best; }
  // the parts that move
  step(dt, near = true) {
    for (const p of this.live) if (near || p.vy !== undefined) this.alive(p, dt);
    for (const n in this.parts) { const p = this.parts[n]; if (p.D || p.t === p.to && !p.dirty) continue; const v = p.kind === 'drawer' ? 5 : p.kind === 'slide' ? .62 : p.kind === 'roll' ? .55 : p.lock && /safe/.test(p.lock) ? 1.1 : p.speed || 2.6; p.t += Math.max(-dt * v, Math.min(dt * v, p.to - p.t)); p.dirty = 0; this.pose(p); if (p.onMove) p.onMove(p); }
    for (const l of this.lamps) { const w = l.on ? 1 : 0; l.now += (w - l.now) * Math.min(1, dt * 14); if (Math.abs(w - l.now) < .004) l.now = w; this.glow.value[l.i] = l.now * (l.shine ?? 3.2) * (l.fl ?? 1); }
  }
  pose(p) { const e = p.t * p.t * (3 - 2 * p.t), k = p.kind; if (k === 'drawer' || k === 'slide') p.g.position.copy(p.home).addScaledVector(p.axis, p.open * e); else if (k === 'cover') p.gone = p.t > .5; else if (k === 'roll') p.g.quaternion.setFromAxisAngle(p.axis, -88 * deg * e); else if (k === 'door' || k === 'lid') p.g.quaternion.setFromAxisAngle(p.axis, (p.open || 0) * deg * e); p.g.updateMatrixWorld(true); }
  // clock hands, pendulums, fans, swings, and pieces of the old house on their way down
  alive(p, dt) {
    const k = p.kind, T = G.uTime.value; let a; if (p.vy !== undefined) { if (p.down) return; p.vy += 9.8 * dt; p.g.position.y -= p.vy * dt; p.g.rotation.x += p.rx * dt; p.g.rotation.z += p.rz * dt; if (p.g.position.y < p.home.y - p.deep) this.rest(p); p.g.updateMatrixWorld(true); return; }
    if (k === 'hand') { const h = p.still ? p.still[0] + p.still[1] / 60 : Building.hour; a = -(/_h$/.test(p.name) ? h / 12 : h % 1) * Math.PI * 2; } else if (k === 'pend') a = p.still ? 0 : p.wind ? Math.sin(T * 2.35 + (p.name.charCodeAt(5) || 0) * 1.7) * p.open * deg * (p.push || 0) + Math.sin(T * .31) * p.open * .4 * deg * G.uWind.value.z : Math.sin(T * Math.PI) * p.open * deg; else if (k === 'spin') { p.v = (p.v || 0) + ((p.on ? 13 : 0) - (p.v || 0)) * Math.min(1, dt * .7); a = p.a = (p.a || 0) + p.v * dt; if (p.v < .01) return; } else return;
    if (p.wind) p.push = Math.max(G.uWind.value.z * 1.3, (p.push || 0) - dt * .12); p.g.quaternion.setFromAxisAngle(p.axis, a); p.g.updateMatrixWorld(true);
  }
  drop(p) { const e = REST[p.name] || [0, 2.7, 0, 8, 0]; p.vy = .5; p.deep = e[1]; p.rx = (e[3] * deg) * 1.4 + Math.random() - .5; p.rz = (e[4] * deg) * 1.4 + Math.random() - .5; }
  // lying where it fell, for good
  rest(p) { const e = REST[p.name] || [0, 2.7, 0, 8, 0], first = !p.down; p.down = 1; p.vy = 0; p.g.position.set(p.home.x + e[0], p.home.y - e[1], p.home.z + e[2]); p.g.rotation.set(e[3] * deg, (e[5] || 0) * deg, e[4] * deg); p.g.updateMatrixWorld(true); if (first && p.onRest) p.onRest(p); }
}

// All the buildings together: which one's light is in use, what is near enough to show, and which lamps are lit.
export class Buildings {
  constructor(stage) { this.s = stage; this.list = []; this.extra = []; this.lamps = []; this.near = null; this.room = null; this.in_ = 0; this.first = true; this.amb = new THREE.Vector3(); this.v = new THREE.Vector3(); }
  add(b) { this.list.push(b); this.s.scene.add(b.root); for (const g of b.glass) this.s.late.add(g); return b; }
  update(cam, dt) {
    const c = G.uCam.value; let best = null, bd = 1e9;
    for (const b of this.list) { const d = Math.max(0, c.distanceTo(b.centre) - b.rad); b.d = d; if (d < bd) { bd = d; best = b; } b.step(dt, d < 60); const open = b.opt.open, near = d < (open ? 160 : 34), sm = d < 24; for (const m of b.inside) m.visible = near; for (const m of b.small) m.visible = sm; for (const n in b.parts) { const p = b.parts[n]; p.g.visible = p.gone ? false : /door|slide|roll|weak|fall/.test(p.kind) && !p.small ? true : sm; }
      b.far.value.set(near ? 0 : 1, b.lamps.some(l => l.on) ? 1 : 0); for (const g of b.glass) { g.visible = d < 420; g.matrix.copy(g.onNode.matrixWorld); g.matrixWorldNeedsUpdate = true; } }
    this.near = best; let n = 0; const U = G.uCuts.value; for (const b of this.list) if (b.d < 60 && b.meta.cuts) for (const r of b.meta.cuts) if (n < 12) { const q = this.v.set((r[0] + r[2]) / 2, 0, (r[1] + r[3]) / 2).applyMatrix4(b.root.matrixWorld); U[n * 2].set(q.x, q.z, Math.cos(b.ry), Math.sin(b.ry)); U[n * 2 + 1].set((r[2] - r[0]) / 2, (r[3] - r[1]) / 2, 0, 0); n++; } G.uCutN.value = n;
    const V = best && best.vol && bd < 40 ? best.vol : null; if (V) { const o = best.root.position, cs = Math.cos(best.ry), sn = Math.sin(best.ry); G.uVol.value = V.t; G.uVolM.value = V.m; G.uVolA.value.set(o.x, o.y, o.z, best.opt.open ? .03 : .0024); G.uVolB.value.set(V.o[0], V.o[1], V.o[2], cs); G.uVolC.value.set(1 / V.s[0], 1 / V.s[1], 1 / V.s[2], sn); } else G.uVolA.value.w = 0;
    this.room = best ? best.roomAt(c) : null; this.light(best, dt); 
  }
  light(best, dt) {
    const c = G.uCam.value, L = []; for (const b of this.list) if (b.d < 60) for (const l of b.lamps) if (l.now > .01) L.push([l, l.pos.distanceTo(c) - l.r * .7]); for (const l of this.extra) if (l.now > .003) L.push([l, l.first ? -99 : l.pos.distanceTo(c) - l.r]);
    L.sort((a, b) => a[1] - b[1]); const U = G.uLamps.value, n = Math.min(LAMPS, L.length); const amb = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const l = L[i][0], k = i * LAMP_VECS, w = l.w * l.now * (l.fl ?? 1) * .16; U[k].set(l.pos.x, l.pos.y, l.pos.z, l.r); U[k + 1].set(l.c[0] * w, l.c[1] * w, l.c[2] * w, l.near || 0); if (l.dir) U[k + 2].set(l.dir.x, l.dir.y, l.dir.z, l.cone); else U[k + 2].set(0, -1, 0, -2);
      const r = l.b && l.room ? l.b.rooms.find(r => r.n === l.room) : null; if (r) { const cs = Math.cos(l.b.ry), sn = Math.sin(l.b.ry), e = .12; U[k + 3].set(r.a[0] - l.p[0] - e, r.a[1] - l.p[1] - e, r.a[2] - l.p[2] - e, cs); U[k + 4].set(r.b[0] - l.p[0] + e, r.b[1] - l.p[1] + e, r.b[2] - l.p[2] + e, sn); } else { U[k + 3].set(-999, -999, -999, 1); U[k + 4].set(999, 999, 999, 0); }
      if (l.b === best && r && this.room) { const S = 2 * ((r.b[0] - r.a[0]) * (r.b[2] - r.a[2]) + (r.b[1] - r.a[1]) * (r.b[0] - r.a[0] + r.b[2] - r.a[2])), g = (r === this.room ? 1 : .15) * w * 4 * Math.PI * .5 / (1 - .5) / S / Math.PI; for (let j = 0; j < 3; j++) amb[j] += l.c[j] * g; }
    }
    // sunlight that comes in at the windows and bounces round the room
    const R = this.room; if (R && R.sun) { const d = this.v.copy(G.uSunDir.value), cs = Math.cos(best.ry), sn = Math.sin(best.ry), x = d.x * cs - d.z * sn, z = d.x * sn + d.z * cs, az = ((Math.atan2(x, -z) / (2 * Math.PI) + 1) % 1) * 16, el = Math.asin(d.y) / deg, e = Math.max(0, Math.min(2, el < 22 ? (el - 8) / 14 : 1 + (el - 22) / 16)), a0 = Math.floor(az) % 16, a1 = (a0 + 1) % 16, f = az - Math.floor(az), e0 = Math.min(1, Math.floor(e)), g = e - e0, T = (i, j) => R.sun[i * 16 + j] / 999; const v = ((T(e0, a0) * (1 - f) + T(e0, a1) * f) * (1 - g) + (T(e0 + 1, a0) * (1 - f) + T(e0 + 1, a1) * f) * g) * .25 * .75 / Math.PI; amb[0] += G.uSunCol.value.r * v; amb[1] += G.uSunCol.value.g * v * .92; amb[2] += G.uSunCol.value.b * v * .80; }
    this.in_ += ((R ? R.open ? .7 : 1 : 0) - this.in_) * (this.first ? 1 : Math.min(1, dt * 3)); if (this.first) this.amb.set(...amb); this.first = false; this.s.indoor = this.in_;
    G.uLampN.value = n; const k = Math.min(1, dt * 8); this.amb.lerp(this.v.set(...amb), k); G.uVolD.value.set(1 + 1.6 * this.in_, this.amb.x, this.amb.y, this.amb.z);
  }
}
