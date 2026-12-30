// Doors, barn slides, garage doors and gates. They open away from whoever opens them, never cut through anybody,
// give way when somebody leans on them, and stop when a truck or a cow is standing in the way.
import * as THREE from '../../vendor/three.js';
import { R, GR, SOLID, grp } from './physics.js';
import { patch } from '../engine/chunks.js';

const V = THREE.Vector3, Q = THREE.Quaternion, v = new V(), w = new V(), q = new Q(), UP = new V(0, 1, 0), D2R = Math.PI / 180, PI = Math.PI, cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, yawOf = q => 2 * Math.atan2(q.y, q.w);
const GAP = .018, SHOVE = 1.6, BEND = .24;      // how close a door comes to a person, how fast it may move one (metres a second), and how tight the track of a garage door turns
const PACE = { door: [2.1, 9], safe: [1.3, 4], slide: [.74, 2.4], roll: [.68, 2.2], gate: [.95, 3] };      // top speed and how quickly it gets there, in whole openings a second
const STOPS = GR.car | GR.live;
export class Doors {
  constructor(g) {
    this.g = g; g.doors = this; this.list = []; this.h = { d: 9, x: 0, z: 0 }; this.at_ = { x: 0, y: 0, z: 0 }; this.rot = { x: 0, y: 0, z: 0, w: 1 };
    for (const b of g.world.buildings.list) for (const n in b.parts) { const p = b.parts[n]; if (p.body && /^(door|slide|roll)$/.test(p.kind)) this.take(p, p.kind, b.root.quaternion); }
    for (const G_ of g.world.scenery.gates) { G_.open = 98; G_.axis = UP; this.take(G_, 'gate', new Q()); }
  }
  // f is where it stands: 0 shut, 1 open its own way, below 0 open the other way. t, to and dir are the same for the rest of the game to read and set
  take(p, kind, turn) {
    const g = p.g, home = new V(), r0 = kind === 'gate' ? g.quaternion.clone() : new Q(), D = p.D = { p, kind, body: p.body, r0, home, yaw: yawOf(turn) + yawOf(r0), ang: (kind === 'door' || kind === 'gate' ? p.open : 0) * D2R, run: null, f: 0, f0: 0, v: 0, wait: 0, seen: null, cols: [], two: false, back: 1, reach: 0, safe: /safe/.test(p.lock || ''), loud: 0 };
    if (kind === 'gate') home.copy(g.position); else home.copy(p.home).applyMatrix4(p.b.root.matrixWorld); if (kind === 'slide') D.run = p.axis.clone().multiplyScalar(p.open).applyQuaternion(turn);
    for (let i = 0; i < p.body.numColliders(); i++) { const k = p.body.collider(i), e = k.shape.halfExtents, t = k.translationWrtParent(), side = Math.abs(Math.sin(yawOf(k.rotationWrtParent()))) > .7, hx = side ? e.z : e.x, hz = side ? e.x : e.z; D.cols.push({ k, e: { ...e }, x: t.x, y: t.y, z: t.z, hx, hy: e.y, hz, s: new R.Cuboid(Math.max(.01, hx - .01), Math.max(.01, e.y - .03), Math.max(.01, hz - .01)) }); D.reach = Math.max(D.reach, Math.hypot(Math.abs(t.x) + hx, Math.abs(t.z) + hz) + .9); } if (D.run) D.reach += Math.abs(p.open);
    if (kind === 'gate') D.two = true; else if (kind === 'door' && !D.safe) { const c = p.box.getCenter(new V()), s = p.box.getSize(new V()), k = D.cols[0]; D.two = Math.abs(s.x < s.z ? c.x : c.z) < .012 || !!k && Math.abs(k.hx < k.hz ? k.x : k.z) < .012; }      // hung in the middle of its frame, so it can swing through
    const a = p.t || 0; if (kind === 'slide') D.f = a * a * (3 - 2 * a); else D.f = a; p.dir ||= 1; p.t = p.to = p.t0 = D.f0 = D.f; if (kind === 'roll') this.sections(D); this.list.push(D); this.rest(D);
  }
  // put it somewhere at once: v from -1 to 1
  set(p, x) { const D = p.D; if (!D) { p.t = p.to = Math.abs(x); return false; } x = cl(+x || 0, -1, 1); if (x < 0) { if (D.two) this.ways(D); if (!D.two) x = -x; } p.dir = x < 0 ? -1 : 1; p.t = p.to = Math.abs(x); D.f = D.f0 = x < 0 ? x * D.back : x; D.v = D.wait = 0; this.rest(D); return true; }
  // the number that says where it stands, for the save
  get(p) { return p.D && p.dir < 0 ? -p.to : +p.to; }
  rest(D) { this.draw(D, D.f); this.shape(D, D.f); this.spot(D, D.f); D.body.setTranslation(this.at_, true); D.body.setRotation(this.rot, true); }
  // ---- where it is when it stands at f
  spot(D, f) { const a = (D.yaw + D.ang * f) / 2, t = this.at_; t.x = D.home.x; t.y = D.home.y; t.z = D.home.z; if (D.run) { t.x += D.run.x * f; t.y += D.run.y * f; t.z += D.run.z * f; } this.rot.y = Math.sin(a); this.rot.w = Math.cos(a); }
  middle(D, k, f, o) { this.spot(D, f); const a = D.yaw + D.ang * f, c = Math.cos(a), s = Math.sin(a), t = this.at_; return o.set(t.x + k.x * c + k.z * s, t.y + k.y, t.z - k.x * s + k.z * c); }
  // a garage door is only as tall as what still hangs in the opening
  fit(D, f) { if (D.kind !== 'roll') return; const k = D.cols[0], h = D.H - f * D.lift; k.on = h > .12; k.hy = Math.max(.02, h / 2); k.y = -k.hy; }
  shape(D, f) { if (D.kind !== 'roll') return; const k = D.cols[0]; this.fit(D, f); k.k.setHalfExtents({ x: k.e.x, y: k.hy, z: k.e.z }); k.k.setTranslationWrtParent({ x: k.x, y: k.y, z: k.z }); k.k.setEnabled(k.on); }
  // the gap between it and the player when it stands at f, and the way out (x, z). Less than nothing means it is inside them
  gap(D, f) {
    this.fit(D, f); const P = this.g.player, r = P.r, h = this.h, a = D.yaw + D.ang * f, c = Math.cos(a), s = Math.sin(a), y0 = P.pos.y, y1 = y0 + 2 * (P.hh + r); h.d = 9;
    for (const k of D.cols) {
      if (k.on === false) continue; this.middle(D, k, f, v); if (v.y - k.hy > y1 - .02 || v.y + k.hy < y0 + .06) continue; const X = P.pos.x - v.x, Z = P.pos.z - v.z, x = X * c - Z * s, z = X * s + Z * c, ex = x - cl(x, -k.hx, k.hx), ez = z - cl(z, -k.hz, k.hz), e = Math.hypot(ex, ez); let d, nx, nz;
      if (e > 1e-5) { d = e - r; nx = ex / e; nz = ez / e; } else if (k.hz - Math.abs(z) < k.hx - Math.abs(x)) { d = Math.abs(z) - k.hz - r; nx = 0; nz = z < 0 ? -1 : 1; } else { d = Math.abs(x) - k.hx - r; nx = x < 0 ? -1 : 1; nz = 0; }
      if (d < h.d) { h.d = d; h.x = nx * c + nz * s; h.z = nz * c - nx * s; } } return h;
  }
  // is a vehicle or a big animal where it wants to go
  stopped(D, f, mask = STOPS) { this.fit(D, f); const W = this.g.phys.w; for (const k of D.cols) { if (k.on === false) continue; this.middle(D, k, f, w); let s = k.s; if (D.kind === 'roll') s = new R.Cuboid(k.hx, Math.max(.02, k.hy - .02), k.hz - .02); if (W.intersectionWithShape({ x: w.x, y: w.y, z: w.z }, this.rot, s, undefined, grp(GR.ALL, mask), undefined, D.body)) return true; } return false; }
  // ---- which way it can swing. Tried once for each door, with a thin board in its place that keeps clear of the frame
  room(D, side) {
    const W = this.g.phys.w, k = D.cols[0], wide = k.hx > k.hz, L = wide ? k.hx : k.hz, m = wide ? k.x : k.z, s = m < 0 ? -1 : 1, near = .22, l = (2 * L - near - .09) / 2, off = s * (near + l), y0 = Math.max(.1, k.y - k.hy), hy = (k.y + k.hy - .08 - y0) / 2, b = new R.Cuboid(wide ? l : .018, hy, wide ? .018 : l), t = { x: wide ? off : k.x, y: y0 + hy, z: wide ? k.z : off };
    let f = .22; for (; f < 1.001; f += .04) { this.middle(D, t, f * side, w); if (W.intersectionWithShape({ x: w.x, y: w.y, z: w.z }, this.rot, b, undefined, grp(GR.ALL, GR.wall | GR.tree), undefined, D.body)) break; } return Math.min(1, f - .04 + (f > 1 ? .04 : 0));
  }
  ways(D) { if (D.tried) return; D.tried = true; const top = Math.min(1, 92 * D2R / Math.abs(D.ang)); D.fore = this.room(D, 1); D.back = Math.min(top, this.room(D, -1)); if (D.back * Math.abs(D.ang) < 74 * D2R) { D.two = false; D.back = 1; } }
  // open away from whoever is asking, if there is room on that side
  aim(p) {
    const D = p.D, P = this.g.player.pos; if (!D || Math.abs(D.f) > .03) return; if (D.two) this.ways(D); if (!D.two) { p.dir = 1; return; } const k = D.cols[0]; this.middle(D, k, 0, v); this.middle(D, k, .15, w); const to = (P.x - v.x) * (w.x - v.x) + (P.z - v.z) * (w.z - v.z), s = to > 0 ? -1 : 1, full = s => [.25, .5, .8].some(f => this.stopped(D, f * s * (s < 0 ? D.back : 1))); p.dir = full(s) && !full(-s) ? -s : s;      // unless a truck or the horse is standing there
  }
  goal(D) { const p = D.p; return p.dir < 0 ? -p.to * D.back : +p.to; }
  // ---- every step
  spots(S) { }
  step(dt) {
    const g = this.g, P = g.player, foot = P.mode === 'foot' && !P.vault && P.col.isEnabled();
    for (const D of this.list) {
      D.f0 = D.f; const p = D.p, by = foot && Math.abs(P.pos.x - D.home.x) < D.reach && Math.abs(P.pos.z - D.home.z) < D.reach && Math.abs(P.pos.y - D.home.y) < 5; let end = this.goal(D); if (D.f === end && !D.v && !by) continue; let f = D.f; const L = end - f, swings = D.ang !== 0;
      if (L) { const [top, acc] = p.speed ? [p.speed, p.speed * 2.5] : PACE[D.safe ? 'safe' : D.kind], s = Math.sign(L), last = top * (end || D.kind !== 'door' ? .08 : .45), want = s * Math.min(top, Math.sqrt(last * last + 2 * acc * Math.abs(L))); D.v += cl(want - D.v, -acc * dt * (D.v * s < 0 || s < 0 ? 3 : 1), acc * dt * (D.v * s < 0 || s > 0 ? 3 : 1) ); D.v = Math.abs(D.v) > top ? Math.sign(D.v) * top : D.v; f += D.v * dt; if ((end - f) * s <= 0) f = end; }
      else if (D.v) { D.v *= Math.exp(-4.5 * dt); if (Math.abs(D.v) < .03) D.v = 0; f += D.v * dt; }      // left to swing on by itself
      D.push = false; if (by && swings && !D.safe) f = this.lean(D, f, L, dt); D.leant = D.push; if (f !== D.f && !L) { f = this.keep(D, f, D.push); p.to = Math.abs(f) / (f < 0 ? D.back : 1); }
      if (f !== D.f && this.stopped(D, f, Math.abs(f) < .06 && !end ? GR.car : STOPS) && !this.stopped(D, D.f)) { f = D.f; D.v = 0; D.wait = 1; } else if (by) f = this.mind(D, f, dt);
      if (D.wait) { D.wait = 0; if (D.kind === 'roll' && p.to < .5) { p.to = 1; g.sound?.at('open_roll', this.mid(D), .5); } }      // a garage door goes back up, the others wait
      if (f === D.f) { this.fit(D, f); continue; } D.f = f; p.t = Math.abs(f) / (f < 0 ? D.back : 1); if (D.kind === 'roll') this.shape(D, f); this.spot(D, f); D.body.setTranslation(this.at_, true); D.body.setRotation(this.rot, true);      // put, not driven: a driven one would drag along whoever touches it
      if (!f && D.f0) { D.v = 0; if (D.loud) g.sound?.at(D.kind === 'gate' || p.snd === 'gate' ? 'clunk' : 'close_door', this.mid(D), .7, p); D.loud = 0; }
    }
  }
  mid(D) { return this.middle(D, D.cols[0], D.f, new V()); }
  // a door pushed by hand stays between its stops. One that swings back by itself stays shut when it reaches its frame
  keep(D, f, by) { const p = D.p; if (D.two) this.ways(D); const lo = D.two ? -D.back : 0; if (!by && (D.f > 0 && f <= .02 || D.f < 0 && f >= -.02) || f <= 0 && !D.two) { D.loud = 1; D.v = 0; return 0; } if (f > 1 || f < lo) { D.v = 0; f = cl(f, lo, 1); } p.dir = f < 0 ? -1 : 1; return f; }
  // somebody walking into one that is neither shut nor wide open takes it along, through the frame to the other side if need be
  lean(D, f, L, dt) {
    D.push = false; const P = this.g.player, a = Math.abs(D.f); if (!D.leant && a < .04 || !L && a > .93) return f; const h = this.gap(D, D.f); if (h.d > .09) return f; const into = -(P.vel.x * h.x + P.vel.z * h.z), go = Math.hypot(P.vel.x, P.vel.z); if (into < .3) return f;
    const x = P.pos.x - h.x * P.r - D.home.x, z = P.pos.z - h.z * P.r - D.home.z, arm = (z * P.vel.x - x * P.vel.z) / go; if (Math.abs(arm) < .03) return f; const s = Math.sign(arm) * Math.sign(D.ang), by = Math.min(go, 3.4) / Math.max(.34, Math.abs(arm)) / Math.abs(D.ang); if (L && s * L < 0) return f; const to = D.f + s * by * dt; D.v = s * Math.max(D.v * s, by); D.push = true; return s > 0 ? Math.max(f, to) : Math.min(f, to);
  }
  // nobody is walked through: near a person it slows down, moves them out of its way, and waits if they have nowhere to go
  mind(D, f, dt) {
    const was = D.f, d0 = this.gap(D, was).d; let h = this.gap(D, f); if (h.d >= GAP) return f; const most = SHOVE * dt, near = h.d < d0 - 1e-4; if (near && D.kind === 'roll') { D.wait = 1; return was; }
    if (near && GAP - h.d > most) { let a = 0, b = 1; for (let i = 0; i < 5; i++) { const m = (a + b) / 2; h = this.gap(D, lerp(was, f, m)); if (GAP - h.d > most) b = m; else a = m; } f = lerp(was, f, a); D.v = (f - was) / dt; h = this.gap(D, f); }
    const need = Math.min(GAP - h.d, .06); if (need < 1e-4) return f; const got = this.shove(D, h.x * need, h.z * need); if (near && need - got > .003) { D.v = 0; return was; } return f;
  }
  shove(D, x, z) { const P = this.g.player, c = P.ctl, b = D.body.handle, X = P.pos.x, Z = P.pos.z; P.sync(); c.computeColliderMovement(P.col, { x, y: 0, z }, undefined, grp(GR.player, SOLID | GR.live), k => k.parent()?.handle !== b); const m = c.computedMovement(); P.pos.x += m.x; if (Math.abs(m.y) < .06) P.pos.y += m.y; P.pos.z += m.z; P.sync(); return Math.hypot(P.pos.x - X, P.pos.z - Z); }
  // ---- drawing, between two steps
  frame(dt, a) { for (const D of this.list) { const f = D.f0 === D.f ? D.f : lerp(D.f0, D.f, a); if (f !== D.seen) this.draw(D, f); } }
  draw(D, f) { const p = D.p; D.seen = f; if (D.run) p.g.position.copy(p.home).addScaledVector(p.axis, p.open * f); else if (D.kind === 'roll') return this.pull(D, f); else p.g.quaternion.copy(D.r0).multiply(q.setFromAxisAngle(p.axis, D.ang * f)); p.g.updateMatrixWorld(true); }
  // ---- garage doors: a row of panels that runs up a track, round a bend and along under the ceiling
  sections(D) {
    const p = D.p, H = D.H = -p.box.min.y, n = H > 2.6 ? 5 : 4, h = H / n, m = p.g.children.filter(e => e.isMesh); D.lift = H + .03; D.inw = new V().crossVectors(p.axis, UP).normalize(); D.pan = [];
    for (let i = 0; i < n; i++) { const o = new THREE.Group(); o.userData.y = -H + i * h; o.userData.h = h; o.userData.lo = 9; o.userData.hi = -99; p.g.add(o); D.pan.push(o); }
    for (const e of m) {
      const g = e.geometry, A = g.attributes.position, I = g.index, by = D.pan.map(() => []); for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2), y = (A.getY(a) + A.getY(b) + A.getY(c)) / 3 * e.scale.y + e.position.y; const j = cl(Math.floor((y + H) / h), 0, n - 1), u = D.pan[j].userData; by[j].push(a, b, c); for (const k of [a, b, c]) { const y = A.getY(k) * e.scale.y + e.position.y; u.lo = Math.min(u.lo, y); u.hi = Math.max(u.hi, y); } }
      by.forEach((l, i) => { if (!l.length) return; const s = new THREE.BufferGeometry(); for (const k in g.attributes) s.setAttribute(k, g.attributes[k]); s.setIndex(l); s.boundingSphere = g.boundingSphere; s.boundingBox = g.boundingBox; const c = new THREE.Mesh(s, e.material); c.position.copy(e.position); c.scale.copy(e.scale); c.castShadow = e.castShadow; c.receiveShadow = e.receiveShadow; c.name = e.name; D.pan[i].add(c); }); p.g.remove(e);
    }
    for (let i = 0; i < n - 1; i++) { const u = D.pan[i].userData, up = D.pan[i + 1].userData.lo + .001; if (up > u.hi && up - u.hi < .05) D.pan[i].scale.y = (up - u.y) / (u.hi - u.y); }      // no daylight between the panels
  }
  // a point s metres up the track: how far in, and how high above the floor
  way(D, s, o) { const H = D.H, b = BEND * PI / 2; if (s <= H) { o[0] = 0; o[1] = s; } else if (s < H + b) { const a = (s - H) / BEND; o[0] = BEND * (1 - Math.cos(a)); o[1] = H + BEND * Math.sin(a); } else { o[0] = BEND + s - H - b; o[1] = H + BEND; } return o; }
  pull(D, f) {
    const p = D.p, up = f * D.lift, A = [0, 0], B = [0, 0]; for (const o of D.pan) { const y = o.userData.y, s = y + D.H + up; this.way(D, s, A); this.way(D, s + o.userData.h, B); const t = Math.atan2(B[0] - A[0], B[1] - A[1]); o.quaternion.setFromAxisAngle(p.axis, t); o.position.copy(D.inw).multiplyScalar(A[0]).setY(A[1] - D.H).sub(v.set(0, y * o.scale.y, 0).applyQuaternion(o.quaternion)); } p.g.updateMatrixWorld(true);
  }
  start() { for (const D of this.list) if (D.kind === 'roll') this.track(D); else if (D.two && D.kind === 'door' && /^(farmhouse|aframe|school)$/.test(D.p.b.name)) this.core(D); }
  // the middle of a house door: no daylight between its panels or round its edge. Panes of glass are left open
  core(D) {
    const p = D.p, b = p.box, wide = b.max.x - b.min.x > b.max.z - b.min.z, k = wide ? 'x' : 'z', cut = [], U = [b.min[k] - .012, b.max[k] + .012], Y = [b.min.y + .004, b.max.y + .012], P = [], I = [];
    for (const m of p.b.glass) if (m.onNode === p.g) { const A = m.geometry.attributes.position; for (const { s, n } of m.geometry.userData.panes) { const u = [], y = []; for (let i = s; i < s + n; i++) { u.push(wide ? A.getX(i) : A.getZ(i)); y.push(A.getY(i)); } const c = [Math.min(...u), Math.max(...u), Math.min(...y), Math.max(...y)]; cut.push(c); U.push(c[0], c[1]); Y.push(c[2], c[3]); } }
    U.sort((a, c) => a - c); Y.sort((a, c) => a - c); for (let i = 1; i < U.length; i++) for (let j = 1; j < Y.length; j++) { const x = (U[i] + U[i - 1]) / 2, y = (Y[j] + Y[j - 1]) / 2; if (U[i] - U[i - 1] < .001 || Y[j] - Y[j - 1] < .001 || cut.some(c => x > c[0] && x < c[1] && y > c[2] && y < c[3])) continue; const n = P.length / 3; for (const [a, c] of [[U[i - 1], Y[j - 1]], [U[i], Y[j - 1]], [U[i], Y[j]], [U[i - 1], Y[j]]]) P.push(wide ? a : 0, c, wide ? 0 : a); I.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.dark ||= patch(new THREE.MeshStandardMaterial({ color: 0x3a342c, roughness: 1, side: THREE.DoubleSide }), 'track', () => { })); m.receiveShadow = true; p.g.add(m); m.updateMatrixWorld(true);
  }
  // the steel a garage door hangs from: a channel on each side, straps up to the ceiling, and the spring over the opening
  track(D) {
    const p = D.p, b = p.b, H = D.H, S = this.steel ||= patch(new THREE.MeshStandardMaterial({ color: 0x8d9092, roughness: .46, metalness: .82, side: THREE.DoubleSide }), 'track', () => { }), side = new V().copy(p.axis).setY(0).normalize(), s_ = p.box.getSize(new V()), W = (Math.abs(side.x) > .5 ? s_.x : s_.z) / 2, G_ = new THREE.Group(), bend = BEND * PI / 2, far = H + bend + H * .96, O = [0, 0], N = [0, 0], put = (x, y, z, o) => o.copy(D.inw).multiplyScalar(x).addScaledVector(side, z).setY(y - H), P = [], I = [], rows = [], SEC = [[-.014, .050], [-.014, .006], [.032, .006], [.032, .050]];
    for (let s = .03; s < far; s += s > H - .05 && s < H + bend + .02 ? .045 : .3) rows.push(s); rows.push(far);
    for (const e of [-1, 1]) { const base = P.length / 3; rows.forEach((s, i) => { this.way(D, s - .01, O); this.way(D, s + .01, N); const tx = N[0] - O[0], ty = N[1] - O[1], l = Math.hypot(tx, ty) || 1; this.way(D, s, O); for (const [a, d] of SEC) { put(O[0] + ty / l * a, O[1] - tx / l * a, e * (W + d), v); P.push(v.x, v.y, v.z); } if (i) for (let k = 0; k < 3; k++) { const a = base + (i - 1) * 4 + k, c = base + i * 4 + k; I.push(a, a + 1, c, c, a + 1, c + 1); } }); }
    const g = new THREE.BufferGeometry(), add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, S); put(x, y, z, m.position); m.receiveShadow = true; G_.add(m); return m; }; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); add(g, 0, H, 0);
    const wide = Math.abs(side.x) > .5, box = (x, y, z) => new THREE.BoxGeometry(wide ? z : x, y, wide ? x : z), rod = (r, l) => { const c = new THREE.CylinderGeometry(r, r, l, 12); if (wide) c.rotateZ(PI / 2); else c.rotateX(PI / 2); return c; };
    const run = BEND + H * .9; for (const e of [-1, 1]) { put(run, H + BEND + .05, e * (W + .03), v).add(p.home).applyMatrix4(b.root.matrixWorld); const h = this.g.phys.ray({ x: v.x, y: v.y, z: v.z }, UP, 4, GR.wall), L = h ? h.t + .05 : 0; if (L > .06 && L < 3.4) { add(box(.034, L, .004), run, H + BEND + .03 + L / 2, e * (W + .056)); add(box(.034, .004, .05), run, H + BEND + .034, e * (W + .032)); } }
    add(rod(.0125, 2 * W + .14), .072, H + .30, 0); add(rod(.027, W * .72), .072, H + .30, -W * .30).material = this.spring ||= patch(new THREE.MeshStandardMaterial({ color: 0x2b2a2a, roughness: .5, metalness: .7 }), 'track', () => { }); for (const e of [-1, 1]) add(rod(.048, .04), .072, H + .30, e * (W + .02)); add(box(.05, .11, .05), .03, H + .30, .04);
    G_.position.copy(p.home); G_.traverse(o => { o.matrixAutoUpdate = true; }); b.root.add(G_); G_.updateMatrixWorld(true); D.G = G_;
  }
}
