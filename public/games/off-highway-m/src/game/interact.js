// Reaching for things: finds what the player is looking at, says what E will do, and does it.
import * as THREE from '../../vendor/three.js';
import { GR } from './physics.js';

const V = THREE.Vector3, v = new V(), w = new V(), d = new V(), MASK = GR.ground | GR.wall | GR.door | GR.thin;
const NAME = [[/^garage\d|agarage/, 'garage door'], [/shop_roll/, 'overhead door'], [/slide|^barn_|^h[sn]\d/, 'barn door'], [/stall/, 'stall door'], [/safe/, 'safe'], [/fridge/, 'fridge'], [/freezerlid|freezer/, 'freezer'], [/oven/, 'oven'], [/stovedoor/, 'stove'], [/fusedoor/, 'fuse box'], [/toolbox|toolb|tackb|bench/, 'tool drawer'], [/closet_door|toy_closet/, 'closet'], [/armoire_door/, 'armoire'], [/cupboard(?!_k)/, 'cupboard'], [/furnace/, 'furnace'], [/musicbox/, 'music box'], [/trunk/, 'trunk'], [/tarp/, 'tarp'], [/drawer|dresser|desk|night|old_d|loft_d/, 'drawer']];
export const partName = p => (NAME.find(([r]) => r.test(p.name)) || [0, p.kind === 'drawer' ? 'drawer' : p.kind === 'lid' ? 'lid' : 'door'])[1];
export class Interact {
  constructor(g) { this.g = g; this.spots = []; this.more = []; this.now = null; this.t = 0; this.held = 0; this.list = []; this.off = 0; this.dist = 0; this.from(this.parts.bind(this)); this.from(this.gates.bind(this)); this.from((push, eye) => g.things && g.things.find(push, eye)); }
  // a place that can be used. p: position or a function giving one; text: words or a function (null hides it); on(); hold: seconds to hold E; r: how closely you must look
  add(o) { o.r ??= .35; o.reach ??= 2.4; this.spots.push(o); return o; }
  mark(b, m, o) { const k = this.g.mark(b, m); if (!k) { console.warn('no mark', b, m); return null; } return this.add({ p: k.p, near: k, deep: .45, ...o }); }
  drop(o) { const i = this.spots.indexOf(o); if (i >= 0) this.spots.splice(i, 1); }
  from(f) { this.more.push(f); }
  center(p) { return p.box.getCenter(new V()).applyMatrix4(p.g.matrixWorld); }
  parts(push, eye) {
    for (const b of this.g.world.buildings.list) { if (b.d > 6) continue; for (const n in b.parts) { const p = b.parts[n], k = p.kind; if (p.gone || p.skip || !/door|drawer|lid|slide|roll|cover/.test(k) || p.box.isEmpty()) continue; const c = this.center(p); if (c.distanceToSquared(eye) > 12) continue; const big = /door|slide|roll|cover/.test(k) && !p.small, nm = partName(p), open = p.to > .5; if (k === 'cover' && open) continue;
      // reach for the side of a big door that is nearest to where one looks
      if (big) { const s = p.box.getSize(w), h = Math.min(s.y / 2 - .1, .9), lo = c.y - h, hi = c.y + h; v.copy(eye).addScaledVector(this.g.player.dir, Math.hypot(c.x - eye.x, c.z - eye.z)); c.y = Math.min(hi, Math.max(lo, v.y)); }
      push({ p: c, r: big ? .55 + (p.w || 1) * .18 : k === 'lid' ? .4 : .24, reach: big ? 3 : 2.3, text: k === 'cover' ? 'Pull off the tarp' : (open ? 'Close the ' : 'Open the ') + nm, on: () => this.use(p), key: p, part: p }); } }
  }
  gates(push, eye) { for (const G_ of this.g.world.scenery.gates) { const p = G_.mid || G_.a; const x = G_.g.position; if (Math.hypot(x.x - eye.x, x.z - eye.z) > G_.len + 4) continue; const c = v.set(G_.len * .6, .9, 0).applyMatrix4(G_.g.matrixWorld).clone(); if (c.distanceToSquared(eye) > 14) continue; push({ p: c, r: .9, reach: 3.6, text: G_.locked ? G_.lockText || 'Chained shut' : G_.to > .5 ? 'Close the gate' : 'Open the gate', on: () => { if (G_.locked) return this.g.tell('locked', G_); this.g.sound?.at('gate', c, .6); if (G_.to <= .5) this.g.doors.aim(G_); G_.to = G_.to > .5 ? 0 : 1; }, key: G_ }); } }
  use(p, quiet) {
    const g = this.g, b = p.b; if (p.lock && p.to < .5 && !g.flag('open:' + b.name + ':' + p.name)) { g.tell('lock', p); return; } if (p.D && p.to <= .5) g.doors.aim(p); p.to = p.to > .5 ? 0 : 1; const c = this.center(p); if (p.D && p.kind === 'door' && !p.to) p.D.loud = quiet ? 0 : 1; else if (!quiet) g.sound?.at(p.snd === 'gate' ? 'gate' : (p.to ? 'open_' : 'close_') + p.kind, c, .7, p); g.tell(p.to ? 'opened' : 'closed', p, b, c);
  }
  frame(dt) {
    const g = this.g, I = g.input, P = g.player; this.off = Math.max(0, this.off - dt); if (g.busy() || P.mode !== 'foot' || g.hero?.dead || P.vault) { this.now = null; this.held = 0; g.tell('prompt', null); return this.pressed(I, null); }
    this.t -= dt; if (this.t <= 0) { this.t = .06; this.find(); } const n = this.now; this.pressed(I, n); 
  }
  pressed(I, n) {
    const g = this.g; if (!n || this.off) { this.held = 0; return; } if (n.hold) { if (I.is('KeyE') && !this.wait) { this.held += g.dt; n.during?.(g.dt); if (this.held >= n.hold) { this.held = 0; this.wait = true; this.go(n); } } else this.held = 0; if (!I.is('KeyE')) this.wait = false; g.tell('hold_', this.held / n.hold); } else if (I.was('KeyE')) this.go(n); 
  }
  go(n) { const g = this.g; if (g.hero.m && !n.quiet) g.hero.m.reachT = { p: n.p.clone(), t: 0, len: .55 }; n.on(n); this.t = 0; }
  find() {
    const g = this.g, P = g.player, cam = g.stage.cam.position, dir = P.dir, eye = P.eye, L = this.list; L.length = 0; const push = o => { L.push(o); };
    for (const s of this.spots) { const p = typeof s.p === 'function' ? s.p() : s.p; if (!p || p.distanceToSquared(eye) > 20) continue; if (s.when && !s.when()) continue; const text = typeof s.text === 'function' ? s.text() : s.text; if (!text) continue; L.push({ ...s, p, text, key: s }); } for (const f of this.more) f(push, eye);
    let best = null, bs = 1e9; for (const o of L) { const dist = o.p.distanceTo(eye), reach = o.reach ?? 2.4; if (dist > reach + (o.r || .3) * .5) continue; d.subVectors(o.p, cam); const along = d.dot(dir); if (along < .05 && dist > .5) continue; const off = Math.sqrt(Math.max(0, d.lengthSq() - along * along)), r = (o.r || .3) + (P.first ? 0 : .14) + dist * .03; if (off > r) continue; const s = off / r + dist * .16 + (o.last || 0); if (s < bs && this.clear(eye, o, dist)) { bs = s; best = o; } }
    this.now = best; g.tell('prompt', best);
  }
  clear(eye, o, dist) { if (dist < .35 || o.through) return true; d.subVectors(o.p, eye).normalize(); const h = this.g.phys.ray(eye, d, dist, MASK, this.g.player.col); if (!h || h.t > dist - (o.deep ?? Math.max(.22, (o.r || 0) * .6))) return true; const i = h.info; return !!(o.part && i && (i.part === o.part || (/drawer|lid|cover/.test(o.part.kind) || o.part.small) && h.t > dist - .6)) || !!(o.key && i && (i.g === o.key || i.car === o.key)); }
}
