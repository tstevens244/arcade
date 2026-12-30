// Everything solid: ground, walls, trees, fences, vehicles. Pieces of ground and tree trunks are made near whatever moves and dropped behind it.
import * as THREE from '../../vendor/three.js';
import * as RAP from '../../vendor/rapier.js';
export const R = RAP.default || RAP;
export const GR = { ground: 1, wall: 2, thin: 4, tree: 8, car: 16, player: 32, loose: 64, live: 128, door: 256, edge: 512, ALL: 0xffff };
export const grp = (m, f = GR.ALL) => ((m & 0xffff) << 16 | (f & 0xffff)) >>> 0;
export const SOLID = GR.ground | GR.wall | GR.thin | GR.tree | GR.car | GR.door | GR.loose | GR.edge;      // what a person bumps into
export const SHOT = GR.ground | GR.wall | GR.tree | GR.car | GR.door | GR.loose;                 // what stops a bullet; fences let it through
const T = 24;                                                                                    // size of a piece of ground
const V = (x, y, z) => ({ x, y, z }), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), v4 = new THREE.Vector3(), LAND = { kind: 'ground' }, IDX = (() => { const a = new Uint32Array(T * T * 6); let n = 0; for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const k = j * (T + 1) + i; a.set([k, k + T + 1, k + 1, k + 1, k + T + 1, k + T + 2], n); n += 6; } return a; })();

