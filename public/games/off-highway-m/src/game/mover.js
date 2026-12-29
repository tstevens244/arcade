// How a body moves from one moment to the next: gait, crouching, holding and aiming, riding, driving, climbing, swimming.
import * as THREE from '../../vendor/three.js';

const V = THREE.Vector3, Q = THREE.Quaternion, cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), sm = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), PI = Math.PI, wrap = a => { a = (a + PI) % (2 * PI); return (a < 0 ? a + 2 * PI : a) - PI; };
const v1 = new V(), v2 = new V(), v3 = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
const E0 = new THREE.Euler();
const frame = (f, n) => { const y = new V(...f).normalize(), z = new V(...n); z.addScaledVector(y, -z.dot(y)).normalize(); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V().crossVectors(y, z), y, z)); };
const look = (dir, roll = 0) => { const z = new V(...dir).normalize(), x = new V(0, 1, 0).cross(z).normalize(), y = new V().crossVectors(z, x); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).multiply(new Q().setFromAxisAngle(new V(0, 0, 1), roll)); };

// ---- how each kind of thing is held. Grips: palm position, way the fingers run, way the palm faces (all in the thing's own space, +z ahead, +x to the holder's left)
// carry: where it sits against the chest when not in use. first: where it sits before the eye. sight: height and distance of the eye when aiming
const LONG = { two: true, long: true, carry: { p: [-.20, -.31, .20], d: [.52, -.42, .74], roll: -.25 }, run: { p: [-.13, -.38, .22], d: [.55, .62, .50], roll: -.5 }, first: { p: [-.115, -.185, .30], d: [.10, .02, 1], roll: 0 } };
const TOOL = { carry: { p: [-.27, -.40, .13], d: [.10, .05, 1], roll: 0 }, first: { p: [-.20, -.30, .42], d: [.12, .10, 1], roll: 0 } };
export const HOLDS = {
  none: {},
  shotgun: { ...LONG, R: [[-.004, .012, -.006], [.10, -.25, 1], [1, .05, 0]], L: [[0, .012, .44], [-.75, .0, .65], [.15, 1, 0]], sight: [.0915, -.27], curl: [.55, 1.05, .7], curlL: [.75, .8, .7], len: .97, kick: 1.35, parts: ['shotgun_fore'], butt: 'shotgun_stock' },
  rifle22: { ...LONG, R: [[-.004, .008, -.004], [.10, -.25, 1], [1, .05, 0]], L: [[0, .012, .27], [-.75, .0, .65], [.15, 1, 0]], sight: [.0812, -.25], curl: [.55, 1.05, .7], curlL: [.75, .8, .7], len: .73, kick: .35, parts: ['rifle22_bolt'], butt: 'rifle22_stock' },
  lever: { ...LONG, R: [[-.004, .008, -.010], [.10, -.35, 1], [1, .05, 0]], L: [[0, .016, .33], [-.75, .0, .65], [.15, 1, 0]], sight: [.0885, -.26], curl: [.6, 1.1, .7], curlL: [.75, .8, .7], len: .75, kick: 1.0, parts: ['lever_loop', 'lever_hammer'], butt: 'lever_stock' },
  boltgun: { ...LONG, R: [[-.004, -.004, -.012], [.10, -.45, 1], [1, .05, 0]], L: [[0, .012, .32], [-.75, .0, .65], [.15, 1, 0]], sight: [.1130, -.13], curl: [.6, 1.1, .7], curlL: [.75, .8, .7], len: .83, kick: 1.25, scope: 5, parts: ['boltgun_bolt'], butt: 'boltgun_stock' },
  revolver: { two: true, R: [[-.006, -.012, -.012], [.10, -.10, 1], [1, .05, 0]], L: [[.012, -.022, .004], [-.35, -.10, .9], [-1, .1, .1]], carry: { p: [-.29, -.58, .04], d: [.02, -.94, .34], roll: 0, one: true }, first: { p: [-.105, -.165, .42], d: [.10, .06, 1], roll: 0 }, sight: [.098, -.46], curl: [.5, 1.25, .7], curlL: [1.0, 1.1, .8], len: .235, kick: 1.1, parts: ['revolver_cyl'] },
  bow: { bow: true, left: true, R: [[0, 0, -.13], [.3, .15, 1], [1, .1, 0]], L: [[0, 0, 0], [-.25, 0, 1], [-1, 0, -.1]], carry: { p: [.27, -.42, .16], d: [-.15, -.30, 1], roll: -.35 }, first: { p: [.10, -.22, .52], d: [-.05, .05, 1], roll: -.45 }, sight: [.05, -.62], curl: [.95, .95, .3], curlL: [1.0, 1.1, .8], len: .1, kick: .2 },
  shovel: { ...TOOL, two: true, tool: true, R: [[0, 0, -.08], [1, 0, .15], [0, -1, .1]], L: [[0, 0, .50], [-1, 0, .1], [0, 1, 0]], carry: { p: [-.24, -.34, .02], d: [.30, -.42, .86], roll: 0 }, first: { p: [-.17, -.22, .24], d: [.34, -.14, .9], roll: 0 }, curl: [1.2, 1.2, .7], curlL: [1.2, 1.2, .7] },
  axe: { ...TOOL, two: true, tool: true, R: [[0, 0, .10], [1, 0, .1], [0, -1, 0]], L: [[0, 0, -.18], [-1, 0, .1], [0, 1, 0]], carry: { p: [-.22, -.32, .10], d: [.42, .35, .84], roll: 0 }, first: { p: [-.17, -.26, .28], d: [.38, .50, .8], roll: 0 }, curl: [1.2, 1.2, .7], curlL: [1.2, 1.2, .7] },
  crowbar: { ...TOOL, tool: true, R: [[0, 0, 0], [1, 0, .1], [0, -1, 0]], first: { p: [-.20, -.24, .36], d: [.25, .55, .8], roll: 0 }, curl: [1.25, 1.3, .7] },
  hammer: { ...TOOL, tool: true, R: [[0, 0, -.06], [1, 0, .1], [0, -1, 0]], first: { p: [-.20, -.24, .36], d: [.18, .60, .8], roll: 0 }, curl: [1.25, 1.3, .7] },
  boltcutters: { ...TOOL, two: true, tool: true, R: [[-.056, 0, 0], [0, -1, .1], [1, 0, 0]], L: [[.056, 0, 0], [0, -1, .1], [-1, 0, 0]], carry: { p: [-.04, -.38, .22], d: [.1, -.25, 1], roll: 0 }, first: { p: [-.02, -.28, .30], d: [.05, .04, 1], roll: 0 }, curl: [1.2, 1.2, .7], curlL: [1.2, 1.2, .7] },
  detector: { ...TOOL, R: [[0, 0, .010], [.2, -.6, 1], [1, 0, 0]], carry: { p: [-.24, -.42, .20], d: [.05, .0, 1], roll: 0 }, first: { p: [-.20, -.42, .32], d: [.10, .02, 1], roll: 0 }, curl: [1.1, 1.2, .7] },
  flashlight: { R: [[0, 0, -.005], [1, 0, .1], [0, -1, 0]], carry: { p: [-.24, -.22, .28], d: [.04, -.08, 1], roll: 0 }, first: { p: [-.17, -.19, .36], d: [.05, .03, 1], roll: 0 }, curl: [1.2, 1.25, .6], light: true },
  lantern: { hang: true, R: [[0, .004, 0], [1, 0, .1], [0, -1, .0]], carry: { p: [-.30, -.30, .30], d: [0, 0, 1], roll: 0 }, first: { p: [-.24, -.12, .42], d: [0, 0, 1], roll: 0 }, curl: [1.3, 1.3, .8], light: true },
  rod: { ...TOOL, R: [[0, .004, .0], [.9, -.25, .3], [0, -1, .15]], L: [[.075, -.09, .02], [-.6, -.3, .4], [-1, 0, 0]], carry: { p: [-.25, -.34, .18], d: [.10, .42, .9], roll: 0 }, first: { p: [-.15, -.205, .40], d: [.08, .36, .9], roll: 0 }, curl: [1.2, 1.25, .5], curlL: [1.2, 1.2, .8] },
  smoker: { ...TOOL, R: [[0, .10, -.10], [1, 0, .1], [0, 0, 1]], first: { p: [-.13, -.26, .36], d: [.1, 0, 1], roll: 0 }, curl: [.9, .9, .6] },
  binoculars: { two: true, R: [[-.05, 0, -.01], [.8, .3, .5], [1, -.2, 0]], L: [[.05, 0, -.01], [-.8, .3, .5], [-1, -.2, 0]], carry: { p: [0, -.22, .22], d: [0, -.2, 1], roll: 0 }, first: { p: [0, -.14, .26], d: [0, 0, 1], roll: 0 }, sight: [.0, -.085], scope: 7, curl: [.7, .7, .5], curlL: [.7, .7, .5] },
  small: { R: [[0, -.01, 0], [.75, .1, .65], [.1, 1, 0]], carry: { p: [-.25, -.50, .20], d: [.2, 0, 1], roll: 0 }, first: { p: [-.15, -.20, .38], d: [.2, .1, 1], roll: 0 }, curl: [.65, .7, .6] },
  iron: { R: [[-.052, 0, 0], [1, 0, .1], [0, -1, 0]], carry: { p: [-.25, -.52, .16], d: [.1, -.5, 1], roll: 0 }, first: { p: [-.13, -.17, .40], d: [.1, .6, 1], roll: .3 }, curl: [1.2, 1.25, .6] },
  kite: { R: [[0, .02, 0], [1, 0, .15], [0, -1, 0]], carry: { p: [-.27, -.50, .10], d: [.2, 0, 1], roll: 0 }, first: { p: [-.34, -.46, .52], d: [.5, .1, 1], roll: -.25 }, curl: [1.2, 1.2, .7] },
  rc: { two: true, R: [[-.075, .008, .0], [.35, .1, 1], [1, .4, 0]], L: [[.075, .008, .0], [-.35, .1, 1], [-1, .4, 0]], carry: { p: [0, -.30, .32], d: [0, -.1, 1], roll: 0 }, first: { p: [0, -.24, .36], d: [0, -.12, 1], roll: 0 }, curl: [.6, .8, .3], curlL: [.6, .8, .3] },
};
for (const k in HOLDS) { const h = HOLDS[k]; for (const s of 'RL') if (h[s]) h['q' + s] = frame(h[s][1], h[s][2]), h['p' + s] = new V(...h[s][0]); for (const s of ['carry', 'run', 'first']) if (h[s]) h[s] = { ...h[s], q: look(h[s].d, h[s].roll), v: new V(...h[s].p) }; }

