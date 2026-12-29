// Health, food, sleep, and what happens when it goes wrong.
import * as THREE from '../../vendor/three.js';
import { ITEMS } from './data.js';
import { GR, SOLID } from './physics.js';
import { SETTINGS } from '../ui/settings.js';

const V = THREE.Vector3, v = new V(), w = new V(), cl = (x, a, b) => x < a ? a : x > b ? b : x;
const KEEP = new Set(['key', 'part', 'med']); // these are never lost
const WHY = { crash: 'You hit something harder than you are.', fall: 'That was a long way down.', bullet: 'Somebody was a better shot.', punch: 'You lost that one.', boar: 'The boar won.', buck: 'The buck won.', coyote: 'The pack got you.', wasps: 'Too many wasps.', rabid: 'It bit you.', roof: 'The roof came down.', drown: 'The water won.', kick: 'Never stand behind a horse.', zap: 'The kite went all the way up. So did you.' };
export class Life {
  constructor(g) {
    this.g = g; this.hp = 100; this.since = 99; this.dead = 0; this.why = ''; this.bags = []; this.cold = 0; this.awake = 0; g.life = this; g.hurt = (n, why, from) => this.hurt(n, why, from); g.say = t => g.hud.say('', t);
    const L = g.onLand; g.onLand = s => { L && L(s); if (s > 8.8) this.hurt((s - 8.2) * 9, 'fall'); };
  }
  hurt(n, why, from) {
    const g = this.g, P = g.player; if (this.dead || !g.started || this.safe > 0) return; n *= g.set.mode === 'keep' ? .85 : 1; this.hp = Math.max(0, this.hp - n); this.since = 0; g.hud.hurt(cl(n / 40, .18, .9)); P.shake = Math.min(1.3, P.shake + n * .012); g.sound?.ui(n > 14 ? 'hurt2' : 'hurt', cl(.35 + n / 50, 0, 1)); if (g.hero.m) { g.hero.m.hurt = 1; if (from) g.hero.m.hurtS = Math.sign(Math.sin(P.yaw - Math.atan2(from.x - P.pos.x, from.z - P.pos.z))) || 1; }
    g.tell('hurt', n, why); if (this.hp <= 0) this.die(why);
  }
  heal(n) { this.hp = Math.min(100, this.hp + n); }
  eat(id) { const g = this.g, it = ITEMS[id]; if (!it || !g.bag.has(id)) return; if (it.t === 'med' && this.hp > 99) { g.hud.feed('You are not hurt.'); return; } g.bag.take(id); this.heal(it.hp || 0); if (it.wake) { g.player.stam = 1; this.awake = 90; } g.sound?.ui(it.t === 'med' ? 'cloth' : it.wake ? 'drink' : 'eat', .6); g.tell('ate', id); if (it.t === 'food' && !g.ui) g.hud.feed('Better.'); }
  med() { const B = this.g.bag; if (this.hp > 99) return this.g.hud.feed('You are not hurt.'); const id = B.has('bandage') && (this.hp > 45 || !B.has('medkit')) ? 'bandage' : B.has('medkit') ? 'medkit' : null; if (id) { this.eat(id); this.g.player.slow = .5; this.slowT = .9; } else this.g.hud.feed('No bandages. Marge sells them.'); }
  step(dt) {
    const g = this.g, P = g.player; if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) P.slow = 1; } this.since += dt; if (this.safe > 0) this.safe -= dt; if (this.awake > 0) { this.awake -= dt; P.stam = Math.min(1, P.stam + dt * .05); }
    if (this.dead) return; if (this.since > 9 && this.hp < 100) this.heal(dt * (this.hp < 35 ? 1.4 : .45)); if (P.swim && P.stam < .02 && g.clock.temp < 4) this.hurt(dt * 3, 'drown');
  }
  frame(dt) { const g = this.g, I = g.input; if (this.dead) return this.dying(dt); if (!g.busy() && g.player.mode !== 'car' && I.was('KeyH')) this.med(); }
  // ---- the end of a bad day
  die(why) {
    const g = this.g, P = g.player; if (this.dead) return; this.dead = .001; this.why = WHY[why] || 'You went down.'; g.over_ = true; this.was = { first: P.first, pos: P.pos.clone() }; if (g.ui) g.pan.shut(); if (g.ride) { if (g.ride === g.car) g.cars.leave(true); else g.tell('unhorse', true); } P.first = false; P.aimTo = 0; g.hero.dead = true; g.hero.m.play('die', { hold: true }); g.input.clear(); g.sound?.ui('down', .8); g.tell('died', why);
  }
  dying(dt) {
    const g = this.g; this.dead += dt; const t = this.dead; if (t > 1.8 && !this.fd) { this.fd = 1; g.hud.fade(1, this.why); } if (t > 4.6) this.wake();
  }
  // the things the player drops
  spill() {
    const g = this.g, B = g.bag, L = []; for (const [id, n] of [...B.all]) if (!KEEP.has(ITEMS[id].t) && id !== 'flashlight') { L.push([id, n]); } const cash = Math.floor(B.cash / 2); if (!L.length && cash < 1) return; for (const [id, n] of L) { B.all.delete(id); const s = B.slots.indexOf(id); if (s >= 0) B.slots[s] = null; } B.hold(-1); B.cash = Math.round((B.cash - cash) * 100) / 100;
    const p = this.was.pos.clone(), lv = g.world.land.water(p.x, p.z); if (lv !== null && lv - p.y > .3) { for (let r = 2; r < 60; r += 2) { let ok = 0; for (let a = 0; a < 6.28; a += .5) { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (g.world.land.water(x, z) === null) { p.set(x, g.world.land.y(x, z), z); ok = 1; break; } } if (ok) break; } } this.lay({ p: p.toArray(), L, cash, m: { ...B.mag } }); return true;
  }
  lay(b) { const g = this.g, p = new V().fromArray(b.p); this.bags.push(b); b.t = g.things.put('lootbag', p, { text: 'Pick up your things', far: 400, glint: 1, on: () => { for (const [id, n] of b.L) g.bag.add(id, n, true); g.bag.cash = Math.round((g.bag.cash + b.cash) * 100) / 100; this.bags.splice(this.bags.indexOf(b), 1); g.hud.feed('<b>Everything is back in the bag</b>', '', true); g.sound?.ui('cloth', .7); g.tell('regained'); } }); }
  wake() {
    const g = this.g, P = g.player, drop = SETTINGS.mode !== 'keep' && this.spill(); g.clock.skip(g.clock.hour < 6 ? 7 : 31); this.hp = 70; this.dead = 0; this.fd = 0; g.hero.dead = false; g.hero.m.act = null; this.toBed('farmhouse'); P.first = this.was.first; g.over_ = false; this.safe = 6; this.since = 0; P.stam = 1; g.hud.fade(0); g.tell('woke', 'died'); g.save?.write();
    setTimeout(() => { g.hud.say('Boone', ['Found you face down out there. I put you to bed. You are heavier than you look.', 'You were lucky I was driving by. Next time wear orange.', 'Drug you home again. We are going to have to talk about hazard pay.'][g.clock.day % 3]); if (drop) g.hud.feed('<b>Your things are where you fell</b>', 'The place is marked on your map and compass.', true); }, 1500);
  }
  // somewhere to stand near a point: on the floor, not on the furniture
  stand(p, near = .55, far = 1.8, see) {
    const g = this.g, F = g.phys, L = []; let lo = 1e9; for (let r = near; r <= far; r += .2) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = F.floor(x, p.y + .5, z, 0, 3.4); if (!isFinite(y) || y < p.y - 2.6) continue; let ok = true; for (const h of [.35, 1.0, 1.6]) for (let k = 0; k < 6 && ok; k++) { const b = k / 6 * 6.283; if (F.ray({ x, y: y + h, z }, { x: Math.cos(b), y: 0, z: Math.sin(b) }, .32, SOLID & ~GR.ground)) ok = false; } if (ok && F.ray({ x, y: y + .3, z }, { x: 0, y: 1, z: 0 }, 1.5, SOLID)) ok = false; if (!ok) continue;
      if (![1.62, .98].some(e => { w.set(x, y + e, z); const d = p.clone().sub(w), D = d.length(); d.multiplyScalar(1 / D); const h = F.ray(w, d, D, GR.wall | GR.door | GR.ground); return !h || h.t > D - (see ?? .3); })) continue; lo = Math.min(lo, y); L.push([r, new V(x, y, z)]); } const c = L.filter(e => e[1].y < lo + .14); return c.length ? c[0][1] : null;
  }
  toBed(b) { const g = this.g, m = g.mark(b, 'bed'); if (g.ride) { if (g.ride === g.car) g.cars.leave(true); else g.tell('unhorse', true); } let p = null; const F = g.phys; for (const m_ of [m]) { g.spots.length = 0; F.near([[m_.p.x, m_.p.z, 9, 9]], 9); F.w.step(); p = this.stand(m_.p, .9, 2.6); } p ||= m.p; g.player.place(p.x, p.y, p.z, Math.atan2(-(p.x - m.p.x), -(p.z - m.p.z))); g.player.mode = 'foot'; g.player.solid(true); }
  // ---- sleep
  bed(b) {
    const g = this.g, h = g.clock.hour, late = h >= 17 || h < 6; if (g.foes?.near(70)) return g.hud.feed('Not with company outside.'); const go = (H, t) => () => this.sleep(H, t); g.pan.talk('Bed', late ? 'It has been a long day, and the quilt is right there.' : 'The sun is up, but nobody is checking.', [late ? ['Sleep until morning', 'Saves the game', go(h < 6 ? 6.95 : 30.95)] : ['Rest until evening', 'Saves the game', go(18.6)], late ? ['Sleep until midnight', 'Some things only happen at night', go(h < 6 ? h + .1 : 24.05)] : ['Sleep until tomorrow morning', 'Saves the game', go(30.95)], ['Not yet', '', null]]);
  }
  sleep(H, t) { const g = this.g; if (this.zz) return; this.zz = 1; g.over_ = true; g.hud.fade(1); g.sound?.ui('sleep', .5); setTimeout(() => { const raid = g.foes?.raid?.(H); const day = g.clock.day; g.clock.skip(raid || H); this.heal(raid ? 25 : 100); g.player.stam = 1; g.over_ = false; this.zz = 0; g.hud.fade(0); g.tell('woke', raid ? 'raid' : 'slept'); g.save?.write(); if (raid) g.foes.start(); else if (g.clock.day !== day) g.hud.feed(`<b>${g.clock.date()}</b>`, `Day ${g.clock.day} on the farm`, true); }, 1300); }
  save() { return { hp: Math.round(this.hp), bags: this.bags.map(b => ({ p: b.p, L: b.L, cash: b.cash })) }; }
  load(o) { this.hp = o.hp; for (const b of o.bags || []) this.lay(b); }
}
