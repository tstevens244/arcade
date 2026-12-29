// Other people: a body, a way of moving, something in the hands. Marge lives here too.
import * as THREE from '../../vendor/three.js';
import { Mover, HOLDS } from './mover.js';
import { ITEMS } from './data.js';

const V = THREE.Vector3, v = new V(), PI = Math.PI, TAU = PI * 2, wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), cl = (x, a, b) => x < a ? a : x > b ? b : x;
const PICS = ['folk', Array.from({ length: 13 }, (_, i) => 'folk' + i)];
let ready = null;
// the pictures and bodies everyone shares, loaded once
export const gather = (g, ...names) => { ready ||= g.people.pictures(PICS[0], PICS[1], 1024, 4); return Promise.all([ready, ...names.map(n => g.people.body(n))]); };
export class Person {
  constructor(g, body) { this.g = g; this.name = body; this.f = g.people.make(body, 'folk'); this.m = new Mover(this.f, g); this.f.mesh.frustumCulled = true; this.o = { pos: new V(), look2: [0, 0], face: 0, speed: 0, ground: true, moveF: 1, moveS: 0, aim: 0, first: false, lookYaw: 0, lookPitch: 0 }; this.item = null; this.id = null; this.near = 0; }
  hold(id) { if (this.id === id) return; if (this.item) { this.g.stage.scene.remove(this.item); this.item = null; } this.id = id; if (id) { this.item = this.g.bag.model(id); this.g.stage.scene.add(this.item); this.m.hold(ITEMS[id].h, this.item); } else this.m.hold('none', null); }
  show(on) { this.f.root.visible = on; if (this.item) this.item.visible = on; }
  muzzle(out = v) { const L = HOLDS[ITEMS[this.id].h].len || .5; return out.set(0, .03, L).applyQuaternion(this.item.quaternion).add(this.item.position); }
  joint(n, out) { return out.copy(this.f.p[this.f.id[n]]).applyMatrix4(this.f.root.matrixWorld); }
  draw(dt) { this.m.tick(dt); this.m.update(dt, this.o); this.f.root.updateMatrixWorld(true); this.f.mesh.matrixWorldNeedsUpdate = true; }
  drop() { this.hold(null); this.g.people.drop(this.f); }
}
// Marge minds the stand from eight to six
export class Marge {
  constructor(g) { this.g = g; this.k = g.mark('stand', 'shopkeeper'); this.p = null; this.day = 0; }
  async load() { if (this.k) await gather(this.g, 'marge'); }
  frame(dt) {
    if (!this.k) return; const g = this.g, open = g.work.open(), d = g.stage.cam.position.distanceTo(this.k.p), on = open && d < 130; if (this.lit !== open) { this.lit = open; for (const l of g.world.b.stand?.lamps || []) l.on = open ? 1 : 0; } if (!on) { if (this.p) { this.p.drop(); this.p = null; } return; } if (!this.p) { this.p = new Person(g, 'marge'); this.p.o.pos.copy(this.k.p); this.face = this.k.ry + Math.PI; this.yaw = this.face; }
    const P = g.player, o = this.p.o; this.n = (this.n || 0) + 1; this.acc = (this.acc || 0) + dt; if (d > 30 && this.n % 3) return; const e = Math.min(.1, this.acc); this.acc = 0; const a = Math.atan2(-(P.pos.x - this.k.p.x), -(P.pos.z - this.k.p.z)), near = d < 14, off = wrap(a - this.face); this.yaw = damp(this.yaw, this.face + (near ? cl(off * .35, -.5, .5) : Math.sin(g.time * .13) * .3), 3, e); o.face = this.yaw; o.lookYaw = this.yaw + (near ? cl(wrap(a - this.yaw), -1.1, 1.1) : Math.sin(g.time * .21) * .5); o.lookPitch = near ? .02 : -.12; if (d < 12 && this.day !== g.clock.day) { this.day = g.clock.day; this.p.m.play('wave', { arms: 1, w: .9 }); } this.p.draw(e);
  }
}
