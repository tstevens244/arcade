// Climbing in and out: what each machine wants before it will start, and what E says beside it.
import * as THREE from '../../vendor/three.js';
import { ITEMS } from './data.js';

const V = THREE.Vector3, v = new V();
const KEY = { truck: 'key_truck', atv: 'key_atv', utv: 'key_utv', combine: 'key_combine' };
const HINT = { truck: ['Locked, and no key in it', 'There was a note about the key by the garage door.'], atv: ['No key in it', 'Whoever rode it last was going fishing.'], utv: ['No key in it', 'A tag on the wheel says "ask the teacher".'], combine: ['Locked', 'Boone keeps the key, for hands who finish a few jobs.'] };
export class GetIn {
  constructor(g) { this.g = g; g.act.from((push, eye) => this.find(push, eye)); }
  find(push, eye) {
    const g = this.g, C = g.cars; for (const c of C.list) {
      if (c.gone || c === C.cur || c.p1.distanceToSquared(eye) > 40) continue; if (c.id === 'utv' && this.tarped()) continue; const s = c.s, big = c.id === 'combine', x = big ? 1.55 : s.dim[0] * .42, y = big ? 1.5 : s.open ? s.seat.hip[1] : 1.02, z = big ? 1.1 : s.seat.hip[2] + (s.open ? 0 : .12); let best = null; for (const k of big ? [1] : [1, -1]) { const p = c.point([x * k, y, z], v).clone(); if (!best || p.distanceToSquared(eye) < best.distanceToSquared(eye)) best = p; } const o = { p: best, r: big ? 1.1 : .85, reach: big ? 4.2 : 3.1, through: 1, key: c, last: .1 };
      if (c.dead) { push({ ...o, text: 'Flooded. Ask Boone for a tow', on: () => { g.bag.pay(-Math.min(15, g.bag.cash)); C.tow(c.id); g.hud.say('Boone', 'I will have it back where it lives by the time you walk there. Fifteen dollars, if you have got it.'); } }); continue; }
      if (c.id === 'tractor' && !c.unlocked) { this.tractor(push, c, o); continue; }
      if (!c.unlocked) { const k = KEY[c.id]; if (k && g.bag.has(k)) c.unlocked = true; else { push({ ...o, text: c.id === 'truck' || big ? 'Try the door' : 'Try to start it', on: () => { g.sound?.at('rattle', o.p, .6); g.raise('tried:' + c.id); g.hud.feed(...(HINT[c.id] || ['Locked'])); } }); continue; } }
      push({ ...o, text: (s.seat.kind === 'ride' ? 'Ride ' : 'Drive ') + s.name, on: () => { if (c.id === 'utv' && !g.flag('utv')) { g.raise('utv'); g.hud.feed('<b>The side by side starts on the first try</b>', 'After all these years. Somebody kept it up.', true); this.door(); } C.board(c); } });
    }
    const K = C.cart, a = C.by.atv; if (K && a && a !== C.cur && K.p.distanceToSquared(eye) < 14) { const p = v.copy(K.p).clone(); p.y += .55; const near = K.on || a.point(a.s.hitch).distanceTo(K.p) < 4.5; if (near) push({ p, r: .6, reach: 2.8, through: 1, key: K, text: K.on ? 'Unhitch the cart' : 'Hitch the cart', on: () => { g.sound?.at('clunk', p, .7); K.link(!K.on); } }); }
  }
  tarped() { const t = this.g.world.b.pasturebarn?.parts.tarp_utv; return t && !t.gone && t.to < .5; }
  door() { const d = this.g.world.b.pasturebarn?.parts.pasture_slide; if (d && d.to < .5) { d.to = 1; this.g.sound?.at('open_slide', this.g.act.center(d), .8); } }
  tractor(push, c, o) {
    const g = this.g, f = g.flag, B = g.bag, hood = c.point([.35, 1.05, .75], v).clone(), add = (text, on, hold) => push({ ...o, p: text.startsWith('Put') || text.startsWith('Pour') ? hood : o.p, r: 1, text, on, hold }); if (!f('t_battery') && B.has('battery')) return add('Put in the battery', () => { B.take('battery'); g.raise('t_battery'); g.sound?.at('clunk', hood, .8); this.ready(c, hood); }, 1.2); if (!f('t_fuel') && B.has('fuelcan')) return add('Pour in the diesel', () => { B.take('fuelcan'); g.raise('t_fuel'); this.ready(c, hood); }, 2); const need = !f('t_battery') && !f('t_fuel') ? 'It wants a battery and fuel.' : !f('t_battery') ? 'It still wants a battery.' : 'It still wants fuel.'; add('Try to start the tractor', () => { g.sound?.at('click', o.p, .6); g.raise('tried:tractor'); g.hud.feed('Click.', need); });
  }
  ready(c, p) { const g = this.g; if (!g.flag('t_battery') || !g.flag('t_fuel')) return g.hud.feed(g.flag('t_battery') ? 'That is the battery. Now fuel.' : 'That is the fuel. Now a battery.'); c.unlocked = true; g.raise('tractor'); g.hud.feed('<b>The old tractor is ready</b>', 'Left button lifts and drops the bale spear.', true); g.sound?.ui('odd', .4); for (let i = 0; i < 10; i++) g.fx.smoke(p.x, p.y + 1, p.z, { s: .1, g: .9, a: .4, c: [.07, .07, .07], v: 2, life: 2 }); }
  frame() { const g = this.g; if (!g.ride || g.busy() || g.hero.dead || !g.input.was('KeyE')) return; if (g.ride === g.car) { if (!g.cars.enter) g.cars.leave(); } else if (g.horse && !g.horse.enter) g.horse.off(); }
}
export const keyFor = id => KEY[id] && ITEMS[KEY[id]];
