// Window glass. A shot goes through a pane, leaves a hole with cracks around it, and after a few the whole pane comes down.
import * as THREE from '../../vendor/three.js';
const V = THREE.Vector3, M = new THREE.Matrix4(), lo = new V(), ld = new V(), q = new V(), a = new V(), b = new V(), c = new V(), n_ = new V(), w = new V(), cl = (v, a_, b_) => Math.min(b_, Math.max(a_, v)), rnd = (x, y) => x + Math.random() * (y - x);
export class Panes {
  constructor(g) { this.g = g; this.told = -9; }
  // every pane between o and o + d * max, nearest first
  hit(o, d, max) {
    const g = this.g, L = []; for (const B of g.world.buildings.list) { const t = cl(w.subVectors(B.centre, o).dot(d), 0, max); if (w.copy(o).addScaledVector(d, t).distanceTo(B.centre) < B.rad + 1) for (const m of B.glass) this.mesh(m, o, d, max, L, B); }
    for (const k of g.cars.list) { if (k.gone || !k.glass) continue; const t = cl(w.subVectors(k.p1, o).dot(d), 0, max); if (w.copy(o).addScaledVector(d, t).distanceTo(k.p1) < 5) for (const m of k.glass) this.mesh(m, o, d, max, L, null); } return L.sort((x, y) => x.t - y.t);
  }
  mesh(m, o, d, max, L, B) {
    const A = m.geometry.attributes.position, T = m.geometry.userData.panes; if (!T) return; M.copy(m.onNode.matrixWorld); const R = M.clone().invert(); lo.copy(o).applyMatrix4(R); ld.copy(d).transformDirection(R);
    for (const P of T) {
      if (P.out || P.kind === 'screen' || P.kind === 'lamp') continue; a.fromBufferAttribute(A, P.s); b.fromBufferAttribute(A, P.s + 1).sub(a); c.fromBufferAttribute(A, P.s + P.n - 1).sub(a); n_.crossVectors(b, c).normalize(); const k = n_.dot(ld); if (Math.abs(k) < 1e-4) continue; const t = n_.dot(w.subVectors(a, lo)) / k; if (t < 0 || t > max) continue; q.copy(lo).addScaledVector(ld, t); let in_ = true;
      for (let i = 0; i < P.n && in_; i++) { a.fromBufferAttribute(A, P.s + i); b.fromBufferAttribute(A, P.s + (i + 1) % P.n).sub(a); if (w.subVectors(q, a).cross(b).dot(n_) > 1e-5) in_ = false; } if (!in_) continue;
      L.push({ t, p: q.clone().applyMatrix4(M), n: n_.clone().transformDirection(M).multiplyScalar(k > 0 ? -1 : 1), P, m, B });
    }
  }
  // o, d, max: the path of the shot. k: how hard it hits (a pellet is a third of a bullet)
  through(o, d, max, k = 1) {
    const g = this.g, L = this.hit(o, d, max); for (const h of L.slice(0, 5)) {
      const P = h.P, fixed = h.B && h.m.onNode === h.B.root; P.hp = (P.hp ?? 2.4) - k * rnd(.7, 1.3); this.bits(h.p, d, 5 + k * 5); if (P.hp <= 0 && h.B) this.fall(h, d, fixed); else { if (fixed) (P.m ||= []).push(g.fx.mark(h.p, h.n, Math.min(k < .6 ? rnd(.07, .11) : rnd(.15, .23), this.small(h) * .72), Math.random() * 6.28, 7, .95)); this.sound(h.p, 'glass'); } g.tell('glass', h.B && h.B.name, h.p);
    }
  }
  small(h) { const A = h.m.geometry.attributes.position, s = h.P.s; a.fromBufferAttribute(A, s); b.fromBufferAttribute(A, s + 1); c.fromBufferAttribute(A, s + h.P.n - 1); return Math.min(a.distanceTo(b), a.distanceTo(c)); }
  sound(p, n) { const g = this.g; if (g.time - this.told < .06 && n === 'glass') return; this.told = g.time; g.sound?.at(n, p, 1); }
  bits(p, d, n) { const f = this.g.fx; for (let i = 0; i < n; i++) f.shard(p.x + rnd(-.03, .03), p.y + rnd(-.03, .03), p.z + rnd(-.03, .03), d.x * rnd(-1, 3) + rnd(-1, 1), rnd(-.4, 1.4), d.z * rnd(-1, 3) + rnd(-1, 1), rnd(.004, .013)); }
  // the pane comes down: the glass goes, a jagged edge stays in the frame
  fall(h, d, fixed) {
    const g = this.g, P = h.P, A = h.m.geometry.attributes.position, C = []; for (let i = 0; i < P.n; i++) C.push(new V().fromBufferAttribute(A, P.s + i).applyMatrix4(h.m.onNode.matrixWorld)); P.out = 1; for (const id of P.m || []) g.fx.unmark(id); for (let i = 1; i < P.n; i++) A.setXYZ(P.s + i, A.getX(P.s), A.getY(P.s), A.getZ(P.s)); A.needsUpdate = true;
    if (P.n === 4) { const N = cl(Math.round(C[0].distanceTo(C[1]) * C[0].distanceTo(C[3]) * 90), 14, 70); for (let i = 0; i < N; i++) { const u = Math.random(), v = Math.random(); w.copy(C[0]).lerp(C[1], u); q.copy(C[3]).lerp(C[2], u); w.lerp(q, v); g.fx.shard(w.x, w.y, w.z, d.x * rnd(.1, 1.8) + rnd(-.4, .4), rnd(-.6, .4), d.z * rnd(.1, 1.8) + rnd(-.4, .4), rnd(.006, .030)); } if (fixed) g.fx.edge(C); }
    this.sound(h.p, 'glassfall');
  }
}
