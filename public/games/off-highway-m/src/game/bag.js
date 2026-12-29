// What the player owns, what is in hand, and everything lying around the place waiting to be picked up.
import * as THREE from '../../vendor/three.js';
import { ITEMS } from './data.js';
import { HOLDS } from './mover.js';
import { FLASH } from './fx.js';

const V = THREE.Vector3, v = new V(), q4 = new THREE.Quaternion(), E = new THREE.Euler(), deg = Math.PI / 180;
export class Bag {
  constructor(g) { this.g = g; this.all = new Map(); this.slots = Array(8).fill(null); this.cur = -1; this.mag = {}; this.last = -1; this.held = null; this.group = null; this.total = 0; this.cash = 20; }
  n(id) { return this.all.get(id) || 0; }
  has(id) { return this.n(id) > 0; }
  add(id, n = 1, quiet) {
    const it = ITEMS[id]; if (!it) throw new Error('no item ' + id); const old = this.n(id); this.all.set(id, old + n); if (it.eq && !this.slots.includes(id)) { const s = this.slots.indexOf(null); if (s >= 0) this.slots[s] = id; }
    if (it.gun && !(id in this.mag)) this.mag[id] = it.gun.mag; this.g.tell('got', id, n, quiet, old === 0); return this;
  }
  take(id, n = 1) { const h = this.n(id); if (h < n) return false; if (h === n) { this.all.delete(id); const s = this.slots.indexOf(id); if (s >= 0) { this.slots[s] = null; if (this.held === id) this.hold(-1); } } else this.all.set(id, h - n); this.g.tell('gone', id, n); return true; }
  pay(d) { this.cash = Math.round((this.cash + d) * 100) / 100; if (d > 0) this.total += d; this.g.tell('cash', d, this.cash); }
  // ---- the thing in the hand
  model(id) {
    const it = ITEMS[id], h = HOLDS[it.h] || {}, M = this.g.world.models, grp = M.clone(it.m); grp.userData.parts = {}; grp.userData.id = id; if (it.h === it.m) { for (const p of h.parts || []) { const c = M.clone(p); grp.add(c); grp.userData.parts[p] = c; } if (h.butt) { const b = M.clone(h.butt); grp.add(b); grp.userData.butt = b; } } if (it.t === 'rc') shoes(M, id, grp); return grp;
  }
  hold(s) {
    if (s >= 0 && !this.slots[s]) s = -1; if (s === this.cur && (s < 0 || this.held === this.slots[s])) return; if (this.cur >= 0) this.last = this.cur; const g = this.g; if (this.group) { g.stage.scene.remove(this.group); this.group = null; } this.cur = s; const id = this.held = s < 0 ? null : this.slots[s]; if (id) { this.group = this.model(id); g.stage.scene.add(this.group); g.hero.hold(ITEMS[id].h, this.group); } else g.hero.hold('none', null); g.tell('hold', id);
  }
  equip(id) { let s = this.slots.indexOf(id); if (s < 0 && ITEMS[id]?.eq && this.has(id)) { s = this.slots.indexOf(null); if (s < 0) s = this.cur >= 0 ? this.cur : 7; this.slots[s] = id; if (s === this.cur) this.cur = -2; } this.hold(s); }
  assign(id, s) { const o = this.slots.indexOf(id), was = this.held; if (o >= 0) this.slots[o] = this.slots[s]; this.slots[s] = id; if (was) { this.cur = -2; this.held = null; const k = this.slots.indexOf(was); this.hold(k); } }
  next(d) { const S = this.slots, n = S.length; let s = this.cur < 0 ? (d > 0 ? -1 : n) : this.cur; for (let i = 0; i <= n; i++) { s += d; if (s < 0 || s >= n) { this.hold(-1); return; } if (S[s]) { this.hold(s); return; } } }
  save() { return { x: [...(this.g.chest || [])], a: [...this.all], s: this.slots, m: this.mag, c: this.cash, t: this.total, u: this.cur }; }
  load(o) { this.g.chest = new Map(o.x || []); this.all = new Map(o.a); this.slots = o.s; this.mag = o.m; this.cash = o.c; this.total = o.t || 0; this.hold(-1); if (o.u >= 0) this.hold(o.u); }
}
// how each kind lies when it has been put down
// an RC car in the hand or on a shelf has its wheels on
const shoes = (M, id, to, mats) => { const [x, z, y, k] = id === 'rc_truck' ? [.122, .14, .066, 1.47] : [.105, .14, .045, 1]; for (const a of [1, -1]) for (const b of [1, -1]) { const t = M.clone('rc_wheel', mats); t.scale.setScalar(k); t.position.set(a * x, y, b * z); if (a < 0) t.rotation.y = Math.PI; to.add(t); } };
const LIE = { gun: [0, 0, 90], bow: [0, 0, 90], tool: [0, 0, 90] }, SC = { bass: .42, catfish: .55, trophy: 1 };
const name = t => (ITEMS[t.id] || t).n || t.id;
export class Things {
  constructor(g) { this.g = g; this.list = []; this.gone = new Set(); this.t = 0; }
  // p: where it rests. o: n, ry, lie, key (remembered once taken), on (what happens instead), text, parent (a drawer), glint, far
  put(id, p, o = {}) {
    if (o.key && this.gone.has(o.key)) return null; const it = ITEMS[id] || { id, m: id, n: id, t: 'misc' }, M = this.g.world.models, sc = (SC[it.m] || 1) * (o.sc || 1); const m = o.model ? M.clone(o.model) : id in ITEMS && (it.h === it.m || it.t === 'rc') ? this.g.bag.model(id) : M.clone(it.m), r = new THREE.Group(); r.add(m); const L = o.lie || LIE[it.t] || [0, 0, 0]; if (it.t === 'light' || o.lie === 0 || it.h === 'smoker' || it.h === 'small') m.rotation.set(0, 0, 0); else m.rotation.set(L[0] * deg, L[1] * deg, L[2] * deg); m.scale.setScalar(sc); m.updateMatrixWorld(true);
    const bb = new THREE.Box3(), b2 = new THREE.Box3(); m.traverse(c => { if (c.isMesh) { c.updateWorldMatrix(true, false); c.geometry.computeBoundingBox && b2.setFromBufferAttribute(c.geometry.attributes.position).applyMatrix4(c.matrixWorld); bb.union(b2); } }); m.position.y -= o.raw ? 0 : bb.min.y; const c = bb.getCenter(new V()); if (!o.raw) { m.position.x -= c.x; m.position.z -= c.z; }
    const t = { id, n: o.n || 1, p: new V(p.x, p.y, p.z), r, key: o.key, on: o.on, text: o.text, glint: o.glint, far: o.far || Math.max(26, bb.getSize(v).length() * 90), mid: new V(0, bb.getSize(v).y / 2, 0), parent: o.parent, when: o.when, o }; r.rotation.y = o.ry || 0; r.position.copy(t.p); (o.parent || this.g.stage.scene).add(r); r.updateMatrixWorld(true); this.list.push(t); return t;
  }
  at(building, mark, id, o = {}) { const m = this.g.mark(building, mark); if (!m) { console.warn('no mark', building, mark); return null; } return this.put(id, m.p, { ry: m.ry, key: building + ':' + mark + ':' + id, ...o }); }
  drop(t) { const i = this.list.indexOf(t); if (i >= 0) this.list.splice(i, 1); t.r.parent && t.r.parent.remove(t.r); }
  world(t) { return t.r.getWorldPosition(v).add(t.mid); }
  take(t) { if (t.on) { if (t.on(t) === false) return; } else this.g.bag.add(t.id, t.n); if (t.key) this.gone.add(t.key); this.drop(t); this.g.tell('took', t.id, t); }
  find(push, eye) { for (const t of this.list) { if (t.r.visible && (!t.when || t.when())) { const p = this.world(t); if (p.distanceToSquared(eye) < 9) push({ p: p.clone(), r: .30, text: t.text || 'Take ' + (t.n > 1 ? t.n + ' × ' + low(name(t)) : /'s /.test(name(t)) ? name(t) : 'the ' + low(name(t).replace(/^The /, ''))), on: () => this.take(t), key: t, reach: 2.5, last: -.5, deep: t.when ? .8 : .3 }); } } }
  frame(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = .25; const c = this.g.stage.cam.position; for (const t of this.list) { t.r.getWorldPosition(v); const d = v.distanceTo(c); t.r.visible = d < t.far && (!t.parent || t.parent.visible !== false); if (t.glint && d < 9 && t.r.visible) { t.gt = (t.gt ?? Math.random() * 2) - .25; if (t.gt < 0) { t.gt = 2.2 + Math.random() * 1.6; this.g.fx.add(FLASH, v.x, v.y + t.mid.y * 1.6, v.z, { s: .035, c: [.5, .46, .36], life: .35, a: .5 }); } } }
  }
}
export const low = s => /^(RC|Miss|Opal|\.|Largemouth|Channel)/.test(s) ? s : s[0].toLowerCase() + s.slice(1);
