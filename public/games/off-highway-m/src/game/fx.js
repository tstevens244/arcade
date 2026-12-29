// Dust, smoke, splashes, leaves, sparks, tyre tracks, footprints and bullet marks. All of it is drawn after the solid world.
import * as THREE from '../../vendor/three.js';
import { G, LAMP_VECS, LAMPS } from '../engine/globals.js';
import { GLSL_GLOBALS, GLSL_AIR } from '../engine/chunks.js';
import { LATE, GLSL_LATE } from '../engine/late.js';

export const PUFF = 0, SPARK = 1, LEAF = 2, CHUNK = 3, DROP = 4, FEATHER = 5, FLASH = 6, GLOW = 7, STREAK = 8;
const V = THREE.Vector3, v = new V(), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const N = 900, D = 2400;
const LIT = /* glsl */`
uniform int uLampN; uniform vec4 uLamps[ ${LAMPS * LAMP_VECS} ];
vec3 lampSum(vec3 p){ vec3 c=vec3(0.); for(int i=0;i<uLampN;i++){ int k=i*${LAMP_VECS}; vec4 a=uLamps[k]; vec3 L=a.xyz-p; float d2=dot(L,L); if(d2<a.w*a.w){ vec4 s=uLamps[k+2]; float e=d2/(a.w*a.w); e=clamp(1.-e*e,0.,1.); float t=e*e/(d2+.25); if(s.w>-1.5) t*=coneAt(dot(-normalize(L),s.xyz),s.w); c+=uLamps[k+1].rgb*t; } } return c; }
float cloudAt(vec3 wp){ vec2 o=uSunDir.xz/max(uSunDir.y,.12)*(400.-wp.y); return textureLod(uCloudTex,(wp.xz+o)*uCloudMap.xy+uCloudMap.zw,0.).r; }
float woodAt(vec3 wp){ return textureLod(uShadeTex,wp.xz*uLand.xy+uLand.zw,0.).r; }`;
const BLEND = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
export class Fx {
  constructor(g) {
    this.g = g; this.p = []; this.flashes = []; const geo = this.geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, s] of [['iP', 4], ['iC', 4], ['iS', 4], ['iV', 3]]) { const a = this[n] = new THREE.InstancedBufferAttribute(new Float32Array(N * s), s); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); } geo.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ ...BLEND, side: THREE.DoubleSide, uniforms: { ...LATE }, vertexShader: /* glsl */`
attribute vec4 iP, iC, iS; attribute vec3 iV; uniform float uIn; varying vec2 vQ; varying vec4 vC; varying vec3 vRel; flat varying vec2 vK; varying float vZ; varying vec3 vLit, vSun; ${GLSL_GLOBALS} ${LIT}
void main(){ vec3 c=iP.xyz; float s=iP.w; vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); float r=iS.x,co=cos(r),si=sin(r); vec2 q=position.xy; vQ=q; vec3 w;
 if(iS.y>.5&&iS.y<1.5||iS.y>7.5||iS.y>3.5&&iS.y<4.5){ vec3 d=iV; float l=length(d); d=l>1e-3?d/l:vec3(0.,1.,0.); vec3 e=normalize(cross(d,cameraPosition-c)); w=c+e*q.x*s+d*q.y*(s+l*(iS.y>7.5?1.:.012)); }
 else { q=vec2(co*q.x-si*q.y,si*q.x+co*q.y); if(iS.y>1.5&&iS.y<5.5){ float f=cos(r*1.7+iC.w*9.); q.x*=.25+.75*abs(f); } w=c+(X*q.x+Y*q.y)*s; }
 vK=iS.yz; vC=iC; vRel=w-cameraPosition; vec4 mv=viewMatrix*vec4(w,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; float wd=woodAt(c),in_=uIn*(1.-smoothstep(9.,16.,length(vRel))); vLit=uAmbAvg*mix(.30,.12,wd)*(1.-.88*in_)+lampSum(c)*.28; vSun=uSunCol*cloudAt(c)*(1.-.85*wd)*(1.-.96*in_); }`, fragmentShader: /* glsl */`
varying vec2 vQ; varying vec4 vC; varying vec3 vRel; flat varying vec2 vK; varying float vZ; varying vec3 vLit, vSun; ${GLSL_GLOBALS} ${GLSL_AIR} ${GLSL_LATE}
void main(){ float sz=sceneZ(gl_FragCoord.xy*uResL.xy), k=vK.x, a=vK.y, r=length(vQ); vec3 c; float add=0.;
 if(k<.5){ vec2 q=vQ*1.4+vC.w*37.; float n=vnoise(q*1.1)*.55+vnoise(q*2.6+9.)*.30+vnoise(q*6.1+3.)*.15; a*=smoothstep(1.,.12,r+(n-.42)*.95)*clamp((sz-vZ)*1.6+.02,0.,1.)*clamp((vZ-.25)*1.5,0.,1.); if(a<.003) discard; float w=.55+.45*dot(normalize(vec3(vQ,.8)),normalize(mat3(viewMatrix)*uSunDir)); c=vC.rgb*(vLit*(.8+.4*n)+vSun*(.10+.22*w)*(.7+.6*n)); }
 else { if(vZ>sz+.03) discard;
  if(k<1.5){ a*=smoothstep(1.,.3,abs(vQ.x))*smoothstep(1.,.6,abs(vQ.y)); c=vC.rgb*3.; add=1.; }
  else if(k<2.5){ float e=abs(vQ.x)-.62*sqrt(max(0.,1.-vQ.y*vQ.y))*(.7+.3*sin(vQ.y*7.)); if(e>0.) discard; c=vC.rgb*(vLit*1.2+vSun*.34)*(.8+.4*step(.06,abs(vQ.x))); }
  else if(k<3.5){ if(abs(vQ.x)+abs(vQ.y)*.8>1.) discard; c=vC.rgb*(vLit+vSun*.30)*(.75+.5*step(0.,vQ.x+vQ.y)); }
  else if(k<4.5){ a*=smoothstep(1.,.2,r); c=(vLit*1.4+vSun*.25)*.9; }
  else if(k<5.5){ float e=abs(vQ.x)-.34*sqrt(max(0.,1.-vQ.y*vQ.y)); if(e>0.) discard; c=vC.rgb*(vLit*1.2+vSun*.34)*(.7+.3*step(.03,abs(vQ.x))); }
  else if(k<6.5){ float t=atan(vQ.y,vQ.x),f=.45+.55*pow(abs(sin(t*2.5+vC.w*20.)),2.); a*=smoothstep(f,f*.15,r); c=vC.rgb*mix(5.,16.,smoothstep(.4,0.,r)); add=1.; }
  else if(k<7.5){ a*=pow(max(0.,1.-r),2.4)*clamp((sz-vZ)*1.2+.1,0.,1.); c=vC.rgb; add=1.; }
  else { a*=smoothstep(1.,.2,abs(vQ.x))*smoothstep(-1.,-.2,vQ.y)*.8; c=vC.rgb; add=1.; } }
 vec3 tr,ad; airBetween(vRel,tr,ad); gl_FragColor=vec4((c*tr+(add>.5?vec3(0.):ad))*a,add>.5?0.:a); }` });
    m.uniforms.uIn = this.uIn = { value: 0 }; for (const k in G) m.uniforms[k] = G[k]; const M = this.mesh = new THREE.Mesh(geo, m); M.frustumCulled = false; M.renderOrder = 8; g.stage.late.add(M); this.tracks();
  }
  // o: v velocity, s size, g growth per second, a strength, life, c colour, d drag, up lift, k kind, w spin, f gravity
  add(k, x, y, z, o) { if (this.p.length >= N) this.p.splice(0, 40); const q = { k, x, y, z, vx: o.v ? o.v[0] : 0, vy: o.v ? o.v[1] : 0, vz: o.v ? o.v[2] : 0, s: o.s ?? .1, g: o.g ?? 0, a: o.a ?? 1, t: 0, life: o.life ?? 1, r: o.c ? o.c[0] : .5, gg: o.c ? o.c[1] : .5, b: o.c ? o.c[2] : .5, d: o.d ?? 1, f: o.f ?? (k === PUFF || k >= FLASH ? 0 : 9.8), up: o.up ?? 0, rot: o.rot ?? rnd(6.28), w: o.w ?? rnd(-1, 1) * (k === PUFF ? .4 : 8), seed: Math.random(), fade: o.fade ?? .15, floor: null, wind: o.wind ?? (k === PUFF ? 1 : .3) }; this.p.push(q); return q; }
  near(x, y, z, d) { return this.g.stage.cam.position.distanceToSquared(v.set(x, y, z)) < d * d; }
  // ---- everyday bursts
  dust(x, y, z, k = 1, c = DUST.gravel, vx = 0, vz = 0) { if (!this.near(x, y, z, 160) || this.g.stage.wx.wet > .5) return; this.add(PUFF, x + rnd(-.1, .1), y + .1, z + rnd(-.1, .1), { v: [vx + rnd(-.5, .5), rnd(.3, .9), vz + rnd(-.5, .5)], s: rnd(.18, .34), g: rnd(.7, 1.3), a: Math.min(.55, .30 * k), life: rnd(1.4, 3), c, d: 1.4, up: .12 }); }
  smoke(x, y, z, o = {}) { this.add(PUFF, x, y, z, { v: o.dir || [rnd(-.12, .12), o.v ?? .8, rnd(-.12, .12)], s: o.s ?? .10, g: o.g ?? .5, a: o.a ?? .35, life: o.life ?? 2.2, c: o.c || [.16, .16, .17], d: .6, up: o.up ?? .25 }); }
  clods(x, y, z, n, c, sp = 2, s = .02) { for (let i = 0; i < n; i++) this.add(CHUNK, x, y + .04, z, { v: [rnd(-sp, sp), rnd(sp * .6, sp * 1.7), rnd(-sp, sp)], s: rnd(s * .5, s * 1.4), c, life: rnd(.7, 1.4), d: .3 }); }
  leaves(x, y, z, n, c = null, r = .4, up = 2) { for (let i = 0; i < n; i++) { const t = LEAFC[Math.floor(rnd(LEAFC.length))]; this.add(LEAF, x + rnd(-r, r), y + rnd(0, r), z + rnd(-r, r), { v: [rnd(-1, 1) * up * .6, rnd(.2, 1) * up, rnd(-1, 1) * up * .6], s: rnd(.018, .040), c: c || t, life: rnd(1.4, 3), d: 2.6, f: 3.2, wind: 1 }); } }
  feathers(x, y, z, n, c) { for (let i = 0; i < n; i++) this.add(FEATHER, x, y, z, { v: [rnd(-1.6, 1.6), rnd(.4, 2), rnd(-1.6, 1.6)], s: rnd(.03, .07), c, life: rnd(2, 4), d: 3, f: 1.6, wind: .8 }); }
  splash(x, y, z, k = 1) { const n = Math.min(26, 6 + k * 9); for (let i = 0; i < n; i++) { const a = rnd(6.28), s = rnd(.4, 1.6) * Math.sqrt(k); this.add(DROP, x, y, z, { v: [Math.cos(a) * s, rnd(1, 3) * Math.sqrt(k), Math.sin(a) * s], s: rnd(.008, .020) * (1 + k * .3), life: rnd(.4, .9), d: .2, a: .8 }); } for (let i = 0; i < 2 + k * 2; i++) this.add(PUFF, x, y + .05, z, { v: [rnd(-.6, .6) * k, rnd(.5, 1.3) * k, rnd(-.6, .6) * k], s: .12 * k, g: .8 * k, a: .22, life: rnd(.5, 1), c: [.75, .8, .85], d: 2 }); this.g.world.water?.ring?.(x, z, .12 + .16 * k); }
  sparks(x, y, z, n, nx = 0, ny = 1, nz = 0) { for (let i = 0; i < n; i++) this.add(SPARK, x, y, z, { v: [nx * 3 + rnd(-3, 3), ny * 3 + rnd(-1, 4), nz * 3 + rnd(-3, 3)], s: .005, c: [1, .62, .22], life: rnd(.15, .5), d: .5 }); }
  // a shot going off
  muzzle(p, d, k = 1) { for (let i = 0; i < 2; i++) this.add(FLASH, p.x + d.x * .06 * i, p.y + d.y * .06 * i, p.z + d.z * .06 * i, { s: (.10 + .06 * i) * k, c: [1, .72, .36], life: .05, a: 1, fade: 0, w: 0 }); for (let i = 0; i < 5; i++) this.add(PUFF, p.x, p.y, p.z, { v: [d.x * rnd(1, 5) + rnd(-.3, .3), d.y * rnd(1, 5) + rnd(.1, .5), d.z * rnd(1, 5) + rnd(-.3, .3)], s: .05 * k, g: .55, a: .26, life: rnd(.7, 1.6), c: [.62, .62, .64], d: 3.6, up: .2 }); this.flash(p, [1, .72, .40], 700 * k, 14, .07); }
  flash(p, c, w, r, len) { const l = { pos: new V().copy(p), c, w, r, now: 1, first: 1, t: 0, len }; this.flashes.push(l); this.g.world.buildings.extra.push(l); return l; }
  impact(h, kind, sp = 1) {
    const p = h.p, n = h.n, W = MATS[kind] || MATS.dirt; if (kind === 'steel') this.sparks(p.x, p.y, p.z, 7, n.x, n.y, n.z); else this.clods(p.x + n.x * .03, p.y + n.y * .03, p.z + n.z * .03, 5 * sp, W, 1.6, .012);
    for (let i = 0; i < 3; i++) this.add(PUFF, p.x, p.y, p.z, { v: [n.x * rnd(.4, 1.6) + rnd(-.2, .2), n.y * rnd(.4, 1.6) + rnd(.1, .4), n.z * rnd(.4, 1.6) + rnd(-.2, .2)], s: .06, g: .6, a: .34, life: rnd(.5, 1.2), c: W, d: 3 }); if (kind !== 'leaf') this.mark(p, n, kind === 'dirt' ? .05 : .016, rnd(6.28), 1, .85);
  }
  // ---- marks on the ground: 0 tyre, 1 hole, 2 boot, 3 huge foot, 4 hoof, 5 scorch, 6 chalk x
  tracks() {
    const g = this.tg = new THREE.BufferGeometry(), I = new Uint32Array(D * 6); for (let i = 0; i < D; i++) I.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); this.tp = new THREE.BufferAttribute(new Float32Array(D * 12), 3); this.tq = new THREE.BufferAttribute(new Float32Array(D * 16), 4); g.setAttribute('position', this.tp); g.setAttribute('aQ', this.tq); g.setIndex(new THREE.BufferAttribute(I, 1)); this.ti = 0; this.ends = new Map(); g.setDrawRange(0, 0); this.tn = 0;
    const m = new THREE.ShaderMaterial({ ...BLEND, side: THREE.DoubleSide, uniforms: { ...LATE }, vertexShader: /* glsl */`
attribute vec4 aQ; varying vec4 vQ; varying float vZ, vF; void main(){ vQ=aQ; vec4 mv=viewMatrix*vec4(position,1.); vZ=-mv.z; vF=1.-smoothstep(45.,80.,vZ); gl_Position=projectionMatrix*mv; }`, fragmentShader: /* glsl */`
varying vec4 vQ; varying float vZ, vF; ${GLSL_GLOBALS} ${GLSL_LATE}
void main(){ if(vF<=0.) discard; float k=floor(vQ.w), a=fract(vQ.w), sz=sceneZ(gl_FragCoord.xy*uResL.xy); if(k<6.5?abs(vZ-sz)>.05+vZ*.012:vZ>sz+.004+vZ*.0006) discard; vec2 q=vQ.xy; float e;
 if(k>6.5){ vec3 lit=uAmbAvg*.30+uSunCol*.035; if(k<7.5){ float r=length(q), an=atan(q.y,q.x), s=vQ.z; e=0.; for(int i=0;i<11;i++){ float f=float(i), h=vnoise(vec2(f*7.3+s,s*3.1)), g=vnoise(vec2(f*3.7+s*2.,9.)), A=f*.5712+h*.55+(vnoise(vec2(r*3.,f*9.+s))-.5)*.20, d=mod(an-A+3.14159,6.28318)-3.14159; e=max(e,smoothstep(.015,.003,abs(d)*r)*step(r,.35+.75*g)*(1.-.5*r)); } float w=vnoise(vec2(an*2.2+3.2,s)); e=max(e,smoothstep(.016,.004,abs(r-.22-.10*w))*step(.42,vnoise(vec2(an*3.+9.,s*2.)))*.8); e=max(e,smoothstep(.016,.004,abs(r-.44-.16*w))*step(.56,vnoise(vec2(an*3.+31.,s*2.)))*.6); e=max(e,smoothstep(.17,.09,r+.05*w)*.75); float o=smoothstep(.085,.055,r+.02*w); e*=a*vF; o*=a*vF; if(e+o<.01) discard; gl_FragColor=vec4(lit*e*(1.-o),max(e*.8,o*.85)); return; }
 vec2 z=vQ.zz; vec2 m=(1.-abs(q))*vec2(1.); float t=q.x>-q.y?(q.x>q.y?q.y:q.x+7.):(q.x>q.y?q.x+13.:q.y+19.); float ed=min(m.x,m.y), J=.05+.36*pow(vnoise(vec2(t*4.5,vQ.z)),2.2)+.10*abs(fract(t*3.1+vQ.z)-.5); if(ed>J) discard; e=smoothstep(0.,.03,J-ed); float rim=smoothstep(.035,.0,J-ed); gl_FragColor=vec4(lit*(.10+.55*rim),.10+.5*rim)*vF; return; }
 if(k<.5){ float s=abs(q.x); float t=q.y*7.; float tr=smoothstep(.35,.5,abs(fract(t+s*1.4)-.5)*2.*(.8+.3*vnoise(vec2(q.y*3.,q.x*4.)))); e=smoothstep(1.,.78,s)*(.55+.45*tr)*(.6+.4*vnoise(vec2(q.x*2.,q.y*1.3))); }
 else if(k<1.5){ float r=length(q); e=smoothstep(1.,.55,r); }
 else if(k<2.5){ vec2 p=q; float sole=smoothstep(1.,.9,length(vec2(p.x/.62,(p.y-.38)/.60))),heel=smoothstep(1.,.86,length(vec2(p.x/.50,(p.y+.66)/.32))); e=max(sole,heel)*(.55+.45*step(.35,fract(p.y*7.))); }
 else if(k<3.5){ vec2 p=q; float s=smoothstep(1.,.88,length(vec2(p.x/(.52+.14*p.y),(p.y+.18)/.78))); for(int i=0;i<5;i++){ float f=float(i); s=max(s,smoothstep(1.,.7,length((p-vec2(-.44+f*.21,.72+.10*sin(f*.8+.4)))/vec2(.115,.14)))); } e=s; }
 else if(k<4.5){ vec2 p=vec2(abs(q.x),q.y); e=smoothstep(1.,.8,length(vec2((p.x-.34)/.30,p.y/.92))); }
 else if(k<5.5){ e=smoothstep(1.,.1,length(q)+(vnoise(q*4.)-.5)*.5); }
 else { e=max(smoothstep(.16,.08,abs(q.x-q.y)),smoothstep(.16,.08,abs(q.x+q.y)))*step(max(abs(q.x),abs(q.y)),.9); }
 a*=e*vF; if(a<.004) discard; gl_FragColor=vec4(vec3(0.),a); }` }); for (const k in G) m.uniforms[k] = G[k];
    const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 1; M.matrixAutoUpdate = false; this.g.stage.late.add(M);
  }
  _quad(a, b, c, d, qa, qb, qc, qd) { const i = this.ti; (this.ids ||= new Uint32Array(D))[i] = this.idn = (this.idn || 0) + 1; this.ti = (i + 1) % D; this.tn = Math.min(D, this.tn + 1); const P = this.tp.array, Q = this.tq.array; [a, b, c, d].forEach((p, j) => { P[i * 12 + j * 3] = p.x; P[i * 12 + j * 3 + 1] = p.y; P[i * 12 + j * 3 + 2] = p.z; }); [qa, qb, qc, qd].forEach((q, j) => Q.set(q, i * 16 + j * 4)); this.dirty = this.dirty ? [Math.min(this.dirty[0], i), Math.max(this.dirty[1], i)] : [i, i]; }
  // a wheel rolling on: id says which wheel, w half its width, a how deep (0..1)
  track(id, x, y, z, w, a) {
    let e = this.ends.get(id); if (a < .03) { if (e) this.ends.delete(id); return; } const p = new V(x, y + .012, z); if (!e) { this.ends.set(id, { p, u: 0, a, l: null }); return; } const dx = p.x - e.p.x, dz = p.z - e.p.z, L = Math.hypot(dx, dz); if (L < .30) return; if (L > 3) { this.ends.set(id, { p, u: 0, a, l: null }); return; }
    const nx = -dz / L * w, nz = dx / L * w, l = new V(p.x + nx, 0, p.z + nz), r = new V(p.x - nx, 0, p.z - nz), Y = this.g.world.land; const hy = q => { q.y = Math.abs(Y.y(q.x, q.z) - y) < .25 ? Y.y(q.x, q.z) + .012 : y + .012; }; hy(l); hy(r); if (!e.l) { e.l = new V(e.p.x + nx, e.p.y, e.p.z + nz); e.r = new V(e.p.x - nx, e.p.y, e.p.z - nz); } const u = e.u + L, A = Math.min(.95, a), B = Math.min(.95, e.a); this._quad(e.l, e.r, r, l, [-1, e.u, 0, B], [1, e.u, 0, B], [1, u, 0, A], [-1, u, 0, A]); this.ends.set(id, { p, u: u % 1000, a, l, r });
  }
  // what is left of a pane in its frame; C: its corners in order
  edge(C) { const s = Math.random() * 9; this._quad(C[0], C[1], C[2], C[3], [-1, -1, s, 8.95], [1, -1, s, 8.95], [1, 1, s, 8.95], [-1, 1, s, 8.95]); }
  // take a mark away again, if it is still there
  unmark(id) { const i = this.ids.indexOf(id); if (i < 0) return; this.tp.array.fill(0, i * 12, i * 12 + 12); this.dirty = this.dirty ? [Math.min(this.dirty[0], i), Math.max(this.dirty[1], i)] : [i, i]; }
  shard(x, y, z, vx, vy, vz, s) { this.add(CHUNK, x, y, z, { v: [vx, vy, vz], s, c: [.62, .70, .72], life: rnd(1.2, 2.6), d: .15 }); }
  mark(p, n, s, rot, kind, a, long = 1) { const N_ = v.copy(n), t = Math.abs(N_.y) > .9 ? new V(1, 0, 0) : new V(0, 1, 0), X = new V().crossVectors(t, N_).normalize(), Y = new V().crossVectors(N_, X), c = Math.cos(rot), d = Math.sin(rot), o = new V().copy(p).addScaledVector(N_, kind === 7 ? .001 : .008); const at = (x, y) => new V().copy(o).addScaledVector(X, (x * c - y * d) * s).addScaledVector(Y, (x * d + y * c) * s * long), w = kind + Math.min(.98, a), z = kind === 7 ? Math.random() * 9 : 0; this._quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), [-1, -1, z, w], [1, -1, z, w], [1, 1, z, w], [-1, 1, z, w]); return this.idn; }
  // yaw 0 looks north
  print(x, z, yaw, kind, s, a, y) { const L = this.g.world.land, h = y ?? L.y(x, z), e = .3, f = new V(-Math.sin(yaw), 0, -Math.cos(yaw)), r = new V(-f.z, 0, f.x), up = new V((L.y(x - e, z) - L.y(x + e, z)) / (2 * e), 1, (L.y(x, z - e) - L.y(x, z + e)) / (2 * e)).normalize(); const at = (a_, b) => { const q = new V(x, h, z).addScaledVector(r, a_ * s * .42).addScaledVector(f, b * s); q.y = (y ?? L.y(q.x, q.z)) + .012; return q; }, w = kind + Math.min(.98, a); this._quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), [-1, -1, 0, w], [1, -1, 0, w], [1, 1, 0, w], [-1, 1, 0, w]); }
  frame(dt) {
    if (this.g.paused) dt = 0; const in_ = this.uIn.value = this.g.stage.indoor || 0, L = this.g.world.land, W = G.uWind.value, ws = W.z * 3.4 * (1 - .88 * in_), P = this.p; let n = 0;
    for (let i = 0; i < P.length; i++) { const q = P[i]; q.t += dt; if (q.t >= q.life) continue; const e = Math.exp(-q.d * dt); q.vx = (q.vx - W.x * ws * q.wind) * e + W.x * ws * q.wind; q.vz = (q.vz - W.y * ws * q.wind) * e + W.y * ws * q.wind; q.vy = q.vy * e + (q.up * 2 - q.f) * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.g * dt; q.rot += q.w * dt;
      if (q.f > 0) { if (q.floor === null) q.floor = this.g.phys.floor(q.x, q.y, q.z, .1, 12); if (q.y < q.floor + .01 && q.vy < 0) { q.y = q.floor + .01; if (q.k === DROP) continue; q.vx *= .3; q.vz *= .3; q.vy *= -.25; q.w *= .2; if (q.k === LEAF || q.k === FEATHER) q.vx = q.vz = q.vy = 0; } } P[n++] = q; } P.length = n;
    const c = this.g.stage.cam.position; for (const q of P) q.o = (q.x - c.x) ** 2 + (q.y - c.y) ** 2 + (q.z - c.z) ** 2; P.sort((a, b) => b.o - a.o); const A = this.iP.array, B = this.iC.array, C = this.iS.array, E = this.iV.array;
    for (let i = 0; i < n; i++) { const q = P[i], k = q.t / q.life, a = q.a * (q.fade ? Math.min(1, q.t / (q.life * q.fade)) : 1) * (q.k === PUFF ? (1 - k) * (1 - k * .4) : Math.min(1, (1 - k) * 4)); A[i * 4] = q.x; A[i * 4 + 1] = q.y; A[i * 4 + 2] = q.z; A[i * 4 + 3] = q.s; B[i * 4] = q.r; B[i * 4 + 1] = q.gg; B[i * 4 + 2] = q.b; B[i * 4 + 3] = q.seed; C[i * 4] = q.rot; C[i * 4 + 1] = q.k; C[i * 4 + 2] = a; E[i * 3] = q.vx; E[i * 3 + 1] = q.vy; E[i * 3 + 2] = q.vz; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const [b, s] of [[this.iP, 4], [this.iC, 4], [this.iS, 4], [this.iV, 3]]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * s); b.needsUpdate = true; }
    if (this.dirty) { const [a, b] = this.dirty; for (const [t, s] of [[this.tp, 12], [this.tq, 16]]) { t.clearUpdateRanges(); t.addUpdateRange(a * s, (b - a + 1) * s); t.needsUpdate = true; } this.dirty = null; this.tg.setDrawRange(0, this.tn * 6); }
    const F = this.flashes; for (let i = F.length - 1; i >= 0; i--) { const f = F[i]; f.t += dt || .001; f.now = Math.max(0, 1 - f.t / f.len); if (f.t >= f.len) { F.splice(i, 1); const X = this.g.world.buildings.extra, j = X.indexOf(f); if (j >= 0) X.splice(j, 1); } }
  }
}
export const DUST = { gravel: [.60, .54, .45], dirt: [.46, .36, .26], soil: [.36, .28, .20], grass: [.42, .40, .28], tall: [.46, .42, .29], leaves: [.36, .28, .18], mud: [.24, .18, .13], asphalt: [.4, .39, .37] };
const LEAFC = [[.52, .30, .10], [.60, .40, .12], [.42, .20, .09], [.36, .26, .13], [.58, .46, .20]];
const MATS = { dirt: [.32, .24, .17], wood: [.50, .38, .25], stone: [.55, .53, .50], steel: [.5, .5, .5], leaf: [.40, .32, .14], glass: [.75, .8, .82] };
