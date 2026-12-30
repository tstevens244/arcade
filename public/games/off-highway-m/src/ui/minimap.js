// The mini map in the corner. It turns the way you look and shows what the paper map would: the land, the road, roofs, or the
// rooms and doors when you are inside, your machines and the horse, what you are after, and the fence nobody gets past.
import { Vector3, Quaternion } from '../../vendor/three.js';
import { el as $ } from './hud.js';
import { EDGE } from '../world/land.js';
import { SETTINGS, keepSettings } from './settings.js';

const TAU = Math.PI * 2, cl = (x, a, b) => x < a ? a : x > b ? b : x, X0 = -1000, Z0 = -1548, N = 2048, v = new Vector3(), q = new Quaternion();
const REACH = { near: 85, far: 235 }, WAYS = ['near', 'far', 'off'], SAYS = { near: 'Close by. N shows more', far: 'Further out. N puts it away', off: 'Put away. N brings it back' };
const line = P => { const p = new Path2D(); P.forEach(([x, z], i) => i ? p.lineTo(x, z) : p.moveTo(x, z)); return p; };
export class Mini {
  constructor(g) {
    this.g = g; g.mini = this; const e = this.e = $('canvas', { id: 'mini', role: 'img', 'aria-label': 'Mini map' }); g.hud.root.insertBefore(e, g.hud.sc); this.c = e.getContext('2d'); this.img = new Image(); this.img.onload = () => { this.key = ''; }; this.img.src = new URL('../../assets/ui/minimap.webp', import.meta.url).href; this.img.decode?.().catch(() => { });
    this.R = REACH[SETTINGS.mini] || REACH.near; this.up = 0; this.t = this.idle = this.look = 0; this.key = ''; this.at = null; this.plan = {}; this.ink(); this.size(); addEventListener('resize', () => this.size());
    g.listen('begin', () => setTimeout(() => { if (SETTINGS.miniTold || SETTINGS.mini === 'off') return; SETTINGS.miniTold = 1; keepSettings(); g.hud.feed('<b>Mini map</b>', 'N shows more of it, or puts it away'); }, 9000));
  }
  size() { const s = this.s = Math.round(cl(innerHeight * .25, 116, 208)), d = this.d = cl(devicePixelRatio || 1, 1, 2); this.e.width = this.e.height = Math.round(s * d); this.e.style.width = this.e.style.height = s + 'px'; this.g.hud.root.style.setProperty('--mm', s + 'px'); this.key = ''; }
  next() { SETTINGS.mini = WAYS[(WAYS.indexOf(SETTINGS.mini) + 1) % 3]; keepSettings(); this.key = ''; const F = this.g.hud.feedE; F.querySelector('.mm')?.remove(); this.g.hud.feed('<b>Mini map</b>', SAYS[SETTINGS.mini]); F.lastChild?.classList.add('mm'); this.g.sound?.ui('tick', .35); }
  // ---- the lines that never change, drawn once in metres
  ink() {
    const W = this.g.world, L = W.land, road = L.road.map(p => [p.x, p.z]); this.road = line(road); this.paved = line(road.filter(p => p[1] > L.pavedZ)); this.lanes = L.lanes.map(l => [l.w, line(l.pts)]); this.gates = this.g.doors.list.filter(D => D.kind === 'gate');
    this.roofs = W.buildings.list.map(b => { const F = { b, x: b.centre.x, z: b.centre.z, r: b.rad, c: /red/.test(b.name) ? '#93382a' : /house|frame|school/.test(b.name) ? '#74452e' : '#86603f', roof: new Path2D(), deck: new Path2D() }; for (const r of b.rooms) this.quad(F.roof, b, (r.a[0] + r.b[0]) / 2, (r.a[2] + r.b[2]) / 2, (r.b[0] - r.a[0]) / 2 + .35, (r.b[2] - r.a[2]) / 2 + .35); for (const c of b.meta.cols) if (c[10] === 'floor' && !c[11] && c[3] > .5 && c[5] > .5) this.box(F.deck, b, c); return F; });
    const E = EDGE, o = this.out = new Path2D(); o.rect(-4000, -4500, 8000, 8000); o.rect(E.x0, E.z0, E.x1 - E.x0, E.z1 - E.z0); this.rim = new Path2D(); this.rim.rect(E.x0, E.z0, E.x1 - E.x0, E.z1 - E.z0);
  }
  quad(p, b, x, z, hx, hz) { const c = Math.cos(b.ry), s = Math.sin(b.ry); [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].forEach(([i, j], n) => { i += x; j += z; const X = b.pos.x + i * c + j * s, Z = b.pos.z - i * s + j * c; n ? p.lineTo(X, Z) : p.moveTo(X, Z); }); p.closePath(); }
  // a box out of a building, seen from above
  box(p, b, c) { const k = Math.cos(b.ry), s = Math.sin(b.ry), A = []; q.set(c[6], c[7], c[8], c[9]); for (const t of [[c[3], 0, 0], [0, 0, c[5]]]) { v.set(...t).applyQuaternion(q); A.push([v.x, v.z]); } const [a, e] = A; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j], n) => { const x = c[0] + a[0] * i + e[0] * j, z = c[2] + a[1] * i + e[1] * j, X = b.pos.x + x * k + z * s, Z = b.pos.z - x * s + z * k; n ? p.lineTo(X, Z) : p.moveTo(X, Z); }); p.closePath(); }
  // the floor somebody stands on: rooms, walls, what stands about, steps
  floor(b, y) {
    const F = { b, y, rooms: new Path2D(), walls: new Path2D(), stuff: new Path2D(), steps: new Path2D() }; for (const r of b.rooms) if (y > r.a[1] - .7 && y < r.b[1] - .6) this.quad(F.rooms, b, (r.a[0] + r.b[0]) / 2, (r.a[2] + r.b[2]) / 2, (r.b[0] - r.a[0]) / 2 + .08, (r.b[2] - r.a[2]) / 2 + .08);
    for (const c of b.meta.cols) { if (c[11]) continue; const k = c[10], lo = c[1] - c[4], hi = c[1] + c[4]; if (k === 'stair') { if (Math.abs(c[1] - y) < 2) this.box(F.steps, b, c); continue; } if (k === 'roof' || k === 'floor' || lo > y + .62 || hi < y + .5) continue; const thin = Math.min(c[3], c[5]) < .14; this.box(thin && k !== 'bed' && hi - lo > .3 ? F.walls : F.stuff, b, c); } return F;
  }
  // which house somebody is in. A doorway is in no room, so a step outside the walls still counts once you are in
  inside(p) {
    let r = null; const o = this.at?.b, B = this.g.world.buildings.list; if (o) { const l = o.local(v.set(p.x, p.y + .6, p.z), v); if (o.rooms.some(m => l.x > m.a[0] - .5 && l.x < m.b[0] + .5 && l.z > m.a[2] - .5 && l.z < m.b[2] + .5 && l.y > m.a[1] - .4 && l.y < m.b[1] + .4)) r = o; }
    if (!r) for (const b of B) if (Math.hypot(b.centre.x - p.x, b.centre.z - p.z) < b.rad + 2 && b.roomAt(v.set(p.x, p.y + .6, p.z))) { r = b; break; } if (!r) return this.at = null; const y = r.local(p, v).y; if (o !== r || Math.abs(this.at.y - y) > .5) this.at = this.floor(r, y);
  }
  // ---- every picture
  frame(dt) {
    const g = this.g, P = g.player, S = SETTINGS, ride = g.ride, toy = g.rc?.on; if (g.started && !g.ui && !g.paused && !g.over_ && g.input.was('KeyN')) this.next();
    const on = S.mini !== 'off' && g.started && !g.over_ && !g.hud.last.sc; if (on !== this.on) { this.on = on; this.e.classList.toggle('on', on); } const put = S.mini !== 'off'; if (put !== this.put) { this.put = put; g.hud.root.classList.toggle('mm', put); } if (!on || g.paused || g.ui && g.ui !== 'talk') return;
    const p = toy ? toy.p1 : P.pos, m = g.stage.cam.matrixWorld.elements, yaw = toy ? Math.atan2(m[8], m[10]) : P.yaw, face = toy ? toy.yaw() : ride ? ride.yaw() : P.face, sp = Math.abs(ride ? ride.speed ?? ride.v ?? 0 : 0);
    if (!Number.isFinite(p.x + p.y + p.z + yaw + face + sp)) return;
    if ((this.look -= dt) <= 0) { this.look = .2; if (toy || ride) this.at = null; else this.inside(p); }
    const want = REACH[S.mini] * (this.at ? S.mini === 'near' ? .27 : .4 : toy ? .55 : 1 + cl((sp - 4) / 18, 0, 1) * .55), up = S.miniTurn ? cl((sp - 2) / 16, 0, 1) * .36 : 0; this.R += (want - this.R) * Math.min(1, dt * 3.2); this.up += (up - this.up) * Math.min(1, dt * 1.8);
    if ((this.t += dt) < 1 / 31) return; this.idle += this.t; this.t = 0; const live = this.at || g.foes?.list.some(c => c.team?.mode === 'war' && !c.down && !c.gone), key = p.x.toFixed(1) + p.z.toFixed(1) + yaw.toFixed(2) + face.toFixed(1) + this.R.toFixed(1) + this.up.toFixed(2); if (key === this.key && this.idle < (live ? .1 : .3)) return; this.key = key; this.idle = 0; this.paint(p, yaw, face, toy);
  }
  paint(p, yaw, face, toy) {
    const g = this.g, c = this.c, D = this.e.width, h = D / 2, u = this.d * this.s / 200, r = h - 5.5 * u, R = this.R, k = r / R, a = SETTINGS.miniTurn ? yaw : 0, sn = Math.sin(a), cs = Math.cos(a), cx = p.x - sn * this.up * R, cz = p.z - cs * this.up * R, w = (m, px) => Math.max(m, px * u / k), X = (x, z) => h + ((x - cx) * cs - (z - cz) * sn) * k, Y = (x, z) => h + ((x - cx) * sn + (z - cz) * cs) * k;
    const world = () => c.setTransform(k * cs, k * sn, -k * sn, k * cs, h - (cx * cs - cz * sn) * k, h - (cx * sn + cz * cs) * k), flat = () => c.setTransform(1, 0, 0, 1, 0, 0); flat(); c.globalAlpha = 1; c.setLineDash([]); c.lineJoin = c.lineCap = 'round'; c.clearRect(0, 0, D, D); c.save(); c.beginPath(); c.arc(h, h, r + u, 0, TAU); c.clip(); c.fillStyle = '#cfc391'; c.fillRect(0, 0, D, D); world();
    // the land. Only the part in view, because some browsers draw nothing when asked for more than there is
    const x0 = cl(Math.floor(cx - R - X0) - 2, 0, N), x1 = cl(Math.ceil(cx + R - X0) + 2, 0, N), z0 = cl(Math.floor(cz - R - Z0) - 2, 0, N), z1 = cl(Math.ceil(cz + R - Z0) + 2, 0, N); const f = this.img.naturalWidth / N; if (f && x1 > x0 && z1 > z0) c.drawImage(this.img, x0 * f, z0 * f, (x1 - x0) * f, (z1 - z0) * f, x0 + X0, z0 + Z0, x1 - x0, z1 - z0);
    // ways, thin paths dashed
    for (const [l, P] of this.lanes) { if (l < 1.1) { c.setLineDash([w(2, 4), w(2.4, 5)]); c.lineWidth = w(.7, 1.3); c.strokeStyle = 'rgba(86,56,30,.7)'; c.stroke(P); c.setLineDash([]); continue; } const i = w(l * 1.35, 2.1); c.lineWidth = i + 1.7 * u / k; c.strokeStyle = 'rgba(92,62,34,.72)'; c.stroke(P); c.lineWidth = i; c.strokeStyle = '#eadcb6'; c.stroke(P); }
    const i = w(7.4, 4.6); c.lineWidth = i + 2.4 * u / k; c.strokeStyle = '#4d3520'; c.stroke(this.road); c.lineWidth = i; c.strokeStyle = '#ecdcae'; c.stroke(this.road); c.strokeStyle = '#c9a368'; c.stroke(this.paved); c.lineCap = 'butt'; c.setLineDash([w(6, 6), w(6, 6)]); c.lineWidth = w(.5, 1); c.strokeStyle = '#7a4a26'; c.stroke(this.paved); c.setLineDash([]); c.lineCap = 'round';
    // roofs, or the floor plan of the one you are in
    for (const F of this.roofs) {
      if (Math.hypot(F.x - cx, F.z - cz) > R + F.r) continue; c.fillStyle = '#c3a574'; c.fill(F.deck); if (F.b === this.at?.b) continue; c.save(); c.translate(1.3, 1.3); c.fillStyle = 'rgba(46,28,14,.34)'; c.fill(F.roof); c.restore(); c.lineWidth = 2.4 * u / k; c.strokeStyle = '#2b1a0e'; c.stroke(F.roof); c.fillStyle = F.c; c.fill(F.roof);
    }
    const A = this.at; if (A) { c.lineWidth = .3 + 1.6 * u / k; c.strokeStyle = c.fillStyle = '#e8dab4'; c.stroke(A.rooms); c.fill(A.rooms); c.fillStyle = '#cdb483'; c.fill(A.steps); c.fillStyle = '#b8945f'; c.fill(A.stuff); c.fillStyle = c.strokeStyle = '#3a2717'; c.lineWidth = .9 * u / k; c.fill(A.walls); c.stroke(A.walls); }
    for (const D of A ? g.doors.list : this.gates) { if (A ? D.kind !== 'gate' && (D.p.b !== A.b || Math.abs(D.home.y - p.y) > 1.7 && D.kind !== 'roll' || D.safe) : Math.hypot(D.home.x - cx, D.home.z - cz) > R + 6) continue; const K = D.cols[0]; if (K.on === false) continue; g.doors.middle(D, K, D.f, v); const e = D.yaw + D.ang * D.f, f = K.hx >= K.hz ? e : e - Math.PI / 2, L = Math.max(K.hx, K.hz), dx = Math.cos(f) * L, dz = -Math.sin(f) * L; c.lineWidth = w(.14, 2.1); c.strokeStyle = '#b8562c'; c.beginPath(); c.moveTo(v.x - dx, v.z - dz); c.lineTo(v.x + dx, v.z + dz); c.stroke(); }
    // where the place ends
    c.fillStyle = 'rgba(40,27,17,.6)'; c.fill(this.out, 'evenodd'); c.lineWidth = w(1, 3.4); c.strokeStyle = 'rgba(44,20,12,.55)'; c.stroke(this.rim); c.setLineDash([w(4, 6), w(3, 5)]); c.lineWidth = w(.6, 1.9); c.strokeStyle = '#e6b24e'; c.stroke(this.rim); c.setLineDash([]);
    flat(); const H = g.clock.hour, n = Math.max(cl((H - 17.9) / 1.7, 0, 1), cl((6.7 - H) / 1.5, 0, 1)); if (n) { c.fillStyle = `rgba(15,19,42,${(n * .40).toFixed(3)})`; c.fillRect(0, 0, D, D); } const q_ = c.createRadialGradient(h, h, r * .72, h, h, r); q_.addColorStop(0, 'rgba(38,22,8,0)'); q_.addColorStop(1, 'rgba(38,22,8,.42)'); c.fillStyle = q_; c.fillRect(0, 0, D, D); c.restore();
    // the rim, with north on it
    c.lineWidth = 5 * u; c.strokeStyle = 'rgba(24,16,10,.86)'; c.beginPath(); c.arc(h, h, h - 3 * u, 0, TAU); c.stroke(); c.lineWidth = 1.1 * u; c.strokeStyle = 'rgba(243,234,214,.62)'; c.beginPath(); c.arc(h, h, r + .2 * u, 0, TAU); c.stroke(); c.strokeStyle = 'rgba(243,234,214,.7)'; for (let i = 1; i < 8; i++) { const t = a + i * Math.PI / 4, x = Math.sin(t), y = -Math.cos(t), l = i % 2 ? 2.2 : 3.4; c.lineWidth = (i % 2 ? 1 : 1.5) * u; c.beginPath(); c.moveTo(h + x * (h - 1.2 * u), h + y * (h - 1.2 * u)); c.lineTo(h + x * (h - (1.2 + l) * u), h + y * (h - (1.2 + l) * u)); c.stroke(); }
    const nx = h + sn * (h - 9.5 * u), ny = h - cs * (h - 9.5 * u); c.fillStyle = 'rgba(24,16,10,.92)'; c.beginPath(); c.arc(nx, ny, 8.6 * u, 0, TAU); c.fill(); c.lineWidth = u; c.strokeStyle = 'rgba(243,234,214,.55)'; c.stroke(); c.fillStyle = '#efa35f'; c.font = `700 ${(11.5 * u).toFixed(1)}px Osw, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + .8 * u);
    // which way you look
    const px = X(p.x, p.z), py = Y(p.x, p.z), see = a - yaw, G = c.createRadialGradient(px, py, 0, px, py, 46 * u); G.addColorStop(0, 'rgba(255,248,226,.62)'); G.addColorStop(1, 'rgba(255,248,226,0)'); c.fillStyle = G; c.beginPath(); c.moveTo(px, py); c.arc(px, py, 46 * u, see - Math.PI / 2 - .56, see - Math.PI / 2 + .56); c.closePath(); c.fill();
    // machines, the horse, and people who mean harm
    const near = (x, z, m = 6) => { const i = X(x, z), j = Y(x, z); return Math.hypot(i - h, j - h) < r - m * u ? [i, j] : null; }, ring = (i, j, m, col, edge = '#2a1a0e') => { c.beginPath(); c.arc(i, j, m * u, 0, TAU); c.fillStyle = col; c.strokeStyle = edge; c.lineWidth = 2.2 * u; c.stroke(); c.fill(); };
    for (const o of g.cars.list) { if (!o.unlocked || o.gone || o === g.car) continue; const s = near(o.p1.x, o.p1.z); if (!s) continue; const l = Math.max(5.2 * u, o.s.dim[2] * k / 2), b = Math.max(3.1 * u, o.s.dim[0] * k / 2); c.save(); c.translate(...s); c.rotate(a - o.yaw()); c.beginPath(); c.roundRect ? c.roundRect(-b, -l, 2 * b, 2 * l, 1.8 * u) : c.rect(-b, -l, 2 * b, 2 * l); c.strokeStyle = '#26160b'; c.lineWidth = 2.4 * u; c.stroke(); c.fillStyle = '#8fb46a'; c.fill(); c.fillStyle = 'rgba(28,38,20,.75)'; c.fillRect(-b * .72, -l * .42, b * 1.44, l * .36); c.restore(); }
    const J = g.horse, s = J && g.ride !== J && g.flag('tame') && near(J.x, J.z); if (s) { c.lineCap = 'butt'; for (const [t, col] of [[4.6, '#26160b'], [2.4, '#e0a25a']]) { c.lineWidth = t * u; c.strokeStyle = col; c.beginPath(); c.arc(s[0], s[1], 4.2 * u, Math.PI * .5 + .62, Math.PI * 2.5 - .62); c.stroke(); } c.lineCap = 'round'; }
    for (const o of g.foes?.list || []) if (o.team?.mode === 'war' && !o.down && !o.gone && o.mood !== 'flee') { const s = near(o.x, o.z, 5); if (s) ring(...s, 3.5, '#d8402a'); } if (toy) { const s = near(g.player.pos.x, g.player.pos.z); if (s) ring(...s, 3.2, '#f6ecd6'); }
    // what you are after waits at the edge while it is far off
    for (const m of g.story.markers()) { let i = X(m.x, m.z) - h, j = Y(m.x, m.z) - h; const d = Math.hypot(i, j), e = r - 10.5 * u, far = d > e; if (far) { i *= e / d; j *= e / d; } i += h; j += h; const z = (far ? 5.6 : 6.6) * u; c.beginPath(); if (m.k === 'x') { for (const [t, col] of [[6, '#2a1208'], [3.4, '#e0452c']]) { c.lineWidth = t * u; c.strokeStyle = col; c.beginPath(); c.moveTo(i - z * .8, j - z * .8); c.lineTo(i + z * .8, j + z * .8); c.moveTo(i + z * .8, j - z * .8); c.lineTo(i - z * .8, j + z * .8); c.stroke(); } continue; } c.moveTo(i, j - z); c.lineTo(i + z * .85, j); c.lineTo(i, j + z); c.lineTo(i - z * .85, j); c.closePath(); c.lineJoin = 'miter'; c.strokeStyle = '#23130a'; c.lineWidth = 4.4 * u; c.stroke(); c.strokeStyle = '#fff3d8'; c.lineWidth = 2 * u; c.stroke(); c.fillStyle = m.c || '#b4532a'; c.fill(); c.lineJoin = 'round'; }
    // you
    c.save(); c.translate(px, py); c.rotate(a - face); c.beginPath(); c.moveTo(0, -8.6 * u); c.lineTo(5.7 * u, 6.6 * u); c.lineTo(0, 3.4 * u); c.lineTo(-5.7 * u, 6.6 * u); c.closePath(); c.strokeStyle = 'rgba(14,20,34,.8)'; c.lineWidth = 5 * u; c.stroke(); c.strokeStyle = '#fffaf0'; c.lineWidth = 2.6 * u; c.stroke(); c.fillStyle = toy ? '#c4552b' : '#1f4f8f'; c.fill(); c.restore();
  }
}
