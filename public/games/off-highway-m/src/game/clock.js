// The hour, the day, the weather and the cold. Also the rain itself, and lightning.
import * as THREE from '../../vendor/three.js';
import { G, LAMP_VECS, LAMPS } from '../engine/globals.js';
import { GLSL_GLOBALS, GLSL_AIR } from '../engine/chunks.js';
import { LATE, GLSL_LATE } from '../engine/late.js';
import { Building } from '../world/build.js';
import { PUFF, DROP } from './fx.js';

const cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, V = THREE.Vector3, v = new V();
export const rand = s => { let h = Math.imul(s | 0, 374761393) + 668265263 | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
// what each kind of weather is made of
const KIND = {
  clear: { cover: .16, storm: 0, rain: 0, wind: .22, haze: .9 }, fair: { cover: .42, storm: 0, rain: 0, wind: .36, haze: 1 }, windy: { cover: .50, storm: 0, rain: 0, wind: .85, haze: .8 }, grey: { cover: .88, storm: .15, rain: 0, wind: .40, haze: 1.3 },
  drizzle: { cover: .94, storm: .2, rain: .28, wind: .30, haze: 1.6 }, rain: { cover: .98, storm: .4, rain: .62, wind: .5, haze: 1.4 }, storm: { cover: 1, storm: 1, rain: 1, wind: .98, haze: 1.2 },
};
// the first days are written down, later ones are drawn from the day's number: [from hour, kind] and how thick the morning fog is, how cold the night
const DAYS = { 1: { s: [[0, 'clear'], [11, 'fair'], [17, 'clear']], fog: .55, cold: .2 }, 2: { s: [[0, 'clear'], [9, 'fair'], [14, 'grey'], [16.5, 'rain'], [21, 'drizzle'], [23, 'fair']], fog: .3, cold: .3 }, 3: { s: [[0, 'fair'], [10, 'windy'], [18.5, 'grey'], [20, 'storm'], [25, 'rain']], fog: .1, cold: .1 }, 4: { s: [[0, 'rain'], [5, 'grey'], [9, 'fair'], [15, 'clear']], fog: 1, cold: 1 } };
export class Clock {
  constructor(g) { this.g = g; this.hour = 7.1; this.day = 1; this.speed = 1; this.temp = 9; this.wx = { ...KIND.clear, fog: .5, frost: 0, wet: 0, puddle: 0 }; this.bolt = 5; this.fl = 0; this.fade = 0; this.kind = 'clear'; this.make(); this.set(1); }
  plan(d) { if (DAYS[d]) return DAYS[d]; const r = k => rand(d * 131 + k), k = r(1); const s = k < .34 ? [[0, 'clear'], [10 + r(2) * 3, 'fair'], [17, 'clear']] : k < .52 ? [[0, 'fair'], [9, 'windy'], [18, 'fair']] : k < .68 ? [[0, 'grey'], [8 + r(3) * 5, 'drizzle'], [16 + r(4) * 3, 'grey'], [20, 'fair']] : k < .86 ? [[0, 'fair'], [11 + r(3) * 3, 'grey'], [14 + r(4) * 3, 'rain'], [19 + r(5) * 3, 'fair']] : [[0, 'fair'], [13, 'grey'], [16 + r(3) * 4, 'storm'], [21 + r(4) * 2, 'rain'], [25, 'grey']]; return { s, fog: r(6) < .45 ? .35 + r(7) * .65 : .08, cold: r(8) }; }
  aim(h = this.hour, d = this.day) { const p = this.plan(d); let k = p.s[0][1]; for (const [a, n] of p.s) if (h >= a) k = n; return [KIND[k], k, p]; }
  get night() { return this.hour < 5.9 || this.hour > 18.75; }
  get dark() { return this.hour < 5.3 || this.hour > 19.3; }
  text() { const h = Math.floor(this.hour), m = Math.floor(this.hour % 1 * 60 / 5) * 5; return `${(h + 11) % 12 + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; }
  date() { const d = 8 + this.day; return d <= 31 ? 'October ' + d : 'November ' + (d - 31); }
  // jump straight to the weather of the hour
  set(k = 1) { const [t, n, p] = this.aim(), W = this.wx; for (const a in t) W[a] = lerp(W[a], t[a], k); this.kind = n; const cold = 7.5 + 7 * Math.sin((this.hour - 9.5) / 24 * Math.PI * 2) - (this.hour < 9 ? 5.5 * p.cold : 5 * this.plan(this.day + 1).cold * (this.hour > 19 ? (this.hour - 19) / 5 : 0)) - W.cover * 1.2; this.temp = lerp(this.temp, cold, k); W.fog = lerp(W.fog, this.hour < 11 ? p.fog : this.hour > 20 ? this.plan(this.day + 1).fog * .8 : .12, k); W.frost = lerp(W.frost, cl((1.2 - this.temp) / 2.5, 0, 1), k); }
  skip(h) { // to an hour that may be tomorrow
    const was = this.day; while (h >= 24) { h -= 24; this.day++; } if (h < this.hour && this.day === was) this.day++; this.hour = h; const W = this.wx; W.wet = this.aim()[0].rain ? .8 : W.wet * .3; W.puddle = W.wet * .7; this.set(1); this.g.stage.sky.ready = 0; if (this.day !== was) this.g.tell('newday', this.day); this.push(); }
  push() { const S = this.g.stage; S.hour = this.hour; S.day = this.day; Object.assign(S.wx, this.wx); S.moonPhase = (.38 + this.day * .034) % 1; Building.hour = this.hour % 12; }
  frame(dt) {
    const g = this.g; if (g.paused && !g.sim) { this.push(); return; } const rate = this.hour >= 6 && this.hour < 18 ? 1 / 140 : 1 / 60; const h0 = this.hour; if (!this.hold) this.hour += dt * rate * this.speed; if (this.hour >= 24) { this.hour -= 24; this.day++; g.tell('newday', this.day); } if (Math.floor(h0) !== Math.floor(this.hour)) g.tell('hour', Math.floor(this.hour));
    this.set(1 - Math.exp(-dt * .035 * Math.max(1, this.speed))); const W = this.wx, up = Math.max(0, g.stage.sunUp.y); W.wet = cl(W.wet + dt * (W.rain * .022 - (.0016 + .006 * up * (1 - W.cover * .7)) * (W.rain < .05 ? 1 : 0)), 0, 1); W.puddle = cl(W.puddle + dt * (W.rain > .3 ? .008 * W.rain : -.0022), 0, 1);
    this.light(dt); this.push(); this.rain(dt); this.breath(dt);
  }
  light(dt) { const g = this.g, W = this.wx, S = g.stage; if (W.storm > .75 && W.rain > .6) { this.bolt -= dt; if (this.bolt < 0) { this.bolt = 5 + Math.random() * 17; const d = 250 + Math.random() * 2600; this.fl = 1.1; this.flk = Math.random() * 9; { const q = Math.random() * 6.283, e = .22 + Math.random() * .5; S.bolt.set(Math.cos(q) * Math.cos(e), Math.sin(e), Math.sin(q) * Math.cos(e)); } this.flA = cl(1.5 - d / 2400, .35, 1.3); setTimeout(() => g.sound?.ui('thunder', cl(1.25 - d / 2600, .25, 1)), Math.min(7000, d * 2.9)); g.tell('lightning', d); } } this.fl = Math.max(0, this.fl - dt * 1.7); S.flash = this.fl > 0 ? this.fl * this.flA * (.35 + .65 * Math.abs(Math.sin(this.fl * 21 + this.flk))) : 0; }
  breath(dt) { const g = this.g, P = g.player; if (this.temp > 5.5 || g.stage.indoor > .6 || P.swim) return; this.bt = (this.bt ?? 1) - dt * (P.running ? 2.2 : 1); if (this.bt > 0) return; this.bt = 2.7; const d = P.dir, e = P.eye, k = cl((6 - this.temp) / 6, .3, 1); for (let i = 0; i < 3; i++) g.fx.add(PUFF, e.x + d.x * .22, e.y - .09, e.z + d.z * .22, { v: [d.x * .5 + Math.random() * .1, .12, d.z * .5], s: .03, g: .22, a: .10 * k, life: .9 + Math.random() * .5, c: [.8, .82, .85], f: 1 }); }
  // ---- rain: streaks in a box that goes with the camera, stopped by roofs
  make() {
    const N = this.N = { low: 900, medium: 1700, high: 2600, ultra: 4200 }[this.g.q.name] || 1700, geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); const o = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) o[i] = Math.random(); geo.setAttribute('iO', new THREE.InstancedBufferAttribute(o, 4)); geo.instanceCount = 0;
    const m = this.mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { ...LATE, uFall: { value: new THREE.Vector4() }, uK: { value: 0 } }, vertexShader: /* glsl */`
attribute vec4 iO; varying vec2 vQ; varying float vZ, vA; varying vec3 vC, vRel; uniform highp sampler3D uVolM; uniform vec4 uFall; uniform float uK; uniform int uLampN; uniform vec4 uLamps[ ${LAMPS * LAMP_VECS} ]; ${GLSL_GLOBALS}
void main(){ vec3 B=vec3(26.,15.,26.); vec3 dirn=normalize(vec3(uFall.x,-9.,uFall.z)); vec3 p=iO.xyz*B+vec3(uFall.x,-9.,uFall.z)*uFall.w*(.85+.3*iO.w); vec3 c=cameraPosition+vec3(0.,2.,0.); p=mod(p-c,B)-B*.5+c; float L=.30+.30*iO.w; vec3 w=p-dirn*L*position.y; vec3 r=w-cameraPosition; vec3 s=normalize(cross(dirn,r)); float d=length(r); w+=s*position.x*max(.0011,d*.00055); vQ=position.xy; vRel=w-cameraPosition; vec4 mv=viewMatrix*vec4(w,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv;
 float in_=0.; if(uVolA.w>0.){ vec3 q=p-uVolA.xyz; q=vec3(uVolB.w*q.x-uVolC.w*q.z,q.y,uVolC.w*q.x+uVolB.w*q.z); vec3 e=(q-uVolB.xyz)*uVolC.xyz; if(all(greaterThan(e,vec3(0.)))&&all(lessThan(e.xz,vec2(1.)))) in_=e.y>1.?0.:max(texture(uVolM,e).r,texture(uVolM,e+vec3(0.,.12,0.)).r); }
 vA=(1.-smoothstep(.2,.5,in_))*smoothstep(.25,1.4,d)*smoothstep(13.,7.,d)*uK; vC=uAmbAvg*.34+uSunCol*.03; for(int i=0;i<uLampN;i++){ int k=i*${LAMP_VECS}; vec4 a=uLamps[k]; vec3 D=a.xyz-p; float q2=dot(D,D); if(q2<a.w*a.w){ vec4 sp=uLamps[k+2]; float e=q2/(a.w*a.w); e=clamp(1.-e*e,0.,1.); float t=e*e/(q2+.4); if(sp.w>-1.5) t*=coneAt(dot(-normalize(D),sp.xyz),sp.w); vC+=uLamps[k+1].rgb*t*.5; } } if(vA<.004) gl_Position=vec4(2.,2.,2.,0.); }`, fragmentShader: /* glsl */`
varying vec2 vQ; varying float vZ, vA; varying vec3 vC, vRel; ${GLSL_GLOBALS} ${GLSL_AIR} ${GLSL_LATE}
void main(){ float sz=sceneZ(gl_FragCoord.xy*uResL.xy); if(vZ>sz) discard; float a=vA*(1.-vQ.x*vQ.x)*smoothstep(0.,.25,vQ.y)*smoothstep(1.,.7,vQ.y)*.42; vec3 tr,ad; airBetween(vRel,tr,ad); gl_FragColor=vec4((vC*tr+ad)*a,a*.75); }` });
    for (const k in G) m.uniforms[k] = G[k]; this.geo = geo; const M = this.mesh = new THREE.Mesh(geo, m); M.frustumCulled = false; M.renderOrder = 9; this.g.stage.late.add(M); this.ft = 0;
  }
  rain(dt) {
    const W = this.wx, k = cl(W.rain * 1.25 - .04, 0, 1), w = G.uWind.value; this.mesh.visible = k > .01; if (k <= .01) return; this.geo.instanceCount = Math.round(this.N * (.25 + .75 * k)); this.mat.uniforms.uK.value = .45 + .55 * k; this.ft += dt; const F = this.mat.uniforms.uFall.value; F.set(w.x * W.wind * 4.5, 0, w.y * W.wind * 4.5, this.ft); if (this.ft > 4000) this.ft = 0;
    // drops bouncing off the ground close by
    const g = this.g, c = g.stage.cam.position; if (g.stage.indoor < .5) { this.sp = (this.sp || 0) + dt * 70 * k; while (this.sp > 1) { this.sp--; const a = Math.random() * 6.28, r = 1 + Math.sqrt(Math.random()) * 9, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, lv = g.world.land.water(x, z), y = lv ?? g.world.land.y(x, z); if (Math.abs(y - c.y) < 5) g.fx.add(DROP, x, y + .02, z, { v: [Math.random() * .6 - .3, .9 + Math.random() * .7, Math.random() * .6 - .3], s: .012, life: .22, d: 0, a: .5, up: -9 }); } }
  }
  save() { return { h: +this.hour.toFixed(3), d: this.day, w: this.wx }; }
  load(o) { this.hour = o.h; this.day = o.d; Object.assign(this.wx, o.w); this.set(0); this.push(); }
}
