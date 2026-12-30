// Fences, gates, poles, bales and everything that stands about the land. Points are [east, north] in metres.
import * as THREE from '../../vendor/three.js';
import { inside, EDGE } from './land.js';

const deg = Math.PI / 180, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ry = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / deg;       // north is up here, so this is already the game's turn
export function resample(p, step) { const o = [p[0]]; let left = step; for (let i = 1; i < p.length; i++) { let a = p[i - 1]; const b = p[i]; let L = dist(a, b); while (L >= left) { const t = left / L; a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; o.push(a); L = dist(a, b); left = step; } left -= L; } if (dist(o.at(-1), p.at(-1)) > .05) o.push(p.at(-1)); return o; }
const cross = (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], k = r[0] * s[1] - r[1] * s[0]; if (Math.abs(k) < 1e-9) return null; const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / k, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / k; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null; };

export const FENCES = [
  { kind: 'vinyl', pts: [[65, 26.3], [30, 26.9], [-9, 27.3]] },
  { kind: 'vinyl', pts: [[34, -50.5], [26.6, -38.5], [19.5, -24.5], [15.2, -19.5]] }, { kind: 'vinyl', pts: [[12.1, -19.5], [-30, -19.5]] },
  { kind: 'pipe', pts: [[-79.3, 12.2], [-91, 11], [-92, -58], [-112, -62], [-113, -95], [-65, -95], [-59, -61], [-58.5, 15], [-63.0, 21.3]], gates: [{ at: [-60.0, -66.5], model: 'gate', open: 0 }, { at: [-92, -24], model: 'gatebrown', open: 0 }] },
  { kind: 'wire', pts: [[-9, 27.6], [-9, 39], [-13.2, 41]], gates: [{ at: [-9, 34], model: 'gate', open: 1 }] }, { kind: 'wire', pts: [[-33.8, 41], [-40, 45], [-86, 47], [-104, 60], [-150, 110], [-196, 168], [-152, 246], [-128, 259], [72, 262]] },
  { kind: 'wire', pts: [[-104, 60], [-96, 40], [-92, 11]] }, { kind: 'wire', pts: [[-196, 168], [-216, 108], [-238, 20], [-250, -100], [-258, -215], [-150, -286], [-13, -291]] }, { kind: 'wire', pts: [[-113, -95], [-160, -100], [-250, -100]], gates: [{ at: [-190, -100], model: 'gate', open: 1 }] },
  { kind: 'old', pts: [[43, 474.5], [-120, 476], [-231, 477]] }, { kind: 'wire', pts: [[95, 352], [250, 350], [402, 346], [398, 210], [392, 104]] },
  { kind: 'wire', pts: [[29, 1180], [-120, 1183], [-352, 1186], [-361, 1296], [-190, 1304], [-118, 1299]] }, { kind: 'wire', pts: [[46, 1196], [150, 1190], [232, 1196], [236, 1290], [60, 1296]] },
];
export class Scenery {
  constructor(land, scatter, wires, models, stage) {
    this.land = land; this.sc = scatter; this.w = wires; this.M = models; this.s = stage; this.gates = []; this.walls = []; this.poles = []; let s = 7; this.R = () => (s = (s * 48271) % 2147483647) / 2147483647;
    const lanes = land.lanes.map(l => ({ ...l, en: l.pts.map(([x, z]) => [x, -z]) })), road = land.road.map(p => [p.x, -p.z]); this.road = road; this.lanes = lanes;
    const off = d => road.map((p, i) => { const a = road[Math.max(0, i - 1)], b = road[Math.min(road.length - 1, i + 1)], l = dist(a, b); return [p[0] + (b[1] - a[1]) / l * d, p[1] - (b[0] - a[0]) / l * d]; });
    const cut = (p, spans) => { const o = []; let c = []; for (const q of resample(p, 2)) { if (spans.some(([a, b]) => q[1] > a && q[1] < b)) { if (c.length > 3) o.push(c); c = []; } else c.push(q); } if (c.length > 3) o.push(c); return o; };
    const sgn = off(1)[0][0] > road[0][0] ? 1 : -1;     // which side is east
    for (const p of cut(off(-9.4 * sgn), [[-68, 29], [-90, -84], [468, 481], [770, 1012], [1160, 1290], [1372, 1600]])) FENCES.push({ kind: 'wire', pts: p, far: 1 }); for (const p of cut(off(9.6 * sgn), [[330, 346], [676, 770], [800, 1010], [1300, 1600]])) FENCES.push({ kind: 'wire', pts: p, far: 1 });
    for (const f of FENCES) this.fence(f); this.lines(off, sgn); this.things(); this.border();
  }
  y(e, n) { return this.land.y(e, -n); }
  // ---- one fence, with a gate wherever a lane runs through it
  fence(f) {
    const P = f.pts, gates = [...(f.gates || [])]; for (const l of this.lanes) for (let i = 1; i < P.length; i++) for (let j = 1; j < l.en.length; j++) { const c = cross(P[i - 1], P[i], l.en[j - 1], l.en[j]); if (c && !gates.some(g => dist(g.at, c) < 5)) gates.push({ at: c, model: f.kind === 'old' ? 'gatered' : 'gate', open: l.name === 'south_drive' || l.name === 'north_drive' || l.name === 'field_gate' || l.name === 'stand_pull' ? -1 : 1 }); }
    let run = resample(P, .5), parts = [[]]; for (const q of run) { if (gates.some(g => dist(g.at, q) < 2.56)) { if (parts.at(-1).length) parts.push([]); } else parts.at(-1).push(q); } parts = parts.filter(p => p.length > 2);
    for (const g of gates) if (g.open >= 0) { let a = null, b = null, da = 9, db = 9; for (const p of parts) for (const q of [p[0], p.at(-1)]) { const d = dist(q, g.at); if (d < da) { b = a; db = da; a = q; da = d; } else if (d < db) { b = q; db = d; } } if (a && b) this.gate(g.model, a, b, g.open); }
    const step = f.kind === 'vinyl' ? 2.44 : f.kind === 'pipe' ? 3 : 4.6;
    for (const p of parts) {
      let L = 0; for (let i = 1; i < p.length; i++) L += dist(p[i - 1], p[i]); const n = Math.max(1, Math.round(L / step)), q = resample(p, L / n - 1e-4).slice(0, n + 1), h = f.kind === 'vinyl' ? 1.4 : f.kind === 'pipe' ? 1.38 : 1.3; if (q.length < 2) continue;
      for (let i = 0; i < q.length; i++) {
        const a = q[i], b = q[i + 1], ya = this.y(...a), r = this.R();
        if (f.kind === 'vinyl' || f.kind === 'pipe') { if (b) { const l = dist(a, b) / (f.kind === 'vinyl' ? 2.44 : 3), yb = this.y(...b), m = new THREE.Matrix4(), dx = (b[0] - a[0]) / dist(a, b), dz = -(b[1] - a[1]) / dist(a, b); m.set(dx * l, 0, -dz, a[0], (yb - ya) / (f.kind === 'vinyl' ? 2.44 : 3), 1, 0, ya, dz * l, 0, dx, -a[1], 0, 0, 0, 1); this.sc.add(f.kind, a[0], ya, -a[1], 0, 1, { m }); } else this.sc.add(f.kind + 'end', a[0], ya, -a[1], ry(q[i - 1], a)); }
        else {
          const old = f.kind === 'old', end = i === 0 || i === q.length - 1; if (old && !end && r < .10) continue; const lean = old ? 9 : 1.6, o = { rx: (this.R() - .5) * lean, rz: (this.R() - .5) * lean };
          if (end) { const c = i ? q[i - 1] : q[1]; this.sc.add(old ? 'wpost1' : 'corner', a[0], ya, -a[1], ry(a, c), 1); } else this.sc.add(old || i % 6 === 0 ? (r < .5 ? 'wpost1' : 'wpost2') : 'tpost', a[0], ya, -a[1], old ? r * 360 : ry(a, b), .94 + r * .12, o);
          if (b && !(old && this.R() < .18)) { const yb = this.y(...b), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, sag = Math.max(0, this.y(mx, mz) - (ya + yb) / 2 - .15); for (const hh of old ? [.35, .75, 1.15] : [.3, .55, .8, 1.05, 1.28]) { const d = old ? (this.R() - .5) * .25 : 0; this.w.span([a[0], ya + hh + d, -a[1]], [b[0], yb + hh + (old ? (this.R() - .5) * .25 : 0), -b[1]], .0024, 0); } }
        }
        if (b) this.walls.push([a[0], -a[1], b[0], -b[1], ya, this.y(...b), h, f.kind]);
      }
    }
  }
  // ---- the fence round the outside of it all, open where the highway goes through. This is the look of it: what stops people is in game/border.js
  border() {
    const E = EDGE, o = .22, C = [[E.x0 - o, -E.z1 - o], [E.x0 - o, -E.z0 + o], [E.x1 + o, -E.z0 + o], [E.x1 + o, -E.z1 - o]], R = this.road; this.posted = []; this.ends = []; let n = 0;
    for (let i = 0; i < 4; i++) {
      const A = C[i], B = C[(i + 1) % 4], runs = [[A, B]]; for (let j = 1; j < R.length; j++) { const c = cross(A, B, R[j - 1], R[j]); if (!c) continue; const r = runs.pop(), k = 6.2 / dist(A, B), d = [(B[0] - A[0]) * k, (B[1] - A[1]) * k]; runs.push([r[0], [c[0] - d[0], c[1] - d[1]]], [[c[0] + d[0], c[1] + d[1]], r[1]]); this.ends.push({ x: c[0], z: -c[1], out: Math.sign(c[1] - 500) }); }
      for (const [a, b] of runs) {
        const m = Math.round(dist(a, b) / 4.6), turn = ry(a, b); let was = null;
        for (let k = 0; k <= m; k++) {
          const e = a[0] + (b[0] - a[0]) * k / m, q = a[1] + (b[1] - a[1]) * k / m, y = this.y(e, q), end = k === 0 || k === m, w = this.land.water(e, -q); n++; if (w !== null && w > y + .1 && !end) continue;      // the wire just goes on across the creek
          if (end) this.sc.add('corner', e, y, -q, k ? turn + 180 : turn, 1.04); else this.sc.add(n % 6 ? 'tpost' : n % 12 ? 'wpost1' : 'wpost2', e, y, -q, turn, 1 + this.R() * .1, { rx: (this.R() - .5) * 1.6, rz: (this.R() - .5) * 1.6 });
          if (was) for (const h of [.28, .52, .76, 1.0, 1.26]) this.w.span([was[0], was[1] + h, -was[2]], [e, y + h, -q], .0026, 0); if (n % 24 === 12 && !end) this.posted.push([e, y + 1.02, -q, i]); was = [e, y, q];
        }
      }
    }
  }
  gate(model, a, b, open) {
    const L = dist(a, b), m = this.M.get(model), s = Math.min(1.08, (L - .12) / (m.box.max.x + .03)), g = this.M.clone(model, [this.M.mats.out, this.M.mats.outp]), y = Math.max(this.y(...a), this.y(...b)) - .02; g.position.set(a[0], y, -a[1]); g.scale.set(s, 1, 1); const r0 = ry(a, b); g.rotation.y = r0 * deg; for (const q of [a, b]) this.sc.add('wpost1', q[0], this.y(...q), -q[1], 0, 1.12); this.s.scene.add(g);
    this.gates.push({ g, r0, len: L, a, b, y, t: open ? 1 : 0, to: open ? 1 : 0, dir: 1, dirty: 1, mid: [(a[0] + b[0]) / 2, y + .9, -(a[1] + b[1]) / 2] });
  }
  // ---- power lines
  lines(off, sgn) {
    const line = resample(off(-7.2 * sgn), 72), top = 10.4; let prev = null; const wires = (a, b) => { const ang = q => q.r; for (const [x, h, k] of [[-1.12, 9.86, 1], [1.12, 9.86, 1], [0, 10.52, 1]]) { const p = q => [q.e + Math.cos(q.r * deg) * x + Math.sin(q.r * deg) * (x ? -.12 : 0), q.y + h, -q.n - Math.sin(q.r * deg) * x + Math.cos(q.r * deg) * (x ? -.12 : 0)]; this.w.span(p(a), p(b), .009, k, dist([a.e, a.n], [b.e, b.n]) * .014); } };
    const put = (e, n, r, tr) => { const q = { e, n, r, y: this.y(e, n) }; this.sc.add(tr ? 'polet' : 'pole', e, q.y, -n, r, 1, { rx: (this.R() - .5) * 1.4, rz: (this.R() - .5) * 1.4 }); this.poles.push([e, -n]); return q; };
    let farm = null, af = null; for (let i = 0; i < line.length; i++) { const p = line[i], a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], r = ry(a, b) - 90, q = put(p[0], p[1], r, i % 7 === 3); if (prev) wires(prev, q); prev = q; if (!farm || Math.abs(q.n - 30) < Math.abs(farm.n - 30)) farm = q; if (!af || Math.abs(q.n - 1186) < Math.abs(af.n - 1186)) af = q; }
    const branch = (from, pts, to) => { let p = from; pts.forEach((e, i) => { const n = pts[i + 1] || to || e, q = put(e[0], e[1], ry([p.e, p.n], n) - 90, i === pts.length - 1); wires(p, q); p = q; }); return p; };
    const f = branch(farm, [[38, 32], [-6, 33]], [-24, 33]); for (const t of [[-13.6, 2.9, -36], [-4.6, 3.6, -8.5]]) this.w.span([f.e, f.y + 8.1, -f.n], t.length ? [t[0], t[1], t[2] > 0 ? -t[2] : t[2]] : t, .012, 1, .5);
    const g = branch(af, [[2, 1189], [-38, 1196]], [-55, 1215]); this.w.span([g.e, g.y + 8.1, -g.n], [-56, 5.2, -1222], .012, 1, .5);
  }
  // ---- everything else
  things() {
    const S = this.sc, R = this.R, Y = (e, n) => this.y(e, n), put = (n, e, no, r = 0, s = 1, o = {}) => S.add(n, e, Y(e, no) + (o.dy || 0), -no, r, s, o), B = { solid: 'box' };
    // the bale rows: straight ones by the lot, and the long curved one
    for (let r = 0; r < 5; r++) for (let i = 0; i < 15 - (r === 4 ? 6 : 0); i++) put(R() < .3 ? 'bale2' : 'bale', -137 + r * 2.25, -24 - i * 1.56, 90 + (R() - .5) * 3, .97 + R() * .05, B); for (let i = 0; i < 66; i++) { const t = i / 65, e = -204 - 21 * Math.pow(t, 1.4) - 5 * Math.sin(t * 3.1), n = 109 - 104 * t; put(R() < .35 ? 'bale3' : 'bale2', e, n, 90 + 8 + (R() - .5) * 5, .97 + R() * .05, B); }
    for (const [e, n, r, k] of [[-40, 128, 20, 0], [-92, 142, 70, 0], [-20, 186, 130, 0], [35, 214, 95, 0], [-118, 205, 10, 0], [-60, 232, 50, 0], [18, 150, 160, 0], [-168, -40, 20, 1], [-205, -78, 80, 1], [-150, -165, 45, 1], [-95, -210, 120, 1], [-190, -150, 10, 1], [-60, -170, 75, 1], [-30, -250, 30, 1], [150, 40, 15, 0], [182, 70, 60, 0], [250, 160, 100, 0], [320, 230, 40, 0], [300, 310, 10, 0], [160, 300, 85, 0], [-250, 1246, 15, 0], [-290, 1205, 80, 0], [-210, 1272, 120, 0], [-330, 1262, 40, 0], [120, 1240, 25, 0], [190, 1262, 70, 0]]) put(k ? 'bale2' : 'bale', e, n, r, 1, B);
    // cattle lot and barns
    for (const [e, n] of [[-97, -80], [-84, -74], [-77, -88], [-12, 92], [-31, 66]]) put('hayring', e, n, R() * 360, 1, B); for (let i = 0; i < 11; i++) put('bunk', -89, -10 - i * 2.42, 90, 1, B); put('tank', -65, -24, 0, 1, B); put('mineral', -70, -46, 20, 1, B); put('tank', -8, 60, 0, .8, B); put('rake', -103, 33, 160, 1, B); put('pallet', -40.5, 36, 15); put('pallet', -40.3, 36.1, 24, 1, { dy: .13 }); put('tirestack', -36.3, 30.5, 0, 1, B); put('tire', -37.4, 31.4, 0); put('tire', -38.0, 29.9, 0); put('burnbarrel', -38.5, -15.5, 0, 1, B); put('woodpile', -34.9, 35.5, 90, 1, B); put('stump', -37.5, 40.2, 0, 1, B);
    // yard
    put('yardlight', -42, 26.6, 180); this.lampAt = [-42, 26.6]; put('mailbox', 68.6, 27.6, -90, 1, B); put('arbor', 13.65, -19.5, 90); for (const [e, n] of [[13, 5], [21, -4], [24, 9]]) put('flowerring', e, n, R() * 360, 1, B); put('bench', 9.6, 12.5, -120, 1, B); put('picnic', -14.5, 1.5, 12, 1, B); put('birdhouse', 27, 16.5, 30); put('birdhouse', -27, -16.5, 200);
    put('lawnchair', -10.6, -4.2, 70); put('lawnchair', -10.4, -6.0, 110); put('windmill', 205, 262, 12, 1, B); put('mailbox', 45.6, 1168, -90, 1, B);
    // the road
    const road = this.road, at = n => { let b = road[0]; for (const p of road) if (Math.abs(p[1] - n) < Math.abs(b[1] - n)) b = p; return b; }; for (const [n, d, r] of [[372, 6.6, 8], [120, -6.6, 186], [-240, 6.6, 20], [560, -6.4, 165]]) { const p = at(n); put('sign_curve', p[0] + d, n, d > 0 ? 180 + r - 180 : r, 1); } for (const n of [20, -60, 466, 690, 1162]) for (const d of [-5.5, 5.5]) { const p = at(n + (d > 0 ? 5 : -5)); put('post_reflect', p[0] + d, n + (d > 0 ? 5 : -5), 0); }
    // ponds, camps, hunting
    const boat = (e, no, r) => { const c = Math.cos(r * Math.PI / 180), s = Math.sin(r * Math.PI / 180), h = (a, b) => Y(e + c * a + s * b, no + s * a - c * b), l = 57.3; put('jonboat', e, no, r, 1, { solid: 'box', rz: Math.atan((h(1.5, 0) - h(-1.5, 0)) / 3) * l, rx: -Math.atan((h(0, .7) - h(0, -.7)) / 1.4) * l, dy: Math.max(0, (h(1.4, 0) + h(-1.4, 0) + h(0, .7) + h(0, -.7)) / 4 - Y(e, no)) + .03 }); }; boat(10.4, 1209.6, 118); put('bench', -25.5, 1232, -100, 1, B); boat(648.4, -298.4, 8); put('jonboat', -763, -52, 40, 1, { solid: 'box', rz: 178, dy: .62 }); put('ladderstand', -128, 1306, 200, 1, B); put('blind', -352, 1262, 90, 1, B); put('blind', 420, 790, 180, 1, B); put('ladderstand', 604, -262, 150, 1, B); put('blind', -286, -245, 60, 1, B); put('log', -20, 1277, 20, 1, B); put('log', 642, -318, 80, 1, B); put('log', 196, 243, 130, 1, B); put('well', -249.5, 497.5, 25, 1, B);
    for (const [e, n, r] of [[-322, 508, 8], [-320.4, 507.7, -4], [-318.6, 507.9, 6], [-316.8, 508.3, -10]]) put('grave', e, n, r, .8 + R() * .3, { rx: (R() - .5) * 14, rz: (R() - .5) * 10, solid: 'box' });
    // rocks on banks and in the creek, logs in the timber
    const L = this.land; for (const p of L.ponds) for (let i = 0; i < (p.name === 'big' ? 34 : 13); i++) { const k = Math.floor(R() * p.poly.length), a = p.poly[k], b = p.poly[(k + 1) % p.poly.length], t = R(), x = a[0] + (b[0] - a[0]) * t + (R() - .5) * 3, z = a[1] + (b[1] - a[1]) * t + (R() - .5) * 3, s = Math.floor(R() * R() * 4.4); put('rock' + [3, 0, 1, 2, 4][s], x, -z, R() * 360, .6 + R() * .6, { dy: -.08 }); }
    for (let i = 0; i < 260; i++) { const c = L.creek[Math.floor(R() * L.creek.length)]; if (!c) continue; const x = c.x + (R() - .5) * 15, z = c.z + (R() - .5) * 15; put('rock' + [3, 0, 1, 2, 4][Math.floor(R() * R() * 5)], x, -z, R() * 360, .6 + R() * .7, { dy: -.1 }); }
    let n = 0; for (let i = 0; i < 9000 && n < 330; i++) { const e = -980 + R() * 2010, no = -490 + R() * 2020; if (L.woods(e, -no) < .75 || Math.abs(this.near(e, no)) < 12) continue; n++; if (R() < .55) put('log', e, no, R() * 360, .6 + R() * .7, { solid: 'box', dy: -.05 }); else if (R() < .6) put('stump', e, no, R() * 360, .6 + R() * .6, B); else put('rock' + Math.floor(R() * 5), e, no, R() * 360, .7 + R() * .6, { dy: -.1 }); }
  }
  near(e, n) { let b = 1e9; for (const p of this.road) b = Math.min(b, Math.hypot(p[0] - e, p[1] - n)); return b; }
}
export { inside };
