// Things used many times over (posts, bales, rocks, gates) and things that move about by themselves (tools, vehicles, props).
import * as THREE from '../../vendor/three.js';
import { parse, meshGeometry, glassGeometry, glassMaterial } from './build.js';
import { G } from '../engine/globals.js';
import { GLSL_GLOBALS, GLSL_AIR } from '../engine/chunks.js';
import { LATE, GLSL_LATE } from '../engine/late.js';

const deg = Math.PI / 180;
async function unzip(url) { const r = await fetch(url); if (!r.ok) throw new Error('Could not load ' + url); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
export class Models {
  constructor(kit) {
    this.kit = kit; this.list = {}; this.glow = { value: new Float32Array(24) }; this.off = { value: new Float32Array(24) }; const g = this.glow, o = this.off;
    this.mats = { out: kit.make({ def: ['OUTDOOR', 'NO_VOL'], glow: g }), outp: kit.make({ def: ['OUTDOOR', 'NO_VOL'], prop: 1, glow: g }), any: kit.make({ def: [], glow: o }), anyp: kit.make({ def: [], prop: 1, glow: o }) };
  }
  async load(url) {
    const { meta, buf, o } = parse(await unzip(url)), got = {};
    for (const e of meta.meshes) { const m = got[e.g] ||= { name: e.g, parts: [], box: new THREE.Box3(), ...(meta.nodes[e.g] || {}) }; m.parts.push({ g: meshGeometry(e, buf, o), c: new THREE.Vector3().fromArray(e.c), s: e.s, prop: e.kind === 'p' }); const P = m.parts.at(-1).g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < e.v; i++) m.box.expandByPoint(v.fromBufferAttribute(P, i).multiplyScalar(e.s).add(m.parts.at(-1).c)); }
    const by = {}; for (const g of meta.glass || []) (by[g[1]] ||= []).push(g); for (const n in by) if (got[n]) got[n].glass = glassGeometry(by[n]);
    for (const n in got) { const m = got[n]; m.size = m.box.getSize(new THREE.Vector3()).length(); this.list[n] = m; } this.meta ||= {}; this.meta[meta.name] = meta; return meta;
  }
  get(n) { const m = this.list[n]; if (!m) throw new Error('no model called ' + n); return m; }
  // window glass is drawn late, so its meshes live in the late scene and copy the place of what they belong to
  pane(n, on, late) { const q = this.get(n).glass; if (!q) return null; this.gm ||= glassMaterial({ value: new THREE.Vector2(0, 0) }); const g = new THREE.Mesh(q, this.gm); g.matrixAutoUpdate = false; g.renderOrder = 5; g.frustumCulled = false; g.onNode = on; late.add(g); return g; }
  // a single one, to carry, drive or throw
  clone(n, mats) { const g = new THREE.Group(); g.name = n; for (const p of this.get(n).parts) { const m = new THREE.Mesh(p.g, mats ? mats[p.prop ? 1 : 0] : p.prop ? this.mats.anyp : this.mats.any); m.position.copy(p.c); m.scale.setScalar(p.s); m.castShadow = m.receiveShadow = true; g.add(m); } return g; }
}

const CELL = 96;
export class Scatter {
  constructor(models, stage) { this.M = models; this.s = stage; this.group = new THREE.Group(); this.want = new Map(); this.solid = []; this.sets = []; stage.scene.add(this.group); this.v = new THREE.Vector3(); }
  // a matrix may lean and stretch, so fence rails can follow the ground
  add(name, x, y, z, ry = 0, sc = 1, o = {}) {
    const m = new THREE.Matrix4(); if (o.m) m.copy(o.m); else { m.makeRotationFromEuler(new THREE.Euler((o.rx || 0) * deg, ry * deg, (o.rz || 0) * deg, 'YXZ')); m.scale(this.v.set(sc * (o.sx || 1), sc * (o.sy || 1), sc)); m.setPosition(x, y, z); }
    const k = name + '|' + Math.floor(x / CELL) + '|' + Math.floor(z / CELL); let l = this.want.get(k); if (!l) this.want.set(k, l = []); l.push(m); if (o.solid) this.solid.push({ name, m, box: this.M.get(name).box, kind: o.solid }); return m;
  }
  build() {
    const q = this.s.q, K = { low: .55, medium: .8, high: 1, ultra: 1.35 }[q.name] || 1, t = new THREE.Matrix4(), d = new THREE.Matrix4(); 
    for (const [k, l] of this.want) {
      const name = k.split('|')[0], mo = this.M.get(name), far = Math.min(1400, Math.max(60, mo.size * 85)) * K, c = new THREE.Vector3(), b = new THREE.Box3(), set = { meshes: [], far, c, r: 0, name }; for (const m of l) b.expandByPoint(this.v.setFromMatrixPosition(m)); b.getCenter(c); for (const m of l) set.r = Math.max(set.r, c.distanceTo(this.v.setFromMatrixPosition(m)) + mo.size * Math.max(1, m.getMaxScaleOnAxis()));
      for (const p of mo.parts) { const im = new THREE.InstancedMesh(p.g, p.prop ? this.M.mats.outp : this.M.mats.out, l.length); t.makeScale(p.s, p.s, p.s).setPosition(p.c); l.forEach((m, i) => im.setMatrixAt(i, d.multiplyMatrices(m, t))); im.boundingSphere = new THREE.Sphere(c.clone(), set.r); im.castShadow = im.receiveShadow = true; im.matrixAutoUpdate = false; im.name = name; this.group.add(im); set.meshes.push(im); }
      this.sets.push(set);
    }
    this.want.clear();
  }
  update() { const e = G.uCam.value; for (const s of this.sets) { const v = e.distanceTo(s.c) - s.r < s.far; if (v !== s.v) { s.v = v; for (const m of s.meshes) m.visible = v; } } }
}

