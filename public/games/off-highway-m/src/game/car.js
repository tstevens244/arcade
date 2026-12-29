// How anything with wheels drives: a solid body on springs, each tyre gripping the ground it is on.
import * as THREE from '../../vendor/three.js';
import { R, GR, grp } from './physics.js';
import { TYRE } from './ground.js';

const V = THREE.Vector3, Q = THREE.Quaternion, cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const up = new V(), fwd = new V(), left = new V(), o = new V(), d = new V(), a = new V(), b = new V(), c = new V(), com = new V(), vel = new V(), ang = new V(), imp = new V(), q = new Q(), ROLLS = GR.ground | GR.wall;
export class Car {
  constructor(g, s) {
    this.g = g; this.s = s; const W = g.phys.w, D = this.body = W.createRigidBody(R.RigidBodyDesc.fixed().setAdditionalMassProperties(s.mass, { x: 0, y: s.com[0], z: s.com[1] }, { x: s.mass / 12 * (s.dim[1] ** 2 + s.dim[2] ** 2), y: s.mass / 12 * (s.dim[0] ** 2 + s.dim[2] ** 2) * (s.turnI || 1), z: s.mass / 12 * (s.dim[0] ** 2 + s.dim[1] ** 2) }, { x: 0, y: 0, z: 0, w: 1 }).setLinearDamping(.01).setAngularDamping(s.spinDamp ?? .5).setCcdEnabled(!!s.ccd));
    this.cols = s.box.map(([x, y, z, hx, hy, hz, r = .06]) => { const k = W.createCollider(R.ColliderDesc.roundCuboid(hx - r, hy - r, hz - r, r).setTranslation(x, y, z).setDensity(0).setFriction(.25).setRestitution(.08).setCollisionGroups(grp(GR.car, 0xffff & ~(s.ghost || 0))), D); g.phys.info.set(k.handle, { kind: 'car', car: this }); return k; });
    const F = s.wheels, zf = F[0][2], zr = F.at(-1)[2], sh = cl((s.com[1] - zr) / (zf - zr), .2, .8); this.w = F.map(([x, y, z, r, w, steer, drive, m], i) => { const load = s.mass * 9.81 / 2 * (z > s.com[1] ? sh : 1 - sh), k = load / s.sag; return { x, y, z, r, w, steer, drive, m, i, k, c: 2 * s.damp * Math.sqrt(k * load / 9.81), c0: s.sag, on: false, spin: 0, rate: 0, at: 0, gr: 'grass', slip: 0, p: new V(), n: new V(0, 1, 0), N: 0, off: 0, id: s.id + i }; }); this.drive = F.reduce((n, f) => n + f[6], 0);
    this.p0 = new V(); this.p1 = new V(); this.q0 = new Q(); this.q1 = new Q(); this.steer = 0; this.thr = 0; this.brk = 0; this.hand = 0; this.v = 0; this.side = 0; this.speed = 0; this.awake = false; this.still = 0; this.on = false; this.rpm = 0; this.gear = 0; this.load = 0; this.flip = 0; this.depth = 0; this.dead = false; this.hit = 0; this.lv = new V(); this.frozen = true; this.surf = 'grass'; this.cropDrag = 0;
  }
  place(x, z, yaw, y = null) { // nose towards yaw (0 = north)
    const L = this.g.world.land, s = this.s; q.setFromAxisAngle(up.set(0, 1, 0), yaw + Math.PI); const at = (X, Z) => { a.set(X, 0, Z).applyQuaternion(q); return y ?? L.y(x + a.x, z + a.z); }; const F = this.w, x0 = F[0].x, zf = F[0].z, zr = F.at(-1).z, h = [at(x0, zf), at(-x0, zf), at(x0, zr), at(-x0, zr)]; const pitch = Math.atan2((h[2] + h[3] - h[0] - h[1]) / 2, zf - zr), roll = Math.atan2((h[0] + h[2] - h[1] - h[3]) / 2, 2 * x0);
    q.multiply(new Q().setFromEuler(new THREE.Euler(pitch, 0, roll))); const mid = (h[0] + h[1] + h[2] + h[3]) / 4 + (-(zf + zr) / 2) * ((h[0] + h[1] - h[2] - h[3]) / 2) / (zf - zr); this.body.setTranslation({ x, y: mid + .01, z }, true); this.body.setRotation(q, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true); this.read(); this.p0.copy(this.p1); this.q0.copy(this.q1); this.still = 0; for (const w of this.w) w.off = 0; return this;
  }
  read() { const t = this.body.translation(), r = this.body.rotation(); this.p1.set(t.x, t.y, t.z); this.q1.set(r.x, r.y, r.z, r.w); }
  wake() { if (!this.frozen) return; this.frozen = false; this.still = 0; this.body.setBodyType(R.RigidBodyType.Dynamic, true); this.body.wakeUp(); }
  sleep() { if (this.frozen) return; this.frozen = true; this.body.setBodyType(R.RigidBodyType.Fixed, false); this.v = this.speed = this.side = 0; this.lv.set(0, 0, 0); }
  yaw() { fwd.set(0, 0, 1).applyQuaternion(this.q1); return Math.atan2(-fwd.x, -fwd.z); }
  point(l, out = new V()) { return out.fromArray(l).applyQuaternion(this.q1).add(this.p1); }
  // one physics step. thr -1..1, brk 0..1, steer -1..1 (left is +), hand 0..1
  step(dt) {
    this.p0.copy(this.p1); this.q0.copy(this.q1); if (this.frozen) return; const g = this.g, s = this.s, B = this.body, m = s.mass, X = this.p1, Qr = this.q1; let t = B.linvel(); vel.set(t.x, t.y, t.z); t = B.angvel(); ang.set(t.x, t.y, t.z); up.set(0, 1, 0).applyQuaternion(Qr); fwd.set(0, 0, 1).applyQuaternion(Qr); left.set(1, 0, 0).applyQuaternion(Qr); com.set(0, s.com[0], s.com[1]).applyQuaternion(Qr).add(X);
    // how hard it was hit
    const dv = a.copy(vel).sub(this.lv).length(); this.hit = dv > 2.2 ? dv : 0; this.lv.copy(vel); const v = this.v = vel.dot(fwd); this.side = vel.dot(left); this.speed = vel.length();
    // engine
    const E = s.engine; let thr = this.on && !this.dead ? this.thr : 0, brk = this.brk; if (this.on) { if (thr > 0 && v < -.6) { brk = Math.max(brk, thr); thr = 0; } else if (thr < 0 && v > .6) { brk = Math.max(brk, -thr); thr = 0; } } const av = Math.abs(v), top = thr < 0 ? E.rev : E.top; let F = thr * Math.min(E.pull, E.power / Math.max(av, 1.2)); F *= cl((top - av) / (top * .12), 0, 1); if (!thr && this.on) F -= Math.sign(v) * Math.min(1, av) * E.coast; const J = this.drive ? F * dt / this.drive : 0; this.load = lerp(this.load, Math.abs(thr), .12);
    const G_ = E.gears; let i = 0; while (i < G_.length - 2 && av > G_[i + 1]) i++; if (i !== this.gear) { if (i > this.gear && this.on) this.shift = .16; this.gear = i; } this.shift = Math.max(0, (this.shift || 0) - dt); const w0 = i ? .38 : .12, want = !this.on ? 0 : cl(lerp(w0, 1, (av - G_[i]) / (G_[i + 1] - G_[i])) + (thr && av < 1 ? .18 : 0) + (this.slipT || 0) * .3 - (this.shift ? .15 : 0), .12, 1.08); this.rpm = lerp(this.rpm, want, .14);
    // wheels
    const L0 = s.sag + s.bump, grav = 9.81 * dt; let on = 0, slipT = 0, water = 0, mud = 0; const wet = 1 - .22 * g.stage.wx.wet;
    for (const w of this.w) {
      o.set(w.x, w.y + s.bump, w.z).applyQuaternion(Qr).add(X); d.copy(up).negate(); const h = g.phys.ray(o, d, L0 + w.r, ROLLS, null, B); w.on = !!h && h.n.dot(up) > .35; if (!w.on) { w.comp = 0; w.N = 0; continue; } on++; w.comp = L0 - (h.t - w.r); w.p.copy(h.p); w.n.copy(h.n); w.info = h.info; w.t = h.t; w.gr = !h.info || h.info.kind === 'ground' ? g.ground.at(h.p.x, h.p.z) : g.ground.floor(h.info, null, h.p.y) || 'concrete';
    }
    for (let i = 0; i < this.w.length; i += 2) { const l = this.w[i], r = this.w[i + 1]; if (!r) break; const k = ((l.comp || 0) - (r.comp || 0)) * l.k * (s.roll ?? .5); l.bar = k; r.bar = -k; }
    const mn = m / Math.max(1, on), st = this.steer * s.lock; for (const w of this.w) {
      if (!w.on) { w.off = lerp(w.off, -s.sag, .3); w.rate = lerp(w.rate, w.drive && this.on ? this.thr * 40 : w.rate * .98, .05); w.spin += w.rate * dt; w.slip = 0; continue; }
      a.copy(w.p).sub(com); b.crossVectors(ang, a).add(vel); const cv = b.dot(up); let N = w.k * Math.min(w.comp, L0) + w.bar - w.c * cv; if (w.comp > L0) N += w.k * 5 * (w.comp - L0); N = cl(N, 0, m * 9.81 * 2.2); w.N = N; w.off = lerp(w.off, cl(w.comp, 0, L0 + .03) - s.sag, .6);
      const ty = TYRE[w.gr] || TYRE.grass, mu = Math.min(1.1, ty[0] * s.grip * (w.gr === 'mud' ? 1 : wet) * (s.mudder && ty[0] < .7 ? 1.25 : 1)), n = w.n, sa = st * w.steer; c.copy(fwd).multiplyScalar(Math.cos(sa)).addScaledVector(left, Math.sin(sa)); c.addScaledVector(n, -c.dot(n)).normalize(); const sx = n.y * c.z - n.z * c.y, sy = n.z * c.x - n.x * c.z, sz = n.x * c.y - n.y * c.x; b.y -= grav; const vf = b.dot(c), vs = b.x * sx + b.y * sy + b.z * sz;
      let jf = J * w.drive, js = -vs * mn * (s.bite ?? .85); const lock = this.hand && w.i >= 2 ? this.hand : 0, bk = Math.max(brk, lock * 1.4) * s.brake * dt / this.w.length; const roll = (.012 + ty[1] * (s.mudder ? .6 : 1) + this.cropDrag) * N * dt; let hold = bk + roll; if (!this.on) hold += s.brake * .5 * dt / this.w.length; jf += -Math.sign(vf) * Math.min(Math.abs(vf) * mn, hold);
      const cap = mu * N * dt * (lock ? .72 : 1), tot = Math.hypot(jf, js); let sl = 0; if (tot > cap && tot > 1e-6) { sl = cl((tot - cap) / (cap + 1e-6), 0, 1); const k = cap * lerp(1, .84, sl) / tot; if (Math.abs(J * w.drive) > cap && !brk) { w.rate = lerp(w.rate, Math.sign(J) * (Math.abs(vf) + 6 + 5 * sl) / w.r, .2); } jf *= k; js *= k; if (lock) js *= .55; }
      const roll2 = lock > .5 || brk > .9 && sl > .4 ? 0 : vf / w.r; w.rate = lerp(w.rate, roll2, sl && this.thr ? .10 : .6); w.spin += w.rate * dt; w.slip = lerp(w.slip, sl * cl((Math.abs(vs) + Math.abs(w.rate * w.r - vf)) / 3, 0, 1), .3); slipT = Math.max(slipT, w.slip); w.vs = vs;
      // push at the ground for the engine, a little higher for the sideways part so it leans instead of tipping
      imp.copy(up).multiplyScalar(N * dt).addScaledVector(c, jf); B.applyImpulseAtPoint(imp, w.p, true); o.copy(w.p).addScaledVector(up, a.dot(up) * -(s.lean ?? .6)); imp.set(sx * js, sy * js, sz * js); B.applyImpulseAtPoint(imp, o, true); if (w.gr === 'mud') mud++;
      const lv = g.world.land.water(w.p.x, w.p.z); if (lv !== null) water = Math.max(water, lv - w.p.y);
    } this.slipT = slipT; this.surf = this.w[0].gr; this.wheelsOn = on; this.mud = mud;
    // the air, and water
    const k = s.air * this.speed * dt; imp.copy(vel).multiplyScalar(-k); if (on > 2) imp.addScaledVector(up, -s.air * .8 * v * v * dt); B.applyImpulse(imp, true); this.depth = water; if (water > .15) { imp.copy(vel).multiplyScalar(-m * dt * Math.min(3, water * 2.2)); if (water > .5) imp.y += m * 9.81 * dt * Math.min(.55, (water - .5) * .8); B.applyImpulse(imp, true); } if (water > s.ford && this.on) { this.wetT = (this.wetT || 0) + dt; if (this.wetT > .8) this.dead = true; } else this.wetT = 0;
    // upside down
    this.flip = up.y < .35 && this.speed < 1.5 ? this.flip + dt : 0;
    if (!this.on && this.speed < .12 && (on > 2 || this.flip > .5)) { this.still += dt; if (this.still > .8) this.sleep(); } else this.still = 0;
  }
  right() { const y = this.yaw(), t = this.p1; const x = t.x, z = t.z; this.place(x, z, y); this.body.setTranslation({ x, y: this.p1.y + .35, z }, true); this.read(); this.wake(); }
  after() { if (!this.frozen) this.read(); }
}