export class Mover {
  constructor(fig, g) {
    this.f = fig; this.g = g; this.t = Math.random() * 20; this.ph = 0; this.go = 0; this.run = 0; this.leg = 0; this.cr = 0; this.air = 0; this.lookY = 0; this.lookP = 0; this.item = null; this.kind = 'none'; this.aim = 0; this.first = false; this.fp = 0; this.runHold = 0; this.back = false; this.pose = 'foot'; this.poseT = 1; this.act = null; this.recoil = 0; this.hurt = 0; this.dead = 0; this.up = 0; this.swimK = 0; this.climbK = 0; this.itemPos = new V(); this.itemQ = new Q(); this.chestP = new V(); this.eyeP = new V(); this.swing = null; this.use = 0; this.drop = [0, 0, 0]; this.lean = 0; this.sway = 0; this.reachT = null; this.pull = 0; this.cur = { p: new V(0, 1.1, .3), q: new Q() }; this.fresh = true;
  }
  // give it something to hold: group = the thing's model, drawn in the world
  hold(kind, group) { this.kind = kind && HOLDS[kind] ? kind : kind ? 'small' : 'none'; this.item = group || null; this.fresh = true; }
  play(name, o = {}) { this.act = { name, t: 0, len: o.len || this.f.P.moves[name].len, w: o.w ?? 1, arms: o.arms, hold: o.hold }; }
  // o: pos (feet), face (yaw, 0 = north), speed, moveF, moveS, run, crouch, ground, swim, ladder, lookYaw, lookPitch, aim, first, eye, phase, floor(x,z), seat{...}
  update(dt, o) {
    const f = this.f, id = f.id, J = f.man.J, h = HOLDS[this.kind], t = this.t += dt, s = o.speed || 0; let pose = o.seat ? o.seat.kind : 'foot';
    this.go = damp(this.go, sm(.12, .9, s), 10, dt); this.run = damp(this.run, sm(1.9, 3.1, s), 8, dt); this.cr = damp(this.cr, o.crouch ? 1 : 0, 9, dt); this.air = damp(this.air, o.ground === false && !o.swim && !o.ladder ? 1 : 0, 10, dt); this.swimK = damp(this.swimK, o.swim ? 1 : 0, 6, dt); this.climbK = damp(this.climbK, o.ladder ? 1 : 0, 9, dt); this.aim = o.aim || 0; this.recoil = Math.max(0, this.recoil - dt * 5); this.runHold = damp(this.runHold, s > 4.6 && !o.aim ? 1 : 0, 9, dt); this.fp = o.first ? 1 : 0;
    // which way the legs go: turn the hips towards it, and step backwards when it lies behind
    let a = s > .2 ? Math.atan2(o.moveS || 0, o.moveF ?? 1) : 0, back = Math.abs(a) > 1.75; if (back) a = wrap(a + PI); a = cl(a, -1.2, 1.2); this.leg = damp(this.leg, -a * .85, 9, dt); this.back = back;
    if (o.phase !== undefined) this.ph = o.phase; else this.ph = (this.ph + dt * (s / (s > 2.3 ? 2.6 : 1.55))) % 1; let p = back ? 1 - this.ph : this.ph; const M = f.P.moves;
    f.start('idle', (t * .35) % 1).mix('walk', (p + M.walk.land) % 1, this.go).mix('run', (p + M.run.land) % 1, this.run); const legs = f.mask('thighL', 'thighR'); if (s > 4.2) f.more('run', 0, 1 + .22 * sm(4.2, 6.3, s), legs);
    if (this.air > .02) f.mix('run', .30, this.air * .55);
    if (this.act) { const A = this.act; A.t += dt; const k = A.t / A.len; if (k >= 1 && !A.hold) this.act = null; else f.mix(A.name, Math.min(k, .999), A.w * (A.hold ? Math.min(1, A.t * 8) : sm(0, .15, k) * (1 - sm(.8, 1, k))), A.arms ? f.mask('spine') : null); }
    const face = o.face || 0, lk = cl(wrap((o.lookYaw ?? face) - face), -1.25, 1.25), pt = cl(o.lookPitch || 0, -1.3, 1.2), armed = h.R && !o.seat; this.lookY = damp(this.lookY, lk, 12, dt); this.lookP = o.first ? pt : damp(this.lookP, pt, 14, dt); const breathe = Math.sin(t * 1.7) * .012;
    // hips and back
    const L = f.l; if (pose === 'foot') { q1.setFromAxisAngle(Y, this.leg); L[0].premultiply(q1); const c = -this.leg; L[id.spine].premultiply(q2.setFromAxisAngle(Y, c * .55)); L[id.chest].premultiply(q2.setFromAxisAngle(Y, c * .45)); }
    const bend = this.cr * .55 + (this.runHold * .10) + (o.lean || 0); if (bend) { L[id.spine].premultiply(q1.setFromAxisAngle(X, bend * .6)); L[id.chest].premultiply(q1.setFromAxisAngle(X, bend * .4)); L[id.neck].premultiply(q1.setFromAxisAngle(X, -bend * .7)); }
    L[id.chest].premultiply(q1.setFromAxisAngle(X, breathe)); const tw = armed && !o.first ? this.aim : 0; if (armed && h.long && tw) { L[id.spine].premultiply(q1.setFromAxisAngle(Y, -.22 * tw)); L[id.chest].premultiply(q1.setFromAxisAngle(Y, -.30 * tw)); }
    const up = -this.lookP * (armed && !o.first ? .35 + .3 * this.aim : .25) * (o.first ? .4 : 1); L[id.spine].premultiply(q1.setFromAxisAngle(X, up * .5)); L[id.chest].premultiply(q1.setFromAxisAngle(X, up * .5)); L[id.neck].premultiply(q1.setFromEuler(new THREE.Euler(-(this.lookP + up) * .45, this.lookY * .45 + .26 * tw, 0, 'YXZ'))); L[id.head].premultiply(q1.setFromEuler(new THREE.Euler(-(this.lookP + up) * .5, this.lookY * .5 + .26 * tw, h.long ? .10 * tw : 0, 'YXZ')));
    if (this.hurt > 0) { this.hurt = Math.max(0, this.hurt - dt * 2.4); const k = Math.sin(this.hurt * PI) * .35; L[id.spine].premultiply(q1.setFromAxisAngle(X, -k * .5)); L[id.chest].premultiply(q1.setFromAxisAngle(Z, k * (this.hurtS || 1) * .6)); }
    f.root.position.copy(o.pos); if (o.q) f.root.quaternion.copy(o.q); else f.root.rotation.set(0, face + PI, 0); f.root.updateMatrixWorld(true);
    if (pose === 'foot') {
      if (this.swimK > .01) this.swimming(o, t); f.solve(); if (this.swimK < .5 && this.climbK < .5) this.feet(o, dt); if (this.climbK > .01) this.climbing(o, t);
    } else this.seated(o, t, dt);
    this.hands(o, h, dt, t); f.twist(); f.tail(dt, o.pos); f.done(); return this;
  }
  // feet stay on the ground: bent for crouching, lifted or lowered to fit slopes and steps
  feet(o, dt) {
    const f = this.f, id = f.id, dead = this.act && this.act.hold; if (dead) return; const dn = this.cr * .34, still = 1 - Math.min(1, this.go * .6), out = [0, 0]; let low = 0;
    const T = this._T ||= [new V(), new V()], W = this._W ||= [new Q(), new Q()], c = Math.cos(f.root.rotation.y), s = Math.sin(f.root.rotation.y), D = this._D ||= [0, 0]; let i = 0;
    for (const S of 'LR') { const p = f.p[id['foot' + S]]; T[i].copy(p); W[i].copy(f.w[id['foot' + S]]); if (o.floor && this.air < .5) { const y = o.floor(o.pos.x + p.x * c + p.z * s, o.pos.z - p.x * s + p.z * c), d = cl(y - o.pos.y, -.34, .34); D[i] = damp(D[i], isFinite(d) ? d : 0, 14, dt); } else D[i] = damp(D[i], 0, 8, dt); low = Math.min(low, D[i]); out[i] = D[i]; i++; }
    if (dn < .005 && Math.abs(out[0]) < .004 && Math.abs(out[1]) < .004) return; f.hip.y += low * .9 - dn; f.hip.z -= dn * .18; f.solve(); i = 0; for (const S of 'LR') { v1.copy(T[i]); v1.y += out[i]; v2.set(S === 'L' ? .16 : -.16, .1, 1); f.reach('thigh' + S, 'shin' + S, 'foot' + S, v3.copy(v1), v2); f.setW(id['foot' + S], W[i]); i++; }
  }
  swimming(o, t) {
    const f = this.f, id = f.id, k = this.swimK, mv = Math.min(1, (o.speed || 0) / 1.2), L = f.l, ph = t * (1.1 + .8 * mv) * PI, lie = lerp(.35, 1.15, mv) * k; L[0].premultiply(q1.setFromAxisAngle(X, lie)); f.hip.y = lerp(f.hip.y, 1.12, k); L[id.neck].premultiply(q1.setFromAxisAngle(X, -lie * .4)); L[id.head].premultiply(q1.setFromAxisAngle(X, -lie * .45));
    for (const S of 'LR') { const g = S === 'L' ? 1 : -1, r = Math.max(0, Math.sin(ph)), kick = Math.sin(ph * 2 + (g > 0 ? 0 : PI)) * .30; L[id['thigh' + S]].slerp(q1.setFromAxisAngle(X, kick * mv + (1 - mv) * (-.7 + .3 * Math.sin(ph + g))), k); L[id['shin' + S]].slerp(q1.setFromAxisAngle(X, .35 + Math.max(0, -kick)), k); L[id['foot' + S]].slerp(q1.setFromAxisAngle(X, .7), k); L[id['arm' + S]].slerp(q1.setFromEuler(new THREE.Euler(-1.5 + .7 * r, g * (.15 + .9 * r), g * .3)), k); L[id['fore' + S]].slerp(q2.setFromEuler(new THREE.Euler(-.4 * r, 0, 0)), k); }
  }
  climbing(o, t) {
    const f = this.f, id = f.id, k = this.climbK, y = o.pos.y * 1.6; for (const S of 'LR') { const g = S === 'L' ? 1 : -1, u = ((y + (g > 0 ? 0 : .5)) % 1 + 1) % 1, h = 1.38 + .34 * (1 - u), l = .10 + .36 * (1 - ((u + .5) % 1)); v1.set(g * .19, h, .40); f.hand(S, v1, frame([0, .15, 1], [0, -1, .2]), v2.set(g * .9, -.6, -.3), k); f.fingers(S, 1.1, 1.2, .7, k); v1.set(g * .13, l, .26); v2.set(g * .35, .1, 1); f.reach('thigh' + S, 'shin' + S, 'foot' + S, v3.copy(f.p[id['foot' + S]]).lerp(v1, k), v2); }
  }
  // in a seat, on a saddle. seat: {kind:'drive'|'ride'|'stand', hip:[x,y,z], tilt, feet:[[x,y,z],[..]], hands:[[p,fingers,palm],..], knees}
  seated(o, t, dt) {
    const f = this.f, id = f.id, S0 = o.seat, L = f.l, I = f.P.moves.idle; f.start('idle', (t * .3) % 1); f.hip.set(...S0.hip); L[0].setFromAxisAngle(X, S0.tilt || 0); const lean = S0.lean || 0; L[id.spine].setFromEuler(new THREE.Euler(lean * .5 + .06, (S0.twist || 0) * .5, (S0.side || 0) * .5)); L[id.chest].setFromEuler(new THREE.Euler(lean * .5 + Math.sin(t * 1.6) * .012, (S0.twist || 0) * .5, (S0.side || 0) * .5));
    const p = this.lookP; L[id.neck].setFromEuler(new THREE.Euler(-lean * .4 - p * .4, this.lookY * .45, 0, 'YXZ')); L[id.head].setFromEuler(new THREE.Euler(-lean * .3 - p * .45, this.lookY * .5, 0, 'YXZ')); f.solve(); let i = 0;
    for (const S of 'LR') { const g = S === 'L' ? 1 : -1, ft = S0.feet && S0.feet[i]; if (ft) { v1.set(ft[0], ft[1], ft[2]); v2.set(g * (S0.knees ?? .25), .8, 1); f.reach('thigh' + S, 'shin' + S, 'foot' + S, v1.clone(), v2); f.setW(id['foot' + S], q1.setFromEuler(new THREE.Euler(ft[3] ?? -.15, g * (S0.toes ?? .12), 0, 'YXZ'))); } i++; }
    if (S0.hands && !(HOLDS[this.kind].R && this.item)) { i = 0; for (const S of 'LR') { const g = S === 'L' ? 1 : -1, hd = S0.hands[i++]; if (!hd) continue; v1.set(...hd[0]); f.hand(S, v1, frame(hd[1], hd[2]), v2.set(g * .55, -.8, -.25)); f.fingers(S, 1.15, 1.2, .8); } }
  }
  hands(o, h, dt, t) {
    const f = this.f, id = f.id; if (this.swimK > .4 || this.climbK > .4 || this.act && this.act.hold) { if (this.item) this.item.visible = false; return; }
    if (!h.R) { if (o.seat && o.seat.hands) return; const gr = this.act ? .3 : 1; for (const S of 'LR') f.fingers(S, .32, .44, .35, .8 * gr); if (this.reachT) this.reaching(o); return; }
    // work out where the thing is, in the body's own space
    const eye = this.eyeP.copy(f.man.eye).applyQuaternion(q1.identity()), g = this.g, aim = this.aim, P = v1, Qi = q3; const first = o.first; let k;
    if (first || aim > .02) { // from the eye
      const yaw = wrap((o.lookYaw ?? o.face) - (o.face || 0)), pit = o.lookPitch || 0; q1.setFromEuler(new THREE.Euler(-pit, yaw, 0, 'YXZ')); const e = v3; if (first && o.eye) { e.copy(o.eye); f.root.worldToLocal(e); } else { e.copy(f.p[id.head]); e.y += f.man.eye.y - f.man.J[id.head].y; e.z += .06; if (!first) e.y = lerp(e.y, f.p[id.chest].y + f.man.eye.y - f.man.J[id.chest].y, .5); }
      const F = h.first, A = h.sight, b = first ? 1 : aim; v2.copy(F.v); q2.copy(F.q); if (first) { const sw = o.bob || 0, w = Math.sin(this.ph * PI * 2), w2 = Math.sin(this.ph * PI * 4); v2.x += w * .012 * sw; v2.y += -Math.abs(w2) * .010 * sw - (o.look2 ? o.look2[1] : 0); v2.x += o.look2 ? o.look2[0] : 0; if (this.runHold > .01 && h.run) { v2.lerp(new V(-.09, -.24, .30), this.runHold); q2.slerp(look([.75, .22, .62], -.35), this.runHold); } v2.y -= this.lower || 0; }
      if (A) { const a = first ? aim * aim * (3 - 2 * aim) : 1; v2.lerp(new V(h.left ? .0 : 0, -A[0], -A[1]), a); q2.slerp(q3.identity(), a); if (h.bow) { q2.slerp(q3.setFromAxisAngle(Z, -.12), a); v2.lerp(new V(.02, -.12, .60), a); } }
      const r = this.recoil * this.recoil * (h.kick || 0); v2.z -= r * .055; v2.y += r * .010; q2.premultiply(q3.setFromAxisAngle(X, -r * .13)); if (this.swing) this._swing(v2, q2, h, true); if (this.ex) this._extra(v2, q2);
      P.copy(v2).applyQuaternion(q1).add(e); Qi.copy(q1).multiply(q2); if (!first && aim < 1) { this._carry(h, o, v2, q2, t); P.lerp(v2, 1 - aim); Qi.slerp(q2, 1 - aim); }
    } else this._carry(h, o, P, Qi, t);
    if (this.fresh || first) { this.cur.p.copy(P); this.cur.q.copy(Qi); this.fresh = false; } else { k = 1 - Math.exp(-18 * dt); this.cur.p.lerp(P, k); this.cur.q.slerp(Qi, k); } const ip = this.cur.p, iq = this.cur.q; if (h.hang) iq.setFromAxisAngle(Y, .3);
    const one = !first && !aim && (h.carry.one || h.carry && !h.two), hr = h.left ? 'L' : 'R', sl = first ? .22 : .05, reach = (S, q, pp, cu, w = 1) => { const G = v2.copy(pp).applyQuaternion(iq).add(ip), gq = q2.copy(iq).multiply(q); f.hand(S, G.clone(), gq.clone(), new V(S === 'L' ? .55 : first ? -.30 - .45 * (1 - aim) : -.75, -.95, -.35), w, sl); f.fingers(S, cu[0] * (this.trig && S === 'R' ? 1.25 : 1), cu[1], cu[2]); };
    const pR = this.gripR || h.pR, pL = this.gripL || h.pL; if (h.bow) { reach('L', h.qL, h.pL, h.curlL); if (aim > .05 || this.pull > .01) { v3.set(0, 0, -.13 - .46 * this.pull); reach('R', h.qR, v3, h.curl, Math.max(aim, this.pull)); } else f.fingers('R', .32, .44, .35, .8); }
    else { reach('R', h.qR, pR, h.curl); if (h.L && !one && (h.two || this.useL)) reach('L', h.qL, pL, h.curlL || h.curl); else f.fingers('L', .32, .44, .35, .8); }
    if (this.item) { this.item.visible = !this.item.userData.hide; if (this.item.userData.butt) this.item.userData.butt.visible = !(first && aim > .35); f.root.updateMatrixWorld(true); this.item.position.copy(ip).applyMatrix4(f.root.matrixWorld); this.item.quaternion.copy(f.root.quaternion).multiply(iq); this.item.updateMatrixWorld(true); }
  }
  _carry(h, o, P, Qi, t) { const f = this.f, id = f.id, C = h.carry, R = h.run && this.runHold > .01 ? h.run : null; f.w[id.chest].clone(); P.copy(C.v); Qi.copy(C.q); if (R) { P.lerp(R.v, this.runHold); Qi.slerp(R.q, this.runHold); } if (this.swing) this._swing(P, Qi, h, false); if (this.ex) this._extra(P, Qi); const c = f.w[id.chest], n = f.p[id.neck]; P.applyQuaternion(c).add(n); Qi.premultiply(c); P.y += .02; }
  // swinging, digging, thrusting: a turn of the tool over time
  _swing(p, q, h, first) { const s = this.swing; if (s.t >= 1) { this.swing = null; return; } const t = s.t, a = s.kind === 'dig' ? null : null; let rx = 0, dz = 0, dy = 0, ry = 0; if (s.kind === 'chop') { rx = t < .35 ? -1.25 * sm(0, .35, t) : t < .55 ? lerp(-1.25, 1.0, sm(.35, .55, t)) : lerp(1.0, 0, sm(.6, 1, t)); dy = t < .35 ? .12 * sm(0, .35, t) : -.05 * (1 - sm(.6, 1, t)); } else if (s.kind === 'dig') { const d = sm(0, .22, t) * (1 - sm(.40, .55, t)), l = sm(.45, .68, t) * (1 - sm(.80, 1, t)); rx = .55 * d - .55 * l; dy = -.30 * d + .06 * l; dz = .16 * d; ry = -.7 * l; } else if (s.kind === 'poke') { dz = .22 * Math.sin(PI * Math.min(1, t * 1.2)); } else if (s.kind === 'cast') { rx = t < .4 ? -1.35 * sm(0, .4, t) : t < .6 ? lerp(-1.35, .55, sm(.4, .6, t)) : lerp(.55, 0, sm(.6, 1, t)); } else if (s.kind === 'throw') { rx = t < .4 ? -1.1 * sm(0, .4, t) : lerp(-1.1, .5, sm(.4, .6, t)) * (1 - sm(.6, 1, t)); dz = t < .4 ? -.12 : .25 * sm(.4, .6, t) * (1 - sm(.6, 1, t)); } q.premultiply(q3.setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ'))); p.y += dy; p.z += dz; }
  // a steady lean of the held thing, set from outside: tip, turn, lift, reach
  _extra(p, q) { const e = this.ex; q.premultiply(q3.setFromEuler(E0.set(e[0], e[1], 0, 'YXZ'))); p.y += e[2]; p.z += e[3]; }
  swingIt(kind, len = .7) { if (this.swing) return false; this.swing = { kind, t: 0, len }; return true; }
  // stretch the right hand towards something in the world (doors, drawers, animals)
  reaching(o) { const f = this.f, r = this.reachT; const w = Math.sin(PI * cl(r.t, 0, 1)); v1.copy(r.p); f.root.worldToLocal(v1); if (v1.z < .1 || v1.length() > 2.6) return; const sh = f.p[f.id.armR]; v2.subVectors(v1, sh); const d = v2.length(); if (d > .55) v1.copy(sh).addScaledVector(v2, .55 / d); f.hand('R', v1.clone(), frame([v2.x, v2.y, v2.z], [.4, -.8, .1]), new V(-.7, -.8, -.2), w * .95, .1); }
  tick(dt) { if (this.swing) { this.swing.t += dt / this.swing.len; } if (this.reachT) { this.reachT.t += dt / this.reachT.len; if (this.reachT.t >= 1) this.reachT = null; } }
}