export class Physics {
  static async start(land) { await R.init(); return new Physics(land); }
  constructor(land) {
    this.land = land; const w = this.w = new R.World(V(0, -9.81, 0)); w.timestep = 1 / 60; this.ground = w.createRigidBody(R.RigidBodyDesc.fixed()); this.tiles = new Map(); this.tr = new Map(); this.info = new Map(); this.holes = []; this.t = 0; this.trees = null; this.buf = [];
    this.hit = { t: 0, p: new THREE.Vector3(), n: new THREE.Vector3(), col: null, info: null }; this.ray_ = new R.Ray(V(0, 0, 0), V(0, 0, 1));
  }
  // ---- things that never move
  addBuilding(b) {
    const o = b.root, q = o.quaternion, f = this.w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(o.position.x, o.position.y, o.position.z).setRotation(q)); b.body = f; const by = {};
    for (const c of b.meta.cols) {
      const [x, y, z, hx, hy, hz, a, e, g, w, kind, node] = c, part = node ? b.parts[node] : null; if (part && !SWING[part.kind]) continue; let body = f;
      if (part) { body = by[node]; if (!body) { body = by[node] = this.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()); part.body = body; const sync = p => { p.g.getWorldPosition(v3); p.g.getWorldQuaternion(q4); body.setTranslation(v3, true); body.setRotation(q4, true); }; const old = part.onMove; part.onMove = p => { sync(p); old && old(p); }; sync(part); } }
      const d = R.ColliderDesc.cuboid(Math.max(hx, .012), Math.max(hy, .012), Math.max(hz, .012)).setTranslation(x, y, z).setRotation({ x: a, y: e, z: g, w }).setCollisionGroups(grp(part && part.kind !== 'weak' ? GR.door : GR.wall)).setFriction(.8); const k = this.w.createCollider(d, body); this.info.set(k.handle, { kind: kind || 'wall', b, part });
    }
    for (const h of b.meta.hole || []) this.holes.push({ m: b.inv, h });
  }
  addWalls(list) { for (const [x1, z1, x2, z2, y1, y2, h, kind] of list) { const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz), e = new THREE.Euler(0, Math.atan2(-dz, dx), Math.atan2(y2 - y1, L), 'YXZ'); q4.setFromEuler(e); const k = this.w.createCollider(R.ColliderDesc.cuboid(Math.hypot(L, y2 - y1) / 2 + .02, h / 2, .05).setTranslation((x1 + x2) / 2, (y1 + y2) / 2 + h / 2, (z1 + z2) / 2).setRotation(q4).setCollisionGroups(grp(GR.thin)).setFriction(.3), this.ground); this.info.set(k.handle, { kind: 'fence', fence: kind, h }); } }
  addSolids(list) { for (const s of list) this.addSolid(s); }
  addSolid(s) { s.m.decompose(v3, q4, s3); const c = s.box.getCenter(new THREE.Vector3()).multiply(s3).applyQuaternion(q4).add(v3), h = s.box.getSize(new THREE.Vector3()).multiply(s3).multiplyScalar(.5), k = this.w.createCollider(R.ColliderDesc.cuboid(Math.max(.02, h.x), Math.max(.02, h.y), Math.max(.02, h.z)).setTranslation(c.x, c.y, c.z).setRotation(q4).setCollisionGroups(grp(GR.wall)).setFriction(.8), this.ground); this.info.set(k.handle, { kind: 'prop', name: s.name, s }); s.col = k; return k; }
  addGate(g) {
    const body = this.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()), sync = () => { g.g.getWorldPosition(v3); g.g.getWorldQuaternion(q4); body.setTranslation(v3, true); body.setRotation(q4, true); }; const k = this.w.createCollider(R.ColliderDesc.cuboid(g.len / 2, .6, .05).setTranslation(g.len / 2, .7, 0).setCollisionGroups(grp(GR.door)), body); this.info.set(k.handle, { kind: 'gate', g }); g.body = body; const old = g.onMove; g.onMove = x => { sync(); old && old(x); }; sync();
  }
  // a piece of a building that is no longer in the way
  dropPart(p) { const b = p.body; if (!b) return; for (let i = b.numColliders() - 1; i >= 0; i--) this.info.delete(b.collider(i).handle); this.w.removeRigidBody(b); p.body = null; p.onMove = null; }
  remove(col) { if (!col) return; this.info.delete(col.handle); this.w.removeCollider(col, true); }
  // ---- ground and trunks near the things that move: spots is a list of [x, z, ground reach, tree reach]
  near(spots, dt) {
    this.t += dt; const now = this.t;
    for (const [x, z, r, tr] of spots) {
      for (let j = Math.floor((z - r) / T); j <= Math.floor((z + r) / T); j++) for (let i = Math.floor((x - r) / T); i <= Math.floor((x + r) / T); i++) { const k = i + j * 1000; let t = this.tiles.get(k); if (!t) this.tiles.set(k, t = { c: this.tile(i, j) }); t.t = now; }
      if (this.trees && tr) for (const t of this.trees.around(x, z, tr, this.buf)) { let e = this.tr.get(t); if (!e) { if (t.r < .05) continue; const h = Math.min(6, t.sh.h * t.s * .8), c = this.w.createCollider(R.ColliderDesc.cylinder(h / 2 + .4, t.r * .92).setTranslation(t.x, t.y + h / 2 - .4, t.z).setCollisionGroups(grp(GR.tree)).setFriction(.5), this.ground); this.info.set(c.handle, { kind: 'tree', tree: t }); this.tr.set(t, e = { c }); } e.t = now; }
    }
    if ((this.sweep = (this.sweep || 0) + dt) > 2) { this.sweep = 0; for (const [k, t] of this.tiles) if (now - t.t > 4) { this.remove(t.c); this.tiles.delete(k); } for (const [k, t] of this.tr) if (now - t.t > 4) { this.remove(t.c); this.tr.delete(k); } }
  }
  tile(i, j) {
    const P = new Float32Array((T + 1) * (T + 1) * 3), L = this.land; let n = 0; for (let b = 0; b <= T; b++) for (let a = 0; a <= T; a++) { const x = i * T + a, z = j * T + b; P[n++] = x; P[n++] = L.y(x, z); P[n++] = z; }
    let I = IDX; const cx = (i + .5) * T, cz = (j + .5) * T, H = this.holes.filter(h => { v3.set(cx, 0, cz).applyMatrix4(h.m); return v3.x > h.h[0] - T && v3.x < h.h[2] + T && v3.z > h.h[1] - T && v3.z < h.h[3] + T; });
    if (H.length) { const o = []; for (let k = 0; k < IDX.length; k += 3) { const a = IDX[k] * 3, b = IDX[k + 1] * 3, c = IDX[k + 2] * 3; v3.set((P[a] + P[b] + P[c]) / 3, 0, (P[a + 2] + P[b + 2] + P[c + 2]) / 3); const x = v3.x, z = v3.z; if (H.some(h => { v3.set(x, 0, z).applyMatrix4(h.m); return v3.x > h.h[0] && v3.x < h.h[2] && v3.z > h.h[1] && v3.z < h.h[3]; })) continue; o.push(IDX[k], IDX[k + 1], IDX[k + 2]); } I = new Uint32Array(o); }
    const c = this.w.createCollider(R.ColliderDesc.trimesh(P, I, R.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(grp(GR.ground)).setFriction(1), this.ground); this.info.set(c.handle, { kind: 'ground' }); return c;
  }
  // ---- questions
  ray(o, d, max, mask = SHOT, skip = null, body = null, test = undefined) {
    const r = this.ray_; r.origin.x = o.x; r.origin.y = o.y; r.origin.z = o.z; r.dir.x = d.x; r.dir.y = d.y; r.dir.z = d.z; const h = this.w.castRayAndGetNormal(r, max, true, undefined, grp(GR.ALL, mask), skip || undefined, body || undefined, test); if (!h) return null;
    const e = this.hit; e.t = h.timeOfImpact; e.p.set(o.x + d.x * e.t, o.y + d.y * e.t, o.z + d.z * e.t); e.n.set(h.normal.x, h.normal.y, h.normal.z); e.col = h.collider; e.info = this.info.get(h.collider.handle) || null; return e;
  }
  sweepBall(o, d, max, r, mask = SOLID, body = null) { const h = this.w.castShape(o, { x: 0, y: 0, z: 0, w: 1 }, d, new R.Ball(r), 0, max, true, undefined, grp(GR.ALL, mask), undefined, body || undefined); return h ? h.time_of_impact ?? h.timeOfImpact ?? h.toi : max; }
  // the land and the trunks along a long line, worked out without colliders, since those are only made close to things that move
  along(o, d, max) {
    const L = this.land, G_ = this.far_ ||= { t: 0, n: new THREE.Vector3(0, 1, 0), info: null }, H = Math.hypot(d.x, d.z) || 1e-6; let best = max, hit = null, pt = 0, ph = o.y - L.y(o.x, o.z); if (ph > -.2) for (let t = Math.min(1, max); ; t = Math.min(max, t + Math.min(3, .8 + t * .02))) { const h = o.y + d.y * t - L.y(o.x + d.x * t, o.z + d.z * t); if (h < 0) { best = pt + (t - pt) * Math.max(0, ph) / Math.max(1e-6, Math.max(0, ph) - h); hit = LAND; break; } if (t >= max) break; pt = t; ph = h; }
    if (this.trees) for (let c = 0; c < best * H + 9; c += 13) { const cx = o.x + d.x / H * c, cz = o.z + d.z / H * c; for (const t of this.trees.around(cx, cz, 9.4, this.buf2 ||= [])) { if (t.r < .05 || t.down) continue; const x = t.x - o.x, z = t.z - o.z, a = (x * d.x + z * d.z) / (H * H); if (a < 0 || a > best) continue; const r = t.r * .92, e = (x - d.x * a) ** 2 + (z - d.z * a) ** 2; if (e > r * r) continue; const s = a - Math.sqrt(r * r - e) / H, y = o.y + d.y * s; if (s < .02 || s >= best || y > t.y + Math.min(6, t.sh.h * t.s * .8) || y < t.y - .5) continue; best = s; hit = { kind: 'tree', tree: t }; G_.n.set(-(x - d.x * s), 0, -(z - d.z * s)).normalize(); } }
    if (!hit) return null; if (hit === LAND) G_.n.set(L.y(o.x + d.x * best - .5, o.z + d.z * best) - L.y(o.x + d.x * best + .5, o.z + d.z * best), 1, L.y(o.x + d.x * best, o.z + d.z * best - .5) - L.y(o.x + d.x * best, o.z + d.z * best + .5)).normalize(); G_.t = best; G_.info = hit; return G_;
  }
  // can one point see another, trees and hills included
  sees(a, b) { const d = v4.subVectors(b, a), D = d.length(); if (D < .5) return true; d.multiplyScalar(1 / D); const h = this.ray(a, d, D - .3, GR.wall | GR.door | GR.car); if (h) return false; return !this.along(a, d, D - .4); }
  // height of whatever is underfoot, floors included
  floor(x, y, z, up = .6, down = 40, body = null) { const h = this.ray({ x, y: y + up, z }, { x: 0, y: -1, z: 0 }, up + down, GR.ground | GR.wall | GR.door, null, body); return h ? h.p.y : this.land.y(x, z); }
  step() { this.w.step(); }
}
const SWING = { door: 1, slide: 1, roll: 1, weak: 1, lid: 0, cover: 0 };