// Wires: fence strands and power lines. Drawn as thin blended ribbons so they stay smooth far away.
export class Wires {
  constructor(stage) {
    this.s = stage; this.cells = new Map(); this.sets = [];
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...LATE, uPx: { value: .001 } }, vertexShader: /* glsl */`
attribute vec3 aDir; attribute vec3 aW; varying vec3 vRel; varying float vA, vZ, vS; varying vec3 vC; uniform float uPx;
void main(){ vec3 r=position-cameraPosition; float d=length(r); vec3 s=normalize(cross(aDir,r)); float px=uPx*d; float w=max(aW.x,px*.75); vA=min(1.,aW.x/w); vS=aW.y; vC=aW.z<.5?vec3(.30,.29,.27):vec3(.035,.035,.04); vRel=r+s*w*aW.y; vec4 mv=viewMatrix*vec4(position+s*w*aW.y,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }`, fragmentShader: /* glsl */`
varying vec3 vRel; varying float vA, vZ, vS; varying vec3 vC; ${GLSL_GLOBALS} ${GLSL_AIR} ${GLSL_LATE}
void main(){ float sz=sceneZ(gl_FragCoord.xy*uResL.xy); if(vZ>sz+.02+vZ*.002) discard; float a=vA*(1.-.35*vS*vS); vec3 up=vec3(0.,1.,0.); float sl=.35+.65*max(uSunDir.y,.2); vec3 c=vC*(uAmbAvg*.30+uSunCol*.20*sl)*(1.-.35*vS*vS); vec3 tr,ad; airBetween(vRel,tr,ad); gl_FragColor=vec4((c*tr+ad)*a,a); }`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    for (const k in G) this.mat.uniforms[k] = G[k];
  }
  span(a, b, r = .0022, kind = 0, sag = 0) {
    const n = sag ? 10 : 1, k = kind + '|' + Math.floor(a[0] / 128) + '|' + Math.floor(a[2] / 128); let c = this.cells.get(k); if (!c) this.cells.set(k, c = { p: [], d: [], w: [], i: [], kind }); const s = c.p.length / 3;
    const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i <= n; i++) { const p = at(i / n), q = at(Math.min(1, i / n + .01)), o = at(Math.max(0, i / n - .01)), d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]]; for (const e of [-1, 1]) { c.p.push(...p); c.d.push(...d); c.w.push(r, e, kind); } if (i) { const j = s + i * 2; c.i.push(j - 2, j - 1, j, j, j - 1, j + 1); } }
  }
  build() { for (const c of this.cells.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.p, 3)); g.setAttribute('aDir', new THREE.Float32BufferAttribute(c.d, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(c.w, 3)); g.setIndex(c.i); g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.mat); m.renderOrder = 3; m.matrixAutoUpdate = false; this.s.late.add(m); this.sets.push({ m, far: (c.kind ? 900 : 130) * (this.s.q.name === 'low' ? .6 : 1) }); } this.cells.clear(); }
  update(cam) { const e = G.uCam.value; this.mat.uniforms.uPx.value = 2 * Math.tan(cam.fov * deg / 2) * LATE.uResL.value.y; for (const s of this.sets) s.m.visible = e.distanceTo(s.m.geometry.boundingSphere.center) - s.m.geometry.boundingSphere.radius < s.far; }
}
