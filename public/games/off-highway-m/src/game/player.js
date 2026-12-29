// The hired hand: walking, running, crouching, jumping, climbing, swimming, falling, and the camera behind the eyes or over the shoulder.
import * as THREE from '../../vendor/three.js';
import { R, GR, SOLID, grp } from './physics.js';
import { G } from '../engine/globals.js';

const cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), TAU = Math.PI * 2;
const v = new THREE.Vector3(), w = new THREE.Vector3(), CAMMASK = GR.ground | GR.wall | GR.door | GR.car;
export const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
export class Player {
  constructor(g) {
    this.g = g; const W = g.phys.w; this.r = .27; this.hh = .61; this.body = W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()); this.col = W.createCollider(R.ColliderDesc.capsule(this.hh, this.r).setCollisionGroups(grp(GR.player, SOLID | GR.live)).setFriction(.2), this.body);
    const c = this.ctl = W.createCharacterController(.02); c.enableAutostep(.40, .10, false); c.enableSnapToGround(.30); c.setMaxSlopeClimbAngle(52 * Math.PI / 180); c.setMinSlopeSlideAngle(50 * Math.PI / 180); c.setApplyImpulsesToDynamicBodies(true); c.setCharacterMass(80);
    this.pos = new THREE.Vector3(); this.old = new THREE.Vector3(); this.show = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.face = 0; this.mode = 'foot'; this.first = true; this.crouch = false; this.high = 1; this.ground = true; this.air = 0; this.swim = false; this.depth = 0; this.stam = 1; this.wind = 0; this.stride = 0; this.foot = 0; this.speed = 0; this.noise = 0; this.vault = null; this.ladder = null; this.ladders = []; this.aim = 0; this.aimTo = 0; this.kick = 0; this.kickV = 0; this.kickY = 0; this.shake = 0; this.bob = 0; this.ey = 0; this.fov = 70; this.zoom = 1; this.dist = 3; this.underfoot = 'grass'; this.lean = 0; this.roll = 0; this.land_ = 0; this.fell = 0; this.camPos = new THREE.Vector3(); this.dir = new THREE.Vector3(0, 0, -1); this.eye = new THREE.Vector3(); this.canRun = true; this.slow = 1; this.gn = new THREE.Vector3(0, 1, 0);
  }
  place(x, y, z, yaw = this.yaw) { this.pos.set(x, y + .02, z); this.old.copy(this.pos); this.show.copy(this.pos); this.vel.set(0, 0, 0); this.ey = this.pos.y; this.yaw = this.face = yaw; this.pitch = 0; this.sync(); this.vault = null; this.fell = 0; }
  sync() { this.body.setTranslation({ x: this.pos.x, y: this.pos.y + this.hh + this.r, z: this.pos.z }, true); }
  solid(on) { this.col.setEnabled(on); }
  // mouse: turn the head
  look(dt) {
    const I = this.g.input, s = .0021 * I.sens * lerp(1, .42 / (this.zoom > 1.5 ? this.zoom * .5 : 1), this.aim); this.yaw = wrap(this.yaw - I.mx * s); this.pitch = cl(this.pitch - I.my * s * (I.invert ? -1 : 1), -1.45, 1.42);
    this.kickV += (-this.kick * 90 - this.kickV * 15) * dt; this.kick += this.kickV * dt; this.shake = Math.max(0, this.shake - dt * 1.6); this.aim = damp(this.aim, this.aimTo, 11, dt);
  }
  height(h) { if (this.crouch === (h < 1)) return true; if (h === 1) { const up = this.g.phys.ray({ x: this.pos.x, y: this.pos.y + 1.0, z: this.pos.z }, { x: 0, y: 1, z: 0 }, .82, SOLID & ~GR.ground, this.col); if (up) return false; } this.crouch = h < 1; this.hh = this.crouch ? .27 : .61; this.col.setHalfHeight(this.hh); this.sync(); return true; }
  step(dt) {
    this.old.copy(this.pos); if (this.mode !== 'foot') { this.speed = 0; this.noise = 0; return; }
    const I = this.g.input, P = this.pos, L = this.g.world.land, busy = this.g.busy(); let f = 0, s = 0, run = false, walk = false; if (!busy) { f = I.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']); s = I.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']); run = I.is('ShiftLeft', 'ShiftRight') && f > 0; walk = I.is('AltLeft', 'AltRight'); if (I.tap('KeyC', 'ControlLeft') && !this.swim) this.height(this.crouch ? 1 : .6); }
    if (this.vault) return this.vaulting(dt); const len = Math.hypot(f, s) || 1; f /= len; s /= len; const mv = f || s;
    const lv = L.water(P.x, P.z); this.depth = lv === null ? 0 : lv - P.y; const wasSwim = this.swim; this.swim = this.depth > (this.swim ? 1.12 : 1.28); if (this.swim && !wasSwim) { this.height(1); this.g.onSplash?.(P, Math.abs(this.vel.y)); }
    if (this.stam <= 0) this.canRun = false; if (this.stam > .25) this.canRun = true; run = run && this.canRun && !this.aimTo; if (run && mv && this.crouch) this.height(1); const running = run && mv && !this.crouch; this.stam = cl(this.stam + dt * (running ? -.062 : mv ? .10 : .17), 0, 1); this.running = running;
    let sp = this.swim ? (running ? 2.3 : 1.6) : this.crouch ? 1.55 : running ? 6.3 : walk || this.aimTo ? 1.7 : 3.45; if (!this.swim && this.depth > .1) sp *= cl(1 - this.depth * .55, .35, 1); const kind = this.underfoot; if (kind === 'mud') sp *= .82; else if (kind === 'soil') sp *= .9; sp *= this.slow; if (f < 0) sp *= .72;
    const c = Math.cos(this.yaw), n = Math.sin(this.yaw), wx = (s * c - f * n) * sp, wz = (-s * n - f * c) * sp, V = this.vel, k = this.swim ? 3 : this.ground ? (mv ? 11 : 14) : 1.6; V.x += (wx - V.x) * Math.min(1, dt * k); V.z += (wz - V.z) * Math.min(1, dt * k);
    // ladders: walk into one to climb
    let up = null; this.off = Math.max(0, (this.off || 0) - dt); if (!this.off) for (const l of this.ladders) { const dx = P.x - l.x, dz = P.z - l.z; if (dx * dx + dz * dz < (this.ladder === l ? .9 : .42) && P.y > l.y0 - .4 && P.y < l.y1 + .1) { const to = wx * l.nx + wz * l.nz; if (this.ladder === l || to > .5 || !this.ground && P.y > l.y0 + .5) up = l; } } if (up && this.ground && P.y < up.y0 + .3 && wx * up.nx + wz * up.nz < .3) up = null; this.ladder = up;
    if (up) { const to = wx * up.nx + wz * up.nz; V.y = to > .3 ? 1.9 : to < -.3 ? -2.1 : 0; V.x = (up.x - P.x) * 5; V.z = (up.z - P.z) * 5; if (P.y > up.y1 - .05 && to > .3) { this.off = .7; this.ladder = up = null; V.x = wx; V.z = wz; V.y = 1.2; } if (up && !busy && I.tap('Space')) { this.off = .5; this.ladder = null; V.y = 1.5; V.x = -up.nx * 2.4; V.z = -up.nz * 2.4; } }
    else if (this.swim) { const want = lv - 1.42; V.y += ((want - P.y) * 5 - V.y) * Math.min(1, dt * 5); if (!busy && I.is('Space')) V.y = Math.max(V.y, 1.2); }
    else { V.y -= 13.5 * dt; if (this.ground && !busy && I.tap('Space')) { if (!this.tryVault(-n, -c)) { if (this.crouch) this.height(1); else if (this.stam > .05) { V.y = 4.75; this.ground = false; this.stam -= .05; this.air = .2; this.g.onJump?.(); } } } }
    V.y = Math.max(V.y, -32); const want = { x: V.x * dt, y: V.y * dt, z: V.z * dt }; const cc = this.ctl, N = this.gn; if (this.ground && V.y <= 0 && !up && !this.swim && N.y < .999 && N.y > .6) { const h = Math.hypot(want.x, want.z), d = want.x * N.x + want.z * N.z; if (h > 1e-5) { let x = want.x - N.x * d, y = -N.y * d, z = want.z - N.z * d; const k = h / Math.hypot(x, y, z) * (y > 0 ? lerp(1, .80, (1 - N.y) * 2.5) : 1); want.x = x * k; want.y = y * k - .002; want.z = z * k; } } if (V.y > .5 && !up) { cc.disableSnapToGround(); } else cc.enableSnapToGround(.30);
    this.sync(); cc.computeColliderMovement(this.col, want, undefined, grp(GR.player, SOLID)); const m = cc.computedMovement(), g = cc.computedGrounded(); const was = this.ground, vy = V.y; N.set(0, 1, 0); for (let i = cc.numComputedCollisions() - 1; i >= 0; i--) { const n = cc.computedCollision(i)?.normal1; if (n && n.y > .6 && n.y < N.y) N.set(n.x, n.y, n.z); } P.x += m.x; P.y += m.y; P.z += m.z;
    if (V.y > 0 && m.y < want.y * .4 && !up) V.y = 0; const hx = m.x / dt, hz = m.z / dt; if (N.y > .97 && Math.hypot(hx, hz) < Math.hypot(V.x, V.z) * .7) { V.x = lerp(V.x, hx, .4); V.z = lerp(V.z, hz, .4); }
    const gy = L.y(P.x, P.z); if (P.y < gy - .6 && !this.g.phys.holes.some(h => { v.set(P.x, 0, P.z).applyMatrix4(h.m); return v.x > h.h[0] - .1 && v.x < h.h[2] + .1 && v.z > h.h[1] - .1 && v.z < h.h[3] + .1; })) { P.y = gy + .05; V.y = 0; }
    this.ground = g || this.swim; if (g && V.y < 0) { if (!was && vy < -4) { this.land_ = cl(-vy / 9, 0, 1); this.g.onLand?.(-vy); } V.y = -.2; } this.air = this.ground ? 0 : this.air + dt; this.sync();
    this.speed = Math.hypot(hx, hz); this.noise = this.speed < .3 ? 1.5 : this.crouch ? 3.2 : running ? 30 : this.speed < 2.2 ? 8 : 16;
    if (this.ground && !this.swim && this.speed > .4) { this.stride += this.speed * dt / (running ? 1.75 : this.speed > 2.4 ? 1.30 : this.crouch ? .70 : .78); if (this.stride >= 1) { this.stride -= 1; this.foot ^= 1; this.under(); this.g.onStep?.(this.underfoot, this.crouch ? .3 : running ? 1 : this.speed > 2.4 ? .7 : .45, this.foot); } } else if (this.swim && this.speed > .5) { this.stride += dt * 1.1; if (this.stride >= 1) { this.stride -= 1; this.g.onStroke?.(); } }
    if (mv) { const want = this.first || this.aimTo ? this.yaw : Math.atan2(-hx, -hz); this.face += wrap(want - this.face) * Math.min(1, dt * 11); } else if (this.first || this.aimTo) this.face += wrap(this.yaw - this.face) * Math.min(1, dt * (Math.abs(wrap(this.yaw - this.face)) > .9 ? 8 : 0)); this.moveF = f; this.moveS = s;
  }
  under() { const P = this.pos, h = this.g.phys.ray({ x: P.x, y: P.y + .3, z: P.z }, { x: 0, y: -1, z: 0 }, .9, SOLID & ~GR.tree, this.col); this.on = h ? h.info : null; this.underfoot = (h && this.g.ground.floor(h.info, this.g.world.buildings.room, P.y)) || (this.depth > .06 ? 'water' : this.g.ground.at(P.x, P.z)); return this.underfoot; }
  tryVault(dx, dz) {
    const p = this.pos, P = this.g.phys, m = GR.thin | GR.wall | GR.door | GR.car, a = P.ray({ x: p.x, y: p.y + .55, z: p.z }, { x: dx, y: 0, z: dz }, .95, m, this.col); if (!a) return false; if (a.info?.kind === 'door') return false; const t = a.t;
    if (P.ray({ x: p.x, y: p.y + 1.55, z: p.z }, { x: dx, y: 0, z: dz }, t + 1.0, m, this.col)) return false; const to = v.set(p.x + dx * (t + .75), 0, p.z + dz * (t + .75)), f = P.floor(to.x, p.y + 1.6, to.z, 0, 4), top = P.floor(p.x + dx * (t + .12), p.y + 1.6, p.z + dz * (t + .12), 0, 3); if (f > p.y + 1.5 || P.ray({ x: to.x, y: f + .4, z: to.z }, { x: 0, y: 1, z: 0 }, 1.3, m, this.col)) return false;
    this.vault = { t: 0, len: .62, a: p.clone(), b: new THREE.Vector3(to.x, Math.max(f, p.y - 2) + .03, to.z), top: Math.max(top, f, p.y) + .12, d: [dx, dz] }; this.g.onVault?.(); this.stam = Math.max(0, this.stam - .06); return true;
  }
  vaulting(dt) { const q = this.vault; q.t += dt / q.len; const t = Math.min(1, q.t), e = t * t * (3 - 2 * t); this.pos.lerpVectors(q.a, q.b, e); const h = q.top - .35 - lerp(q.a.y, q.b.y, .5); this.pos.y = lerp(q.a.y, q.b.y, e) + Math.max(0, h) * Math.sin(Math.PI * Math.min(1, t * 1.02)); this.sync(); this.ground = true; if (t >= 1) { this.vault = null; this.vel.set(q.d[0] * 2, 0, q.d[1] * 2); } }
  // where the picture is taken from. a is how far we are between two physics steps
  camera(dt, a, cam) {
    const g = this.g, P = this.show.lerpVectors(this.old, this.pos, a), foot = this.mode === 'foot'; this.high = damp(this.high, this.crouch ? 0 : 1, 9, dt); this.land_ = damp(this.land_, 0, 5, dt);
    this.ey = this.ground && !this.vault && Math.abs(P.y - this.ey) < .6 ? damp(this.ey, P.y, 16, dt) : P.y; const eyeH = this.swim ? 1.55 : lerp(.98, 1.63, this.high), sp = this.ground ? this.speed : 0; this.bob = damp(this.bob, cl(sp / 5, 0, 1.15) * (g.set?.bob ?? 1), 7, dt); const ph = (this.stride + this.foot) * Math.PI; const by = -Math.abs(Math.cos(ph)) * .042 * this.bob + .02 * this.bob, bx = Math.sin(ph) * .020 * this.bob;
    const t = g.time * 17, sh = this.shake * this.shake, sx = (Math.sin(t * 1.3) + Math.sin(t * 2.7)) * .012 * sh, sy = (Math.sin(t * 1.7 + 1) + Math.sin(t * 3.1)) * .012 * sh, breathe = Math.sin(g.time * 1.5) * .0022 * (1 + 2 * (1 - this.stam)) * this.aim;
    const yaw = this.yaw + sx + this.kickY * this.kick, pitch = cl(this.pitch + this.kick + sy + breathe, -1.5, 1.5); this.dir.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    this.eye.set(P.x + rx * bx, this.ey + eyeH + by - this.land_ * .22, P.z + rz * bx); if (g.eyeAt) g.eyeAt(this.eye, a);
    if (this.first || this.mode === 'car' && g.car?.inside) { this.camPos.copy(this.eye); }
    else {
      const far = this.mode === 'car' ? g.car.camDist : this.mode === 'horse' ? 4.4 : lerp(3.0, 1.28, this.aim), side = foot ? lerp(.40, .52, this.aim) : 0, up = this.mode === 'car' ? g.car.camUp : this.mode === 'horse' ? 2.5 : lerp(1.12, 1.52, this.high) + .10; w.set(P.x, this.ey + up, P.z); if (g.pivotAt) g.pivotAt(w, a);
      const side2 = side ? g.phys.sweepBall(w, { x: rx, y: 0, z: rz }, side, .14, CAMMASK, g.car?.body) : 0; w.x += rx * side2; w.z += rz * side2; v.copy(this.dir).negate(); const free = g.phys.sweepBall(w, v, far, .20, CAMMASK, g.car?.body); this.dist = free < this.dist ? Math.max(free, .15) : damp(this.dist, free, 4, dt); this.camPos.copy(w).addScaledVector(v, Math.max(.15, this.dist - .02)); const gy = g.world.land.y(this.camPos.x, this.camPos.z) + .22; if (this.camPos.y < gy && !g.under?.()) this.camPos.y = gy;
    }
    const fov = (g.set?.fov ?? 70) + (this.running ? 4 * cl(this.speed / 6, 0, 1) : 0); this.fov = damp(this.fov, fov / lerp(1, this.zoom, this.aim), 12, dt); if (Math.abs(cam.fov - this.fov) > .01) { cam.fov = this.fov; cam.updateProjectionMatrix(); } this.roll = damp(this.roll, g.camRoll || 0, 6, dt);
    cam.position.copy(this.camPos); cam.rotation.set(pitch, yaw, this.roll + bx * .10 * this.bob); G.uPlayer.value.set(P.x, P.y, P.z, this.mode === 'car' ? 1.6 : .6);
  }
}
